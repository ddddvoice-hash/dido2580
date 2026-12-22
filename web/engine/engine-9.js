
// ===========================================================================
//  해석층 · 토정비결 · 궁합 — saju/narrative.py, tojeong.py, compat.py 의 포트.
// ===========================================================================

// --- 일반 운 점수 ----------------------------------------------------------
function fortuneScore(f, period, y) {
  let raw = 0.0;
  for (const [element, weight] of [[period.pillar.stemElement, 0.55],
                                   [period.pillar.branchElement, 0.45]]) {
    if (element === y.primary) raw += 1.0 * weight;
    else if (element === y.secondary) raw += 0.6 * weight;
    else if (y.avoid.includes(element)) raw -= 0.9 * weight;
  }
  const rel = period.dayBranchRelation;
  if (rel === "충") raw -= 0.35;
  else if (rel === "합") raw += 0.25;
  else if (rel === "형") raw -= 0.25;
  else if (rel === "해" || rel === "원진") raw -= 0.15;
  if (period.monthBranchRelation === "충") raw -= 0.20;
  else if (period.monthBranchRelation === "합") raw += 0.10;
  if (f.void.includes(period.pillar.branch)) raw -= 0.20;
  return pyround(clamp(50 + raw * 28, 0.0, 100.0), 1);
}

function fortuneGrade(score) {
  if (score >= 68) return "순조로운 결";
  if (score >= 58) return "받쳐 주는 결";
  if (score >= 44) return "그저 그런 결";
  if (score >= 34) return "더딘 결";
  return "고단한 결";
}

function windTag(period, y) {
  const els = [period.pillar.stemElement, period.pillar.branchElement];
  const good = els.filter((e) => e === y.primary || e === y.secondary).length;
  const bad = els.filter((e) => y.avoid.includes(e)).length;
  if (good > bad) return "순풍";
  if (bad > good) return "역풍";
  return "반반";
}

// --- 지나온 대운 -----------------------------------------------------------
const tense = (when, past, now, ahead) =>
  when === "지나옴" ? past : (when === "지금" ? now : ahead);

const uniq = (arr) => Array.from(new Set(arr));

function eraText(f, when, period, y) {
  const t = (p, n, a) => tense(when, p, n, a);
  const parts = [
    `천간은 ${period.stemGod}, 지지는 ${period.branchGod}. `
    + `${T.TEN_GOD_LIFE[period.stemGod]} 쪽 일이 앞`
    + t("섰던 십 년입니다.", "서는 십 년입니다.", "설 십 년입니다."),
  ];
  const els = [period.pillar.stemElement, period.pillar.branchElement];
  const good = els.filter((e) => e === y.primary || e === y.secondary);
  const bad = els.filter((e) => y.avoid.includes(e));
  if (good.length > bad.length) {
    parts.push(`용신 ${josa(y.primary, "을")} 받치는 오행이 들어 있어, `
      + "애써 돌리지 않아도 일이 굴러가"
      + t("던 자리입니다.", "는 자리입니다.", "는 자리입니다."));
  } else if (bad.length > good.length) {
    parts.push(`피해야 할 ${uniq(bad).join("·")} 기운이 들어, `
      + "같은 노력에 결과가 덜 붙"
      + t("던 자리입니다. 그때 크게 벌렸다면 그쪽에서 샜을 것입니다.",
          "는 자리입니다. 벌리기보다 지키는 쪽이 낫습니다.",
          "을 자리입니다. 벌리기보다 지키는 쪽이 낫습니다."));
  } else {
    parts.push("용신과 기신이 한 칸에 섞여 들어, 좋고 나쁨이 번갈아 오"
      + t("던 십 년입니다.", "는 십 년입니다.", "는 십 년입니다."));
  }
  if (period.dayBranchRelation) {
    const note = T.DAY_REL_NOTE[period.dayBranchRelation] || "가까운 관계가 움직이는";
    parts.push(`일지(나와 배우자의 자리)를 ${period.dayBranchRelation}하니, `
      + `${note} 십 년` + t("이었습니다.", "입니다.", "입니다."));
  }
  if (period.monthBranchRelation) {
    const note = T.MONTH_REL_NOTE[period.monthBranchRelation] || "몸담은 자리가 움직이는";
    parts.push(`월지(부모·직장의 자리)를 ${period.monthBranchRelation}하니, `
      + `${note} 결` + t("이었습니다.", "입니다.", "입니다."));
  }
  if (f.void.includes(period.pillar.branch)) {
    parts.push("운의 지지가 공망이라, 벌어진 일이 바로 결과로 맺히지 않고 "
      + "한 박자 늦게 드러나" + t("던 십 년입니다.", "는 십 년입니다.", "는 십 년입니다."));
  }
  return parts.join(" ");
}

