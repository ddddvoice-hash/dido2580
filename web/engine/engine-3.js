
// ===========================================================================
//  신살
// ===========================================================================

const POS_NAME = { "연주": "연지", "월주": "월지", "일주": "일지", "시주": "시지" };
const POS_ORDER = ["연지", "월지", "일지", "시지"];

function voidBranches(daySexagenaryIndex) {
  const sun = Math.floor(daySexagenaryIndex / 10);
  const first = ((10 - 2 * sun) % 12 + 12) % 12;
  return [T.BRANCHES[first], T.BRANCHES[(first + 1) % 12]];
}

function branchPositions(saju, target) {
  const targets = Array.isArray(target) ? target : [target];
  return saju.pillars.filter((p) => targets.includes(p.branch)).map((p) => POS_NAME[p.label]);
}

function findShinsal(saju) {
  const dm = saju.dayMaster;
  const hits = [];
  const add = (name, positions) => {
    if (!positions || !positions.length) return;
    const spec = T.SHINSAL[name];
    const ordered = Array.from(new Set(positions)).sort(
      (a, b) => (POS_ORDER.indexOf(a) < 0 ? 99 : POS_ORDER.indexOf(a))
              - (POS_ORDER.indexOf(b) < 0 ? 99 : POS_ORDER.indexOf(b)));
    hits.push({
      name, positions: ordered, meaning: spec.meaning, categories: spec.categories,
      isProminent: ordered.some((p) => p === "월지" || p === "일지"),
    });
  };

  add("문창귀인", branchPositions(saju, T.MUNCHANG[dm]));
  add("학당귀인", branchPositions(saju, T.HAKDANG[dm]));
  add("문곡귀인", branchPositions(saju, T.MUNGOK[dm]));
  add("천을귀인", branchPositions(saju, T.CHEONEUL[dm]));
  add("금여", branchPositions(saju, T.GEUMYEO[dm]));
  add("홍염", branchPositions(saju, T.HONGYEOM[dm]));
  if (T.YANGIN[dm]) add("양인", branchPositions(saju, T.YANGIN[dm]));

  const marks = { "화개": new Set(), "역마": new Set(), "도화": new Set() };
  for (const base of [saju.year.branch, saju.day.branch]) {
    for (const entry of T.TRIAD_MARKS) {
      if (entry.triad.includes(base)) {
        for (const key of Object.keys(entry.marks)) {
          for (const pos of branchPositions(saju, entry.marks[key])) marks[key].add(pos);
        }
      }
    }
  }
  for (const key of ["화개", "역마", "도화"]) add(key, Array.from(marks[key]).sort());

  add("고신", branchPositions(saju, T.GOSIN[saju.year.branch]));
  add("과숙", branchPositions(saju, T.GWASUK[saju.year.branch]));

  const present = new Set(saju.pillars.map((p) => p.branch));
  for (const pair of T.GWIMUN) {
    if (pair.every((b) => present.has(b))) { add("귀문관살", branchPositions(saju, pair)); break; }
  }
  const hasAll = (arr) => arr.every((b) => present.has(b));
  if (hasAll(T.CHEONRA) || hasAll(T.JIMANG)) {
    add("천라지망", branchPositions(saju, hasAll(T.CHEONRA) ? T.CHEONRA : T.JIMANG));
  }

  if (T.GWAEGANG.includes(saju.day.ganzhi)) {
    hits.push({ name: "괴강", positions: ["일주"], meaning: T.SHINSAL["괴강"].meaning,
                categories: T.SHINSAL["괴강"].categories, isProminent: false });
  }
  if (T.BAEKHO.includes(saju.day.ganzhi)) {
    hits.push({ name: "백호대살", positions: ["일주"], meaning: T.SHINSAL["백호대살"].meaning,
                categories: T.SHINSAL["백호대살"].categories, isProminent: false });
  }
  add("천문성", saju.pillars
      .filter((p) => T.CHEONMUN.includes(p.branch) && (p.label === "일주" || p.label === "시주"))
      .map((p) => POS_NAME[p.label]));

  const voids = voidBranches(saju.day.sexagenaryIndex);
  if (voids.includes(saju.day.branch)) add("배우자궁 공망", ["일지"]);
  if (saju.hour && voids.includes(saju.hour.branch)) add("자식궁 공망", ["시지"]);
  return hits;
}

// ===========================================================================
//  관계 — 합충형해파원진
// ===========================================================================

