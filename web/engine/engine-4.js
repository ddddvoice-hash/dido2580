
// ===========================================================================
//  용신
// ===========================================================================

// 파이썬 포맷 흉내 — f"{r:.0%}"
const pct0 = (ratio) => fmt(ratio * 100, 0) + "%";

function pickSecondary(primary, dmEl, isStrong, avoid) {
  const blocked = new Set(avoid); blocked.add(primary);
  if (isStrong) blocked.add(dmEl);
  for (const cand of [shengFrom(primary), shengOf(primary)]) {
    if (!blocked.has(cand)) return cand;
  }
  return null;
}

function determineYongsin(f) {
  const ep = f.elements;
  const dmEl = ep.dayMasterElement;
  const monthBranch = f.saju.monthBranch;
  const reasons = [];

  const drains = [shengOf(dmEl), keOf(dmEl), keFrom(dmEl)];
  const supports = [shengFrom(dmEl), dmEl];
  let eokbu, eokbuAvoid;

  if (ep.isStrong) {
    const pool = drains.slice().sort((a, b) => (-ep.percent[a]) - (-ep.percent[b]));
    eokbu = pool[0];
    reasons.push(`일간 ${josa(dmEl, "이")} ${ep.strengthLabel}(${pct0(ep.strengthRatio)})이라 `
      + `기운을 빼주는 쪽이 필요합니다. 설기·극제하는 ${drains.join("·")} 중 `
      + `세력이 남아 있는 ${josa(eokbu, "을")} 억부용신으로 봅니다.`);
    eokbuAvoid = supports.slice();
  } else {
    const pool = supports.slice().sort((a, b) => (-ep.percent[a]) - (-ep.percent[b]));
    eokbu = pool[0];
    reasons.push(`일간 ${josa(dmEl, "이")} ${ep.strengthLabel}(${pct0(ep.strengthRatio)})이라 `
      + `받쳐 주는 쪽이 필요합니다. 생조하는 ${supports.join("·")} 중 `
      + `${josa(eokbu, "을")} 억부용신으로 봅니다.`);
    eokbuAvoid = drains.slice();
  }

  const johu = T.SEASON_NEED[monthBranch];
  if (johu) {
    const season = ["해", "자", "축"].includes(monthBranch) ? "겨울" : "여름";
    reasons.push(`${monthBranch}월(${season}) 생이라 조후로는 ${josa(johu, "이")} 필요합니다.`);
  }

  let primary, method;
  if (!johu) { primary = eokbu; method = "억부"; }
  else if (johu === eokbu) {
    primary = eokbu; method = "억부+조후";
    reasons.push("억부와 조후가 같은 오행을 가리켜 용신이 뚜렷합니다.");
  } else if (ep.percent[johu] < 12.0) {
    primary = johu; method = "조후";
    reasons.push(`억부는 ${josa(eokbu, "을")} 가리키지만 조후에 필요한 ${josa(johu, "이")} `
      + `${fmt(ep.percent[johu], 1)}%로 거의 없어, 조후를 앞세워 ${josa(johu, "을")} `
      + "용신으로 잡았습니다. 유파에 따라 결론이 갈리는 지점입니다.");
  } else {
    primary = eokbu; method = "억부";
    reasons.push(`조후로는 ${josa(johu, "이")} 필요하나 이미 ${fmt(ep.percent[johu], 1)}% 있어, `
      + `억부를 따라 ${josa(eokbu, "을")} 용신으로 잡았습니다.`);
  }

  const avoidSrc = method !== "조후" ? eokbuAvoid : [keFrom(primary)];
  const avoid = avoidSrc.filter((e) => e !== primary);
  const secondary = pickSecondary(primary, dmEl, ep.isStrong, avoid);

  return {
    primary, secondary,
    avoid: Array.from(new Set(avoid)).sort(),
    method, reasons,
    direction: T.DIRECTION[primary], color: T.COLOR[primary],
    numbers: T.NUMBERS[primary], terrain: T.TERRAIN[primary],
  };
}