function readEras(f, y, todayYear, ahead) {
  y = y || determineYongsin(f);
  todayYear = todayYear || new Date().getFullYear();
  ahead = ahead === undefined ? 2 : ahead;
  const birthYear = f.saju.timeInfo.wall.y;
  const age = todayYear - birthYear;

  const pastHits = {};
  for (const event of Object.keys(T.SIGNALS)) {
    const y0 = birthYear + (T.EVENT_FROM_AGE[event] === undefined ? 15 : T.EVENT_FROM_AGE[event]);
    pastHits[event] = y0 <= todayYear - 1
      ? eventTiming(f, event, y0, todayYear - 1, 6) : [];
  }

  const out = [];
  for (const period of luckPeriods(f)) {
    const start = period.startAge;
    if (start === null || start === undefined) continue;
    let when;
    if (start <= age && age < start + 10) when = "지금";
    else if (start + 10 <= age) when = "지나옴";
    else {
      when = "아직";
      if (out.filter((e) => e.when === "아직").length >= ahead) break;
    }
    const y0 = birthYear + pyround(start, 0), y1 = y0 + 10;

    let hits = [];
    if (when !== "아직") {
      for (const event of Object.keys(pastHits)) {
        const inside = pastHits[event].filter((h) => y0 <= h.year && h.year < y1);
        if (!inside.length) continue;
        let best = inside[0];
        for (const h of inside) if (h.score > best.score) best = h;   // max() 는 첫 최대를 쥔다
        hits.push([event, best.year, best.grade]);
      }
      hits.sort((a, b) => {
        const sa = pastHits[a[0]].find((h) => h.year === a[1]).score;
        const sb = pastHits[b[0]].find((h) => h.year === b[1]).score;
        return -sa - (-sb);
      });
      hits = hits.slice(0, 6);
    }

    const marks = [];
    if (period.isDohwa) marks.push("도화가 동함 — 사람이 모이고 눈에 띄는 결");
    if (period.isYeokma) marks.push("역마가 동함 — 옮기고 떠나는 결");

    out.push({
      period, when, startAge: start, fromYear: y0, toYear: y1,
      tag: windTag(period, y), score: fortuneScore(f, period, y),
      text: eraText(f, when, period, y), marks, hits,
      grade: fortuneGrade(fortuneScore(f, period, y)),
    });
  }
  return out;
}

// --- 총평 ------------------------------------------------------------------
const axesSorted = (axes, desc) => Object.keys(axes)
  .map((k) => [k, axes[k]])
  .sort((a, b) => (desc ? b[1] - a[1] : a[1] - b[1]));
const axesTop = (axes, n) => axesSorted(axes, true).slice(0, n);
const axesBottom = (axes, n) => axesSorted(axes, false).slice(0, n);

// max(dict, key=dict.get) 는 같은 값이면 먼저 들어온 열쇠를 쥔다.
function pickGroup(percent, wantMax) {
  let best = null;
  for (const g of T.GROUPS) {
    if (best === null) { best = g; continue; }
    if (wantMax ? percent[g] > percent[best] : percent[g] < percent[best]) best = g;
  }
  return best;
}