const pairKey = (a, b) => [a, b].sort().join("|");
function lookupPairMap(list, a, b) {
  const k = pairKey(a, b);
  for (const e of list) if (e.pair.join("|") === k) return e.to;
  return null;
}
function inPairList(list, a, b) {
  const k = pairKey(a, b);
  return list.some((p) => p.join("|") === k);
}
const POS_STEM = { "연주": "연간", "월주": "월간", "일주": "일간", "시주": "시간" };
const POS_BRANCH = { "연주": "연지", "월주": "월지", "일주": "일지", "시주": "시지" };

function judgeTransformation(saju, becomes) {
  const target = becomes;
  if (!target) return [false, ""];
  const reasons = [];
  const month = saju.monthBranch;
  const ruling = T.MONTH_BRANCH_SEASON[month];
  const gotMonth = target === ruling || target === shengOf(ruling);
  if (!gotMonth) reasons.push(`${month}월이라 ${target}의 기운을 얻지 못함`);

  let rooted = false;
  for (const p of saju.pillars) {
    if (T.STEM_ELEMENT[p.stemIndex] === target) { rooted = true; break; }
    for (const [hidden, ratio] of T.HIDDEN_STEMS[p.branch]) {
      if (T.STEM_ELEMENT[T.STEMS.indexOf(hidden)] === target && ratio >= 0.3) { rooted = true; break; }
    }
    if (rooted) break;
  }
  if (!rooted) reasons.push(`${josa(target, "이")} 원국에 뿌리내리지 못함`);

  return [gotMonth && rooted,
    (gotMonth && rooted) ? "월령과 뿌리를 모두 얻어 화(化)함"
                         : "합이불화 — " + reasons.join(", ")];
}

function findRelations(saju) {
  const stems = saju.pillars.map((p) => [POS_STEM[p.label], p.stem]);
  const branches = saju.pillars.map((p) => [POS_BRANCH[p.label], p.branch]);
  const found = [];
  const rel = (kind, detail, members, positions, becomes) =>
    ({ kind, detail, members, positions, becomes: becomes || null,
       transformed: null, note: "",
       involvesDayBranch: positions.includes("일지") });

  // 천간
  for (let i = 0; i < stems.length; i++) for (let j = i + 1; j < stems.length; j++) {
    const [pa, a] = stems[i], [pb, b] = stems[j];
    if (a !== b) {
      const to = lookupPairMap(T.STEM_COMBO, a, b);
      if (to) found.push(rel("합", "천간합", [a, b], [pa, pb], to));
      if (inPairList(T.STEM_CLASH, a, b)) found.push(rel("충", "천간충", [a, b], [pa, pb]));
    }
  }

  // 지지 — 셋
  const usedTriads = [];
  for (let i = 0; i < branches.length; i++)
    for (let j = i + 1; j < branches.length; j++)
      for (let k = j + 1; k < branches.length; k++) {
        const tri = [branches[i], branches[j], branches[k]];
        const names = Array.from(new Set(tri.map((x) => x[1])));
        if (names.length !== 3) continue;
        const key = names.slice().sort().join("|");
        const pos = tri.map((x) => x[0]);
        const chars = tri.map((x) => x[1]);
        for (const e of T.BRANCH_TRIAD) if (e.pair.join("|") === key) {
          found.push(rel("합", "삼합", chars, pos, e.to)); usedTriads.push(e.pair);
        }
        for (const e of T.BRANCH_DIRECTIONAL) if (e.pair.join("|") === key) {
          found.push(rel("합", "방합", chars, pos, e.to)); usedTriads.push(e.pair);
        }
        for (const e of T.THREE_PUNISH) if (e.pair.join("|") === key) {
          found.push(rel("형", e.to, chars, pos));
        }
      }

  // 지지 — 둘
  for (let i = 0; i < branches.length; i++) for (let j = i + 1; j < branches.length; j++) {
    const [pa, a] = branches[i], [pb, b] = branches[j];
    if (a === b) {
      if (T.SELF_PUNISH.includes(a)) found.push(rel("형", "자형", [a, b], [pa, pb]));
      continue;
    }
    const six = lookupPairMap(T.BRANCH_SIX_COMBO, a, b);
    if (six) found.push(rel("합", "육합", [a, b], [pa, pb], six));
    const mp = lookupPairMap(T.MUTUAL_PUNISH, a, b);
    if (mp) found.push(rel("형", mp, [a, b], [pa, pb]));
    if (inPairList(T.BRANCH_CLASH, a, b)) found.push(rel("충", "육충", [a, b], [pa, pb]));
    if (inPairList(T.BRANCH_HARM, a, b)) found.push(rel("해", "육해", [a, b], [pa, pb]));
    if (inPairList(T.BRANCH_BREAK, a, b)) found.push(rel("파", "파", [a, b], [pa, pb]));
    if (inPairList(T.BRANCH_RESENT, a, b)) found.push(rel("원진", "원진", [a, b], [pa, pb]));

    // 반합 — 왕지 포함, 온전한 삼합이 이미 있으면 제외
    for (const e of T.BRANCH_TRIAD) {
      const triad = e.pair;
      const subset = triad.includes(a) && triad.includes(b);
      if (!subset) continue;
      let cardinal = null;
      for (const c of T.TRIAD_CARDINAL) if (c.pair.join("|") === triad.join("|")) cardinal = c.to;
      if (cardinal !== a && cardinal !== b) continue;
      const already = usedTriads.some((t) => t.includes(a) && t.includes(b));
      if (already) continue;
      found.push(rel("합", "반합", [a, b], [pa, pb], e.to));
      break;
    }
  }

  // 합화 판정
  const clashed = new Set();
  for (const r of found) if (r.kind === "충") for (const p of r.positions) clashed.add(p);
  for (const r of found) {
    if (r.kind !== "합" || !r.becomes) continue;
    let [ok, note] = judgeTransformation(saju, r.becomes);
    if (ok && r.positions.some((p) => clashed.has(p))) {
      ok = false; note = "합이불화 — 합을 맺은 자리가 충을 맞아 방해받음";
    }
    r.transformed = ok; r.note = note;
  }

  return {
    items: found,
    ofKind: (kind) => found.filter((r) => r.kind === kind),
    at: (pos) => found.filter((r) => r.positions.includes(pos)),
    has: (kind, pos) => (pos ? found.filter((r) => r.positions.includes(pos)) : found)
                          .some((r) => r.kind === kind),
    counts: found.reduce((acc, r) => (acc[r.kind] = (acc[r.kind] || 0) + 1, acc), {}),
  };
}