// --- 지리·풍수 -------------------------------------------------------------
const DIRECTION_NOTE = {
  "동": "나아가고 시작하는 방위. 새로 벌이는 일과 성장에 기운을 보탠다.",
  "남": "드러내고 밝히는 방위. 이름을 알리고 사람을 모으는 일에 맞는다.",
  "서": "거두고 정리하는 방위. 결실을 맺고 판단을 내리는 일에 맞는다.",
  "북": "모으고 감추는 방위. 공부와 축적, 조용히 준비하는 일에 맞는다.",
  "중앙(남서·북동)": "품고 버티는 방위. 중개와 조정, 쌓아 두는 일에 맞는다.",
};
const SITE_FACTORS = [
  ["좌향(坐向)", "건물이 어느 쪽을 등지고 어느 쪽을 바라보는가. 나침반으로 실측해야 한다."],
  ["형기(形氣)", "주변 산세와 물길의 모양. 뒤를 받쳐 주는 산, 앞이 트인 정도, 물이 드는 방향 — 지도와 현장이 있어야 본다."],
  ["도로와 물", "도로의 방향과 경사, 하천·배수의 흐름. 현대 도시에서는 도로가 물의 역할을 대신한다고 본다."],
  ["양택삼요(陽宅三要)", "대문·안방·부엌의 상대 위치. 집의 평면도가 있어야 한다."],
  ["시간(이기론)", "언제 지었고 언제 들어가는가. 삼원구운(三元九運)처럼 연대를 따지는 체계가 따로 있다."],
];
function adviceFor(element, role) {
  const direction = T.DIRECTION[element];
  return { element, role, direction, colors: T.COLOR[element],
           numbers: T.NUMBERS[element], terrain: T.TERRAIN[element],
           note: DIRECTION_NOTE[direction], favourable: role === "용신" || role === "희신" };
}
function readGeomancy(f) {
  const y = determineYongsin(f);
  const favourable = [adviceFor(y.primary, "용신")];
  if (y.secondary && y.secondary !== y.primary) favourable.push(adviceFor(y.secondary, "희신"));
  const avoid = y.avoid.filter((e) => e !== y.primary && e !== y.secondary)
                       .map((e) => adviceFor(e, "기신"));
  const limits = ["풍수는 사람이 아니라 터를 보는 학문입니다. 아래 다섯 가지는 생년월일시에 들어 있지 않으므로, 사주만으로는 특정 집·땅·사무실의 길흉을 판단할 수 없습니다."]
    .concat(SITE_FACTORS.map(([n, w]) => `${n} — ${w}`))
    .concat(["위에 적은 방위·색·지형은 '이 사람이 어느 기운을 보태면 좋은가'라는 명리의 결론이지, 터의 감정이 아닙니다. 둘을 합치려면 터 쪽 정보를 별도로 측정한 다음 함께 보아야 합니다."]);
  const best = favourable[0];
  return { yongsin: y, favourable, avoid, limits,
           headline: best ? `${best.direction}쪽 · ${best.colors} · ${best.element}의 기운`
                          : "뚜렷한 방위 친화성 없음" };
}

// ===========================================================================
//  운세 — 시간축
// ===========================================================================

const yearGanzhi = (year) => [((year - 4) % 10 + 10) % 10, ((year - 4) % 12 + 12) % 12];
const relationLabel = (r) => (r ? (T.RELATION_HANJA[r] || r) : "");

function branchRelation(a, b) {
  if (a === b) return T.SELF_PUNISH.includes(a) ? "형" : null;
  if (inPairList(T.BRANCH_CLASH, a, b)) return "충";
  if (lookupPairMap(T.MUTUAL_PUNISH, a, b)) return "형";
  if (lookupPairMap(T.BRANCH_SIX_COMBO, a, b)) return "합";
  for (const e of T.BRANCH_TRIAD) {
    const triad = e.pair;
    if (triad.includes(a) && triad.includes(b)) {
      let cardinal = null;
      for (const c of T.TRIAD_CARDINAL) if (c.pair.join("|") === triad.join("|")) cardinal = c.to;
      if (cardinal === a || cardinal === b) return "합";
    }
  }
  if (inPairList(T.BRANCH_HARM, a, b)) return "해";
  if (inPairList(T.BRANCH_RESENT, a, b)) return "원진";
  return null;
}

const YEOKMA_OF = { "인": "신", "사": "해", "신": "인", "해": "사" };

function makePeriod(f, kind, label, pillar, startAge, year) {
  const saju = f.saju, dm = saju.dayMaster;
  const hs = T.HIDDEN_STEMS[pillar.branch];
  let mainHidden = hs[0][0], best = hs[0][1];
  for (const [h, r] of hs) if (r > best) { best = r; mainHidden = h; }

  let dohwa = false, yeokma = false;
  for (const base of [saju.year.branch, saju.day.branch]) {
    for (const e of T.BRANCH_TRIAD) {
      const triad = e.pair;
      if (!triad.includes(base)) continue;
      let cardinal = null;
      for (const c of T.TRIAD_CARDINAL) if (c.pair.join("|") === triad.join("|")) cardinal = c.to;
      if (pillar.branch === cardinal) dohwa = true;
      const gen = triad.find((b) => YEOKMA_OF[b]);
      if (gen && pillar.branch === YEOKMA_OF[gen]) yeokma = true;
    }
  }

  return {
    kind, label, pillar, ganzhi: pillar.ganzhi,
    stemGod: tenGodOf(dm, pillar.stem),
    branchGod: tenGodOf(dm, mainHidden),
    dayBranchRelation: branchRelation(pillar.branch, saju.day.branch),
    monthBranchRelation: branchRelation(pillar.branch, saju.month.branch),
    isDohwa: dohwa, isYeokma: yeokma,
    startAge: startAge === undefined ? null : startAge,
    year: year === undefined ? null : year,
  };
}