function overall(f, y, domains, todayYear) {
  y = y || determineYongsin(f);
  if (!domains) {
    domains = [];
    for (const [key, fn] of DOMAIN_ORDER) domains.push(fn(f));
  }
  todayYear = todayYear || new Date().getFullYear();

  const saju = f.saju, el = f.elements, gods = f.gods;
  const scored = domains.filter((d) => d.score !== null && d.score !== undefined);
  let thick = null, thin = null;
  for (const d of scored) {
    if (thick === null || d.score > thick.score) thick = d;
    if (thin === null || d.score < thin.score) thin = d;
  }
  const topAxes = axesTop(f.axes, 3), lowAxes = axesBottom(f.axes, 2);
  const group = pickGroup(gods.groupPercent, true);
  const weakest = pickGroup(gods.groupPercent, false);

  const headline = `${saju.dayMaster}(${el.dayMasterElement}) 일간, ${el.strengthLabel}. `
    + `${group}이 두텁고 용신은 ${y.primary}입니다.`;

  let summary = `${el.dayMasterElement} 기운으로 태어나 ${saju.month.branch}월에 났고, `
    + `${el.dominant} 기운이 가장 두텁습니다. `
    + `${T.STRENGTH_NOTE[el.strengthLabel] || ""} `
    + `${group}이 ${fmt(gods.groupPercent[group], 0)}%로 가장 두터우니 `
    + `${T.GROUP_MEANING[group]} 쪽으로 삶이 기웁니다. `
    + `필요한 기운은 ${y.primary}이고 ${josa(y.method, "으로")} 잡았습니다.`;
  if (thick && thin) {
    summary += ` 여덟 영역 중에서는 ${josa(thick.domain, "이")} ${fmt(thick.score, 0)}점으로 `
      + `가장 두껍고, ${josa(thin.domain, "이")} ${fmt(thin.score, 0)}점으로 가장 얇습니다.`;
  }

  const nature = [
    `오행 — ${josa(el.dominant, "이")} ${fmt(el.percent[el.dominant], 0)}%로 가장 두텁습니다.`
    + (el.missing.length
       ? ` ${josa(el.missing.join("·"), "이")} 거의 없어 그쪽 일은 애써 채워야 합니다.`
       : " 다섯 기운이 모두 들어 빠진 쪽이 없습니다."),
    `십성 — ${josa(group, "이")} 앞서고 ${josa(weakest, "이")} 가장 얇습니다. `
    + `${T.GROUP_MEANING[group]} 쪽이 평생의 주제가 되기 쉽습니다.`,
    `음양 — ${f.yinyang.label}. ${f.yinyang.note}`,
    "타고난 결 — " + topAxes.map(([n, s]) => `${n}(${fmt(s, 0)})`).join(", ")
    + `이 앞서고, ${josa(lowAxes.map(([n]) => n).join(", "), "은")} 뒤에 섭니다.`,
  ];
  if (f.relations.items.length) {
    const kinds = uniq(f.relations.items.map((x) => x.kind)).sort();
    nature.push(`관계 — 원국 안에 ${josa(kinds.join("·"), "이")} 들어 글자끼리 서로 건드립니다. `
      + "한자리에 가만히 두기보다 움직임이 잦은 구조입니다.");
  } else {
    nature.push("관계 — 글자끼리 맺거나 부딪치는 것이 없습니다. "
      + "네 기둥이 서로 간섭하지 않아 기복이 적은 대신 변화도 더딥니다.");
  }

  const strengths = topAxes.map(([name, score]) =>
    Finding(name, `${T.AXES[name] || name} (${fmt(score, 0)}점)`,
            score >= 70 ? "강" : "중", true));
  if (thick) strengths.push(Finding(`${thick.domain} 영역`, thick.headline, "중", true));

  let cautions = lowAxes.map(([name, score]) =>
    Finding(`${name} 부족`,
            `${T.AXES[name] || name} 쪽이 ${fmt(score, 0)}점으로 얇습니다. `
            + "타고나 메우기보다 방법과 습관으로 대신하는 편이 빠릅니다.", "중", false));
  for (const element of el.missing) {
    cautions.push(Finding(`${element} 거의 없음 (${fmt(el.percent[element], 1)}%)`,
      `${element} 기운이 거의 없어 ${T.TERRAIN[element]} 쪽 일과 `
      + `${T.DIRECTION[element]} 방위가 낯설게 느껴지기 쉽습니다. `
      + "없다고 못 쓰는 것은 아니고, 저절로 되지 않으니 일부러 들여야 한다는 뜻입니다.",
      "약", false));
  }
  // 영역마다 가장 센 것 하나씩만. 다 담으면 첫 영역이 여섯 자리를 혼자 차지한다.
  for (const d of domains) {
    const strong = d.findings.filter((fd) => fd.favourable === false && fd.strength === "강");
    if (strong.length)
      cautions.push(Finding(`${d.domain} — ${strong[0].label}`, strong[0].text, "강", false));
  }
  cautions = cautions.slice(0, 6);

  const eras = readEras(f, y, todayYear, 3);
  const fair = eras.filter((e) => e.tag === "순풍");
  const rough = eras.filter((e) => e.tag === "역풍");
  const arcParts = [];
  if (fair.length)
    arcParts.push("순한 십 년은 " + fair.map((e) => `${fmt(e.startAge, 0)}세`).join(", ")
      + " 무렵에 섭니다");
  if (rough.length)
    arcParts.push("버티는 십 년은 " + rough.map((e) => `${fmt(e.startAge, 0)}세`).join(", ")
      + " 무렵입니다");
  const now = eras.find((e) => e.when === "지금");
  if (now)
    arcParts.push(`지금은 ${fmt(now.startAge, 0)}~${fmt(now.startAge + 10, 0)}세 `
      + `${now.period.ganzhi} 대운 안에 있고 ${now.tag}입니다`);
  const arc = arcParts.join(". ") + (arcParts.length ? "." : "");

  const closing = `요약하면 — ${josa(y.primary, "을")} 늘리고 `
    + `${josa(y.avoid.join("·"), "을")} 줄이는 것이 이 사주의 한 줄 처방입니다. `
    + `방위는 ${y.direction}, 색은 ${y.color}, 숫자는 ${y.numbers.join("·")}입니다. `
    + "다만 이 모든 것은 성향과 압력을 읽은 것이지 일어날 일을 정한 것이 아닙니다.";

  return { headline, summary, nature, strengths, cautions, arc, closing };
}

// --- 신년운세 --------------------------------------------------------------
// 절기 달 열둘의 시작과 끝. 인월은 입춘에, 축월은 다음 해 소한에 시작한다.
function monthSpans(year) {
  const row = (yr) => T.JIE[yr - T.JIE_YEAR0];
  const starts = [];
  for (let i = 0; i < 11; i++) starts.push(kstDay(toMs(row(year)[i])));
  starts.push(kstDay(toMs(row(year + 1)[11])));
  const ends = starts.slice(1).concat([kstDay(toMs(row(year + 1)[0]))]);
  return starts.map((s, i) => [s, ends[i]]);
}

const monthLabel = (m) => {
  const [, sm, sd] = ymdOfDay(m.start), [, em, ed] = ymdOfDay(m.end);
  return `${m.branch}월 (${sm}/${sd}~${em}/${ed})`;
};