// ===========================================================================
//  공용 지표
// ===========================================================================

function indexOf(percent, average) {
  if (average <= 0) return 50.0;
  return pyround(Math.min(100.0, percent / average * 50.0), 1);
}

function axisScores(gods, elements, shinsal) {
  const g = {}, e = {}, s = {};
  for (const n of Object.keys(gods.groupPercent)) g[n] = indexOf(gods.groupPercent[n], T.GROUP_BASELINE);
  for (const n of Object.keys(elements.percent)) e[n] = indexOf(elements.percent[n], T.ELEMENT_BASELINE[n]);
  const totalGod = psum(Object.values(gods.scores)) || 1.0;
  for (const n of Object.keys(gods.scores)) s[n] = indexOf(gods.scores[n] / totalGod * 100, T.GOD_BASELINE);

  const bonus = {}; for (const a of Object.keys(T.AXES)) bonus[a] = 0.0;
  for (const hit of shinsal) {
    const mult = hit.isProminent ? 2.0 : 1.0;
    for (const [axis, pts] of (T.SHINSAL_AXIS_BONUS[hit.name] || [])) bonus[axis] += pts * mult;
  }
  for (const a of Object.keys(bonus)) bonus[a] = Math.min(bonus[a], T.MAX_SHINSAL_BONUS);

  const raw = {
    "흡수력": 0.70 * g["인성"] + 0.30 * e["수"],
    "표현력": 0.60 * g["식상"] + 0.20 * e["화"] + 0.20 * e["목"],
    "논리력": 0.40 * e["금"] + 0.30 * e["수"] + 0.30 * s["정관"],
    "창의력": 0.45 * s["상관"] + 0.30 * s["편인"] + 0.25 * e["화"],
    "정밀성": 0.45 * s["정재"] + 0.35 * e["금"] + 0.20 * s["정관"],
    "몰입력": 0.50 * s["편인"] + 0.30 * e["토"] + 0.20 * g["인성"],
    "지구력": 0.40 * s["정관"] + 0.30 * e["토"] + 0.30 * s["정인"],
    "경쟁력": 0.60 * g["비겁"] + 0.40 * s["편관"],
    "실행력": 0.40 * s["편관"] + 0.30 * g["비겁"] + 0.30 * g["재성"],
    "소통력": 0.50 * s["식신"] + 0.30 * g["재성"] + 0.20 * s["정관"],
    "직관력": 0.50 * s["편인"] + 0.30 * e["수"] + 0.20 * e["화"],
  };
  const out = {};
  for (const k of Object.keys(raw)) {
    out[k] = pyround(clamp(raw[k] + bonus[k] + T.AXIS_OFFSET[k], 0.0, 100.0), 1);
  }
  return out;
}