function luckPeriods(f) {
  return f.saju.luckPillars.map((lp) => makePeriod(
    f, "대운", `${fmt(lp.startAge, 0)}~${fmt(lp.endAge, 0)}세`, lp.pillar, lp.startAge));
}
function annualPeriods(f, startYear, count) {
  const out = [];
  for (let y = startYear; y < startYear + count; y++) {
    const [si, bi] = yearGanzhi(y);
    out.push(makePeriod(f, "세운", `${y}년`, Pillar("세운", si, bi), undefined, y));
  }
  return out;
}
function monthlyPeriods(f, year) {
  const [ys] = yearGanzhi(year);
  const out = [];
  for (let order = 0; order < 12; order++) {
    const stem = (ys * 2 + 2 + order) % 10;
    const branch = (order + 2) % 12;
    out.push(makePeriod(f, "월운", `${year}년 ${T.BRANCHES[branch]}월`,
                        Pillar("월운", stem, branch)));
  }
  return out;
}

function periodScore(f, period, signal) {
  const gw = signal.god_weights;
  let raw = (gw[period.stemGod] || 0.0) * 0.55 + (gw[period.branchGod] || 0.0) * 0.45;
  const dr = period.dayBranchRelation;
  if (dr === "충") raw += signal.clash_day;
  else if (dr === "합") raw += signal.combine_day;
  else if (dr === "형") raw += signal.punish_day;
  else if (dr === "해" || dr === "원진") raw += signal.harm_day;
  if (period.monthBranchRelation === "충") raw += signal.clash_month;
  if (period.isDohwa) raw += signal.dohwa;
  if (period.isYeokma) raw += signal.yeokma;
  return pyround(clamp(50 + raw * 20, 0.0, 100.0), 1);
}

const DAY_PALACE_NAME = {
  "결혼": "배우자궁", "이혼": "배우자궁", "재혼": "배우자궁", "연애": "배우자궁",
  "자식": "가정의 자리",
};
const dayPalaceName = (event) => DAY_PALACE_NAME[event] || "나의 자리";

function timingGrade(score) {
  if (score >= 72) return "신호 강함";
  if (score >= 64) return "신호 뚜렷";
  return "신호 있음";
}

function eventTiming(f, event, fromYear, toYear, top, minScore) {
  top = top === undefined ? 5 : top;
  minScore = minScore === undefined ? 58.0 : minScore;
  const signal = T.SIGNALS[event];
  const birthYear = f.saju.timeInfo.wall.y;
  const lucks = luckPeriods(f);
  const luckFor = (year) => {
    const age = year - birthYear;
    return lucks.find((lp) => lp.startAge !== null
      && lp.startAge <= age && age < lp.startAge + 10) || null;
  };

  const hits = [];
  for (const annual of annualPeriods(f, fromYear, toYear - fromYear + 1)) {
    const luck = luckFor(annual.year);
    const a = periodScore(f, annual, signal);
    const l = luck ? periodScore(f, luck, signal) : 50.0;
    const combined = pyround(l * 0.5 + a * 0.5, 1);

    const reasons = [];
    if (luck) reasons.push(`대운 ${luck.label} ${luck.ganzhi}(${luck.stemGod}/${luck.branchGod})`);
    reasons.push(`세운 ${annual.ganzhi}(${annual.stemGod}/${annual.branchGod})`);
    if (annual.dayBranchRelation)
      reasons.push(`세운이 ${josa(dayPalaceName(signal.name), "을")} ${relationLabel(annual.dayBranchRelation)}`);
    if (luck && luck.dayBranchRelation)
      reasons.push(`대운이 ${josa(dayPalaceName(signal.name), "을")} ${relationLabel(luck.dayBranchRelation)}`);
    if (annual.isDohwa) reasons.push("도화가 동함");
    if (annual.isYeokma) reasons.push("역마가 동함");

    if (combined >= minScore) {
      hits.push({ event, year: annual.year, yearLabel: annual.label,
                  annual, luck, score: combined, reasons, grade: timingGrade(combined) });
    }
  }
  hits.sort((x, y) => y.score - x.score);
  return hits.slice(0, top);
}