function newYear(f, year, y) {
  y = y || determineYongsin(f);
  const annual = annualPeriods(f, year, 1)[0];
  const annualScore = fortuneScore(f, annual, y);

  // 그 해는 대운 위에서 지나간다. 「시기」와 같은 잣대로 둘을 반씩 본다.
  const ageInYear = year - f.saju.timeInfo.wall.y;
  let luckNY = null;
  for (const period of luckPeriods(f)) {
    if (period.startAge !== null && period.startAge <= ageInYear
        && ageInYear < period.startAge + 10) { luckNY = period; break; }
  }
  const luckScore = luckNY ? fortuneScore(f, luckNY, y) : annualScore;
  const luckGanzhi = luckNY ? luckNY.ganzhi : "";
  const score = (luckScore + annualScore) / 2;

  const headline = `${year}년 ${annual.ganzhi}년 — 천간 ${annual.stemGod}, `
    + `지지 ${annual.branchGod}. ${fortuneGrade(score)}입니다.`;

  const body = [
    `${josa(annual.ganzhi, "이")} 들어오는 해입니다. `
    + `천간의 ${annual.stemGod}은 ${T.TEN_GOD_LIFE[annual.stemGod]} 쪽이고, `
    + `지지의 ${annual.branchGod}은 ${T.TEN_GOD_LIFE[annual.branchGod]} 쪽입니다.`,
  ];
  const els = [annual.pillar.stemElement, annual.pillar.branchElement];
  const good = els.filter((e) => e === y.primary || e === y.secondary);
  const bad = els.filter((e) => y.avoid.includes(e));
  if (good.length > bad.length) {
    body.push(`용신 ${josa(y.primary, "을")} 받치는 ${uniq(good).join("·")} 기운이 들어, `
      + "벌여 둔 일이 제 속도를 내기 쉬운 해입니다.");
  } else if (bad.length > good.length) {
    body.push(`피해야 할 ${uniq(bad).join("·")} 기운이 들어, `
      + "같은 힘을 써도 결과가 덜 붙습니다. 새로 벌이기보다 "
      + "쥔 것을 다듬는 해로 쓰는 편이 낫습니다.");
  } else {
    body.push("용신과 기신이 함께 들어, 되는 일과 막히는 일이 뚜렷이 갈리는 해입니다.");
  }
  if (annual.dayBranchRelation)
    body.push(`세운이 일지를 ${annual.dayBranchRelation}합니다 — `
      + `${T.DAY_REL_NOTE[annual.dayBranchRelation] || "가까운 관계가 움직이는"} 해입니다.`);
  if (annual.monthBranchRelation)
    body.push(`세운이 월지를 ${annual.monthBranchRelation}합니다 — `
      + `${T.MONTH_REL_NOTE[annual.monthBranchRelation] || "몸담은 자리가 움직이는"} 해입니다.`);
  if (f.void.includes(annual.pillar.branch))
    body.push("세운의 지지가 공망이라, 벌어진 일이 그 해 안에 결과로 "
      + "맺히지 않고 이듬해로 넘어가기 쉽습니다.");
  if (annual.isDohwa) body.push("도화가 동해 사람이 모이고 눈에 띄는 해입니다.");
  if (annual.isYeokma) body.push("역마가 동해 옮기고 떠나는 일이 잦은 해입니다.");

  const spans = monthSpans(year), periods = monthlyPeriods(f, year);
  const months = periods.map((period, order) => {
    let note = `${period.stemGod}/${period.branchGod}`;
    if (period.dayBranchRelation) note += ` · 일지 ${period.dayBranchRelation}`;
    if (period.monthBranchRelation) note += ` · 월지 ${period.monthBranchRelation}`;
    const m = {
      order, branch: period.pillar.branch, ganzhi: period.ganzhi,
      start: spans[order][0], end: spans[order][1],
      score: fortuneScore(f, period, y),
      stemGod: period.stemGod, branchGod: period.branchGod, note,
    };
    m.grade = fortuneGrade(m.score);
    m.label = monthLabel(m);
    return m;
  });

  const events = [];
  const birthYear = f.saju.timeInfo.wall.y;
  for (const event of Object.keys(T.SIGNALS)) {
    const floor = T.EVENT_FROM_AGE[event] === undefined ? 15 : T.EVENT_FROM_AGE[event];
    if (year - birthYear < floor) continue;
    for (const hit of eventTiming(f, event, year, year, 1, 55.0))
      events.push([event, hit.year, hit.grade, hit.reasons]);
  }

  const do_ = [T.YEAR_GOD_DO[annual.stemGod]];
  if (annual.branchGod !== annual.stemGod) do_.push(T.YEAR_GOD_DO[annual.branchGod]);
  const dont = [T.YEAR_GOD_DONT[annual.stemGod]];
  if (annual.branchGod !== annual.stemGod) dont.push(T.YEAR_GOD_DONT[annual.branchGod]);
  const best = months.slice().sort((a, b) => b.score - a.score).slice(0, 3);
  do_.push("달로 보면 " + best.map((m) => m.label).join(", ") + "이 가장 순합니다.");
  const hard = months.slice().sort((a, b) => a.score - b.score).slice(0, 2);
  dont.push("반대로 " + hard.map((m) => m.label).join(", ")
    + "은 벌이기보다 지키는 달로 쓰십시오.");

  return {
    year, ganzhi: annual.ganzhi,
    zodiac: T.ZODIAC[T.BRANCHES.indexOf(annual.pillar.branch)],
    stemGod: annual.stemGod, branchGod: annual.branchGod,
    score, annualScore, luckScore, luckGanzhi,
    grade: fortuneGrade(score), headline, body: body.join(" "),
    months, events, do: do_, dont, bestMonths: best, hardMonths: hard,
  };
}