function starFor(saju, gods, kind) {
  let group, primary, secondary, palace;
  if (kind === "배우자성") {
    group = saju.isMale ? "재성" : "관성";
    [primary, secondary] = saju.isMale ? ["정재", "편재"] : ["정관", "편관"];
    palace = "일지";
  } else {
    group = saju.isMale ? "관성" : "식상";
    [primary, secondary] = saju.isMale ? ["정관", "편관"] : ["식신", "상관"];
    palace = "시지";
  }
  const positions = Array.from(new Set(
    (gods.placements[primary] || []).concat(gods.placements[secondary] || []))).sort();
  const score = gods.groupPercent[group] || 0.0;
  return { kind, primary, secondary, score, positions, palace,
           isAbsent: score < 8.0, isExcessive: score > 35.0 };
}

function buildFeatures(saju) {
  const elements = elementProfile(saju);
  const gods = tenGodProfile(saju);
  const shinsal = findShinsal(saju);
  const relations = findRelations(saju);
  const voids = voidBranches(saju.day.sexagenaryIndex);
  const dm = saju.dayMaster;

  let yang = 0.0, yin = 0.0;
  for (const p of saju.pillars) {
    if (T.STEM_YANG[p.stemIndex]) yang += 1.0; else yin += 1.0;
    for (const [hidden, ratio] of T.HIDDEN_STEMS[p.branch]) {
      if (T.STEM_YANG[T.STEMS.indexOf(hidden)]) yang += ratio; else yin += ratio;
    }
  }
  yang = pyround(yang, 3); yin = pyround(yin, 3);
  const yTotal = (yang + yin) || 1.0;
  const yangPercent = pyround(yang / yTotal * 100, 1);
  let yyLabel, yyNote;
  if (yangPercent >= 80) yyLabel = "극양";
  else if (yangPercent >= 62) yyLabel = "양 우세";
  else if (yangPercent > 38) yyLabel = "음양 균형";
  else if (yangPercent > 20) yyLabel = "음 우세";
  else yyLabel = "극음";
  if (yangPercent >= 62) yyNote = "드러내고 밀고 나가는 힘이 앞섭니다. 시작은 빠르나 마무리와 축적에서 손해를 보기 쉽습니다.";
  else if (yangPercent > 38) yyNote = "뻗는 힘과 거두는 힘이 고르게 섞여 있습니다.";
  else yyNote = "안으로 쌓고 버티는 힘이 앞섭니다. 깊이는 있으나 드러내고 기회를 잡는 데서 늦기 쉽습니다.";

  const palaces = {};
  for (const p of saju.pillars) {
    const [standsFor, ageRange] = T.PALACE_MEANING[p.label];
    const hs = T.HIDDEN_STEMS[p.branch];
    let mainHidden = hs[0][0], best = hs[0][1];
    for (const [h, r] of hs) if (r > best) { best = r; mainHidden = h; }
    palaces[p.label] = {
      label: p.label, standsFor, ageRange,
      stemGod: p.label === "일주" ? null : tenGodOf(dm, p.stem),
      branchGod: tenGodOf(dm, mainHidden),
      stage: twelveStage(dm, p.branch),
      isVoid: voids.includes(p.branch),
      hiddenStems: hs,
    };
  }

  const godTotal = psum(Object.values(gods.scores)) || 1.0;
  const f = {
    saju, elements, gods, shinsal, relations, palaces,
    axes: axisScores(gods, elements, shinsal),
    yinyang: { yang, yin, yangPercent, label: yyLabel, note: yyNote },
    spouse: starFor(saju, gods, "배우자성"),
    child: starFor(saju, gods, "자식성"),
    void: voids,
    shinsalIn: (c) => shinsal.filter((h) => h.categories.includes(c)),
    hasShinsal: (n) => shinsal.some((h) => h.name === n),
    shinsalProminent: (n) => shinsal.some((h) => h.name === n && h.isProminent),
    group: (n) => gods.groupPercent[n] || 0.0,
    god: (n) => pyround((gods.scores[n] || 0.0) / godTotal * 100, 2),
  };
  f.dayBranchClashed = relations.ofKind("충").some((r) => r.involvesDayBranch);
  f.dayBranchCombined = relations.ofKind("합").some((r) => r.involvesDayBranch);
  f.dayBranchPunished = relations.ofKind("형").some((r) => r.involvesDayBranch);
  return f;
}