// --- 가까이할 것과 멀리할 것 -----------------------------------------------
const Affinity = (kind, item, why) => ({ kind, item, why });

function affinities(f, y) {
  y = y || determineYongsin(f);
  const el = f.elements;
  const primary = y.primary, second = y.secondary, avoid = y.avoid;

  const near = [
    Affinity("방위", T.DIRECTION[primary],
      `용신 ${primary}의 방위입니다. 사는 곳·일터·책상이 향하는 쪽으로 씁니다.`),
    Affinity("색", T.COLOR[primary], `용신 ${primary}의 색입니다. 옷·소품·화면처럼 자주 보는 것에 둡니다.`),
    Affinity("숫자", T.NUMBERS[primary].join("·"), `${primary}의 수입니다. 고를 일이 있을 때 기웁니다.`),
    Affinity("때", T.SEASON_TIME[primary], `${primary} 기운이 선 시기와 시간대입니다. 중요한 일을 이때로 미십시오.`),
    Affinity("터", T.TERRAIN[primary], `${primary}에 맞는 지형입니다.`),
    Affinity("일", T.WORK[primary], `용신 ${primary}의 성질에 맞는 분야입니다.`),
    Affinity("음식", T.FOOD[primary], `${josa(primary, "을")} 북돋우는 맛입니다. 약이 아니라 기울기를 맞추는 정도로 봅니다.`),
    Affinity("사람", T.PEOPLE[primary], `내게 없는 ${primary} 기운을 끌고 오는 사람입니다.`),
  ];
  if (second) {
    near.push(Affinity("방위", T.DIRECTION[second],
      `희신 ${second}의 방위입니다. 용신 방위가 어려우면 이쪽으로 대신합니다.`));
    near.push(Affinity("사람", T.PEOPLE[second], `희신 ${second} 쪽 사람도 받쳐 줍니다.`));
  }

  const far = [];
  for (const element of avoid) {
    far.push(Affinity("방위", T.DIRECTION[element],
      `기신 ${element}의 방위입니다. 이미 넘치는 쪽이라 더 보태면 기울어집니다.`));
    far.push(Affinity("색", T.COLOR[element], `${element}의 색입니다. 주된 색으로 쓰지 않는 편이 낫습니다.`));
  }
  if (avoid.length) {
    far.push(Affinity("일", T.WORK[avoid[0]],
      `기신 ${avoid[0]} 쪽 분야입니다. 못 할 일은 아니지만 같은 노력에 결과가 덜 붙습니다.`));
    far.push(Affinity("음식", T.FOOD[avoid[0]], `${avoid[0]}를 더 보태는 맛입니다. 치우치지 않을 정도로만.`));
  }

  const bigeop = f.group("비겁"), jaeseong = f.group("재성");
  if (bigeop >= 28 && jaeseong <= 18)
    far.push(Affinity("습관", "동업·보증·돈 빌려주기",
      `비겁이 ${fmt(bigeop, 0)}%인데 재성이 ${fmt(jaeseong, 0)}%뿐입니다. `
      + "같은 편이 내 몫을 가져가는 비겁탈재(比劫奪財) 구조라, "
      + "말로만 한 약속이 가장 크게 샙니다. 글로 적어 두십시오."));
  if (f.god("편인") >= 14 && f.god("식신") >= 7)
    far.push(Affinity("습관", "자료만 모으고 내놓지 않기",
      "편인이 식신을 누르는 도식(倒食) 구조입니다. "
      + "완벽하게 하려다 아무것도 못 내기 쉬우니, 덜 된 채로 한 번 꺼내 보십시오."));
  if (f.god("상관") >= 12 && f.group("관성") >= 20)
    far.push(Affinity("습관", "윗사람과의 정면 논쟁",
      "상관견관(傷官見官) 구조입니다. 내용이 옳아도 전하는 방식에서 걸립니다. "
      + "말을 글로 바꾸고, 자리를 가려서 꺼내십시오."));
  if (!el.isStrong && jaeseong >= 30) {
    far.push(Affinity("습관", "혼자 다 떠안기",
      `재다신약(財多身弱) 쪽입니다. 재성이 ${fmt(jaeseong, 0)}%로 두터운데 `
      + "내가 받치지 못하니, 기회가 짐이 됩니다. 사람을 쓰고 범위를 줄이십시오."));
    near.push(Affinity("사람", "일을 나눠 맡아 줄 사람",
      "혼자 쥐는 것보다 몫을 나누는 쪽이 결과가 큽니다."));
  }
  if (f.god("정관") >= 8 && f.god("편관") >= 8)
    far.push(Affinity("습관", "여러 갈래를 한꺼번에 벌이기",
      "관살혼잡(官殺混雜) 구조입니다. 성질이 다른 책임이 겹쳐 들면 "
      + "마음이 한 곳에 머물지 못합니다. 하나를 끝내고 다음을 잡으십시오."));
  if (!el.isStrong) {
    far.push(Affinity("습관", "밤샘과 과로",
      `${el.strengthLabel}입니다. 체력이 결과보다 먼저 바닥납니다. `
      + "일정을 길게 잡는 쪽이 오히려 빠릅니다."));
    near.push(Affinity("습관", "받쳐 줄 구조 먼저 만들기",
      "인성(공부·자격·사람)을 먼저 들이면 같은 일이 덜 무겁습니다."));
  } else {
    near.push(Affinity("습관", "먼저 벌이고 겨루기",
      `${el.strengthLabel}입니다. 기다리기보다 먼저 쓰는 쪽에서 살아납니다.`));
    far.push(Affinity("습관", "편한 자리에 오래 머물기",
      "받쳐 주는 기운이 이미 넉넉해, 더 받으면 늘어집니다."));
  }
  if (f.hasShinsal("역마"))
    near.push(Affinity("습관", "옮기고 떠나기",
      "역마가 있습니다. 한곳에 오래 묶이면 오히려 탈이 납니다."));
  if (f.hasShinsal("화개"))
    near.push(Affinity("때", "혼자 파고드는 시간",
      "화개가 있습니다. 혼자 깊이 들어가는 시간이 실제 성과를 만듭니다."));
  if (f.hasShinsal("도화") || f.hasShinsal("홍염"))
    near.push(Affinity("터", "사람이 모이는 자리",
      "도화·홍염이 있습니다. 눈에 띄는 자리에서 기회가 옵니다."));
  if (f.hasShinsal("천라지망"))
    far.push(Affinity("습관", "절차 없이 처리하기",
      "천라지망이 있습니다. 규제·송사에 묶이기 쉬우니 기록과 절차를 남겨 두십시오."));
  for (const element of el.missing)
    near.push(Affinity("일", T.WORK[element],
      `${element} 기운이 거의 없습니다. 저절로 되지 않으니 `
      + "일부러 들이면 비어 있던 쪽이 채워집니다."));

  const note = "방위·색·숫자는 용신에서 바로 나온 것이고, 습관 쪽은 원국의 구조에서 "
    + "나온 것입니다. 어느 것도 금기가 아니라 기울기입니다 — 기신 쪽 일을 "
    + "하면 안 된다는 뜻이 아니라, 같은 노력에 결과가 덜 붙으니 그만큼 더 "
    + "쳐야 한다는 뜻입니다.";
  return { near, far, note };
}

// --- 토정비결 --------------------------------------------------------------
// 하루의 일진. 파이썬 almanac.day_ganzhi 와 같다 — 2000-01-07 이 갑자다.
function dayGanzhi(day) {
  const [y, m, d] = ymdOfDay(day);
  const i = (((jdnOf(y, m, d) - DAY_ANCHOR_JDN) % 60) + 60) % 60;
  return T.STEMS[i % 10] + T.BRANCHES[i % 12];
}

const ganzhiNumber = (gz) => T.TOJEONG.stem[gz[0]] + T.TOJEONG.branch[gz[1]];

function lunarMonthGanzhi(year, month) {
  const yearStem = ((year - 4) % 10 + 10) % 10;
  const branch = (month + 1) % 12;                    // 음력 정월이 인월
  const stem = ((yearStem * 2 + 2 + (month - 1)) % 10 + 10) % 10;   // 년상기월법
  return T.STEMS[stem] + T.BRANCHES[branch];
}

function sameMonthIn(year, month, preferLeap) {
  const same = lunarMonths(year).filter((m) => m.month === month);
  if (!same.length) throw new Error(`음력 ${year}년 ${month}월을 찾지 못했습니다`);
  const chosen = preferLeap ? (same.find((m) => m.isLeap) || same[0]) : same[0];
  return [chosen.start, chosen.days];
}

function tojeong(birthDay, year) {
  const birthYear = ymdOfDay(birthDay)[0];
  if (year < birthYear)
    throw new Error(`${year}년은 태어나기 전입니다 (출생 ${birthYear}년)`);
  const birthLunar = toLunar(birthDay);
  const koreanAge = year - birthYear + 1;

  const taeseGz = T.STEMS[((year - 4) % 10 + 10) % 10] + T.BRANCHES[((year - 4) % 12 + 12) % 12];
  const taese = [taeseGz, ganzhiNumber(taeseGz)];

  const [monthStartDay, monthDays] = sameMonthIn(year, birthLunar.month, birthLunar.isLeap);
  const wolgeonGz = lunarMonthGanzhi(year, birthLunar.month);
  const wolgeon = [wolgeonGz, ganzhiNumber(wolgeonGz)];

  const dayInMonth = Math.min(birthLunar.day, monthDays);
  const solarDay = monthStartDay + (dayInMonth - 1) * DAY_MS;
  const iljinGz = dayGanzhi(solarDay);
  const iljin = [iljinGz, ganzhiNumber(iljinGz)];

  const upper = (koreanAge + taese[1]) % 8 || 8;
  const middle = (wolgeon[1] + monthDays) % 6 || 6;
  const lower = (iljin[1] + dayInMonth) % 3 || 3;
  const number = upper * 100 + middle * 10 + lower;

  const [name, hanja, image] = T.TOJEONG.trigrams[upper - 1];
  const verse = [
    T.TOJEONG.upper[upper - 1],
    T.TOJEONG.middle[middle - 1],
    T.TOJEONG.lower[lower - 1],
    `${image}의 상(象)이다. ${T.TOJEONG.upperAdvice[upper - 1]}`,
  ];
  const note = "괘를 뽑는 셈은 전통 방식 그대로이고, 위 네 줄은 상괘의 팔괘 상과 "
    + "중괘·하괘의 결을 엮어 이 책력이 지은 글입니다. 1800년대 『토정비결』 "
    + `원문의 한시 구절이 아닙니다. 원문은 제${number}괘로 찾으시면 됩니다.`;
  const workings = [
    `나이 ${koreanAge}세(세는나이) + 태세 ${taese[0]} ${taese[1]} = ${koreanAge + taese[1]}`
    + ` → 8로 나눈 나머지 ${upper} (상괘)`,
    `월건 ${wolgeon[0]} ${wolgeon[1]} + 그 달 날수 ${monthDays} = ${wolgeon[1] + monthDays}`
    + ` → 6으로 나눈 나머지 ${middle} (중괘)`,
    `일진 ${iljin[0]} ${iljin[1]} + 음력 생일 ${dayInMonth} = ${iljin[1] + dayInMonth}`
    + ` → 3으로 나눈 나머지 ${lower} (하괘)`,
  ];
  return {
    year, koreanAge, upper, middle, lower, number,
    trigram: `${name}(${hanja}) — ${image}`,
    lunar: { year, month: birthLunar.month, day: dayInMonth,
             isLeap: birthLunar.isLeap, isLongMonth: monthDays === 30 },
    birthLunar, taese, wolgeon, iljin, monthDays, verse, workings, note,
  };
}

// --- 궁합 ------------------------------------------------------------------
function countryFits(f, y) {
  y = y || determineYongsin(f);
  const hasYeokma = f.hasShinsal("역마");
  const out = T.COUNTRIES.map((country) => {
    const weights = country.elements.length === 1 ? [1.0] : [0.6, 0.4];
    let raw = 0.0;
    const reasons = [];
    country.elements.forEach((element, i) => {
      const weight = weights[i];
      if (element === y.primary) { raw += 1.0 * weight; reasons.push(`${josa(element, "이")} 용신입니다`); }
      else if (element === y.secondary) { raw += 0.6 * weight; reasons.push(`${josa(element, "이")} 희신입니다`); }
      else if (y.avoid.includes(element)) {
        raw -= 0.9 * weight; reasons.push(`${josa(element, "이")} 기신이라 보탤 쪽이 아닙니다`);
      }
    });
    if (country.direction.startsWith(T.DIRECTION[y.primary][0])) {
      raw += 0.25;
      reasons.push(`방위가 용신 방위(${T.DIRECTION[y.primary]})와 겹칩니다`);
    }
    let score = clamp(50 + raw * 30, 0.0, 100.0);
    if (hasYeokma) {
      score = Math.min(100.0, score + 4);
      reasons.push("역마가 있어 외국 인연 자체가 수월한 편입니다");
    }
    if (!reasons.length)
      reasons.push("용신에도 기신에도 걸리지 않아 어느 쪽으로도 기울지 않습니다");
    if (country.split) reasons.push(country.split);
    const s = pyround(score, 1);
    let grade;
    if (s >= 68) grade = "잘 맞음";
    else if (s >= 57) grade = "무난함";
    else if (s >= 44) grade = "보통";
    else if (s >= 34) grade = "덜 맞음";
    else grade = "거스름";
    return { country, score: s, grade, reasons };
  });
  out.sort((a, b) => (b.score - a.score) || (a.country.name < b.country.name ? -1 : 1));
  return out;
}

function pairGrade(score) {
  if (score >= 72) return "서로 받치는 사이";
  if (score >= 60) return "잘 맞는 편";
  if (score >= 45) return "무난한 편";
  if (score >= 34) return "맞춰 가야 하는 사이";
  return "부딪치기 쉬운 사이";
}

function pairCompat(one, two) {
  const y1 = determineYongsin(one), y2 = determineYongsin(two);
  const dm1 = one.saju.dayMaster, dm2 = two.saju.dayMaster;
  const db1 = one.saju.day.branch, db2 = two.saju.day.branch;
  const el1 = T.STEM_ELEMENT[T.STEMS.indexOf(dm1)];
  const el2 = T.STEM_ELEMENT[T.STEMS.indexOf(dm2)];

  const findings = [], advice = [];
  let raw = 0.0;

  if (lookupPairMap(T.STEM_COMBO, dm1, dm2) !== null) {   // STEM_COMBO 는 {pair,to} 꼴이다
    raw += 1.0;
    findings.push(Finding("일간 천간합", `${josa(dm1, "과")} ${dm2}가 천간합을 이룹니다. `
      + "서로 끌리고 오래 붙어 있기 쉬운 짝입니다.", "강", true));
  } else if (el1 === el2) {
    raw += 0.2;
    findings.push(Finding("같은 오행 일간", `둘 다 ${el1} 일간입니다. 말이 통하고 `
      + "편하지만, 같은 것을 원해 부딪칠 수도 있습니다.", "중", null));
  } else if (shengOf(el1) === el2 || shengOf(el2) === el1) {
    raw += 0.7;
    const [giver, taker] = shengOf(el1) === el2 ? [dm1, dm2] : [dm2, dm1];
    findings.push(Finding("일간 상생", `${giver} 쪽이 ${taker} 쪽을 생(生)합니다. `
      + "한쪽이 받쳐 주는 구조라 편안하되, 주는 쪽이 지치지 않도록 살펴야 합니다.", "중", true));
  } else if (keOf(el1) === el2 || keOf(el2) === el1) {
    raw -= 0.5;
    findings.push(Finding("일간 상극", `${josa(el1, "과")} ${el2}가 서로 극하는 사이입니다. `
      + "긴장이 있는 대신 서로를 다듬기도 합니다. 역할이 분명하면 오히려 오래갑니다.", "중", false));
  }

  const rel = branchRelation(db1, db2);
  if (rel === "합") {
    raw += 1.1;
    findings.push(Finding("일지 합", `배우자궁 ${josa(db1, "과")} ${db2}가 합을 이룹니다. `
      + "궁합에서 가장 무겁게 보는 자리입니다.", "강", true));
  } else if (rel === "충") {
    raw -= 1.1;
    findings.push(Finding("일지 충", `배우자궁 ${josa(db1, "과")} ${db2}가 충합니다. `
      + "같이 있으면 자주 움직이게 되고, 사는 곳과 거리가 관계를 좌우하기 쉽습니다.", "강", false));
    advice.push("한집에 오래 붙어 있기보다, 각자의 시간과 공간을 분명히 두는 쪽이 "
      + "오히려 오래갑니다.");
  } else if (["형", "해", "원진", "파"].includes(rel)) {
    raw -= 0.6;
    findings.push(Finding(`일지 ${rel}`, `배우자궁끼리 ${rel}합니다. 크게 깨지지는 `
      + "않아도 까닭 없이 거슬리는 일이 쌓이기 쉽습니다.", "중", false));
    advice.push("쌓아 두지 말고 그때그때 말로 풀어야 합니다. 이 관계는 묵히면 커집니다.");
  } else if (db1 === db2) {
    raw += 0.3;
    findings.push(Finding("같은 일지", `배우자궁이 둘 다 ${db1}입니다. 사는 결이 `
      + "비슷해 편하지만 새로울 것이 적습니다.", "약", null));
  }

  for (const [you, myY, label] of [[two, y1, `${dm1} 일간 쪽`], [one, y2, `${dm2} 일간 쪽`]]) {
    const have = you.elements.percent[myY.primary] || 0.0;
    if (have >= 25) {
      raw += 0.6;
      findings.push(Finding(`${label} 용신을 상대가 가짐`,
        `${label}에 필요한 ${myY.primary} 기운을 상대가 ${fmt(have, 0)}% 들고 있습니다. `
        + "곁에 있는 것만으로 채워지는 쪽입니다.", "강", true));
    } else if (have <= 5) {
      raw -= 0.2;
      findings.push(Finding(`${label} 용신이 상대에게 없음`,
        `${label}에 필요한 ${myY.primary} 기운이 상대에게 ${fmt(have, 0)}%뿐입니다. `
        + "서로 채워 주기보다 각자 채워야 하는 사이입니다.", "약", false));
    }
    for (const bad of myY.avoid) {
      if ((you.elements.percent[bad] || 0.0) >= 35) {
        raw -= 0.5;
        findings.push(Finding(`${label} 기신이 상대에게 두터움`,
          `${label}이 피해야 할 ${bad} 기운을 상대가 ${fmt(you.elements.percent[bad], 0)}%로 많이 `
          + "들고 있습니다. 오래 붙어 있으면 피로해지기 쉽습니다.", "중", false));
        break;
      }
    }
  }

  const s1 = one.elements.isStrong, s2 = two.elements.isStrong;
  if (s1 !== s2) {
    raw += 0.4;
    findings.push(Finding("강약이 엇갈림",
      `한쪽은 ${one.elements.strengthLabel}, 다른 쪽은 ${two.elements.strengthLabel}입니다. `
      + "미는 쪽과 받치는 쪽이 나뉘어 역할이 분명해집니다.", "중", true));
  } else if (s1 && s2) {
    raw -= 0.3;
    findings.push(Finding("둘 다 신강", "둘 다 밀고 나가는 쪽입니다. 추진력은 "
      + "크지만 양보할 사람이 없어 자주 부딪칩니다.", "중", false));
    advice.push("결정권을 영역별로 미리 나눠 두십시오. 매번 겨루면 지칩니다.");
  } else {
    raw -= 0.2;
    findings.push(Finding("둘 다 신약", "둘 다 받쳐 주기를 바라는 쪽입니다. "
      + "편안하되 결정이 늦고 일이 미뤄지기 쉽습니다.", "중", false));
    advice.push("정해야 할 일에 기한을 걸어 두십시오. 둘 다 미루면 아무도 정하지 않습니다.");
  }

  const score = pyround(clamp(50 + raw * 13, 0.0, 100.0), 1);
  const headline = `${dm1}(${el1}) 일간과 ${dm2}(${el2}) 일간 — `
    + `${josa(String(pyround(score, 0)) + "점", "으로")} ${pairGrade(score)}입니다.`;
  if (!advice.length)
    advice.push("크게 걸리는 자리가 없습니다. 궁합보다 서로의 대운이 어긋나는 "
      + "시기를 함께 살펴 두는 편이 실제로 도움이 됩니다.");

  return { score, grade: pairGrade(score), findings, advice, headline };
}
