
// --- 출생 시각 보정 --------------------------------------------------------
// basis: "standard" | "local" | "true"
function resolveBirthTime(y, mo, d, h, mi, placeKey, basis) {
  const place = T.PLACES[placeKey] || T.PLACES["서울"];
  const z = resolveZone(place.tz, y, mo, d, h, mi);
  const utcMs = z.utcMs;

  // 서머타임을 뺀 '본래' 표준자오선 (offset·dst 는 초)
  const baseOffset = z.offset - z.dst;
  const standardMeridian = baseOffset / 3600 * 15;
  const lonShift = (place.longitude - standardMeridian) * 4;
  const eot = equationOfTime(julianDayFromMs(utcMs));

  let shift = 0;
  if (basis !== "standard") { shift += lonShift; shift -= z.dst / 60; }
  if (basis === "true") { shift += eot; }

  // 태양시 = 시계 시각(naive) + shift
  const wallNaive = Date.UTC(y, mo - 1, d, h, mi);
  const solarMs = wallNaive + Math.round(shift * 60000);
  const sd = new Date(solarMs);
  return {
    place, basis,
    wall: { y, mo, d, h, mi },
    utcMs, utcAt: fromMs(utcMs),
    solar: {
      y: sd.getUTCFullYear(), mo: sd.getUTCMonth() + 1, d: sd.getUTCDate(),
      h: sd.getUTCHours(), mi: sd.getUTCMinutes(),
    },
    offsetSeconds: z.offset, offsetMinutes: z.offset / 60, dstActive: z.dst > 0,
    longitudeShift: lonShift, equationOfTime: eot,
    totalShift: shift,
  };
}

function buildSaju(opts) {
  const { year, month, day, hour, minute, isMale, place, basis,
          hourKnown, lateZiNextDay, luckCount } = Object.assign({
    hour: 0, minute: 0, place: "서울", basis: "local",
    hourKnown: true, lateZiNextDay: true, luckCount: 10,
  }, opts);

  const ti = resolveBirthTime(year, month, day, hour, minute, place, basis);
  const utcAt = ti.utcAt;
  const s = ti.solar;

  // --- 연주: 입춘을 새해로 ---
  const birthUtcYear = new Date(ti.utcMs).getUTCFullYear();
  const lc = lichunAt(birthUtcYear);
  const sajuYear = utcAt >= lc ? birthUtcYear : birthUtcYear - 1;
  const yearP = Pillar("연주", (sajuYear - 4) % 10, (sajuYear - 4) % 12);

  // --- 월주: 절입 경계, 년상기월법 ---
  const prevJ = previousJie(utcAt);
  const mBranch = T.BRANCHES.indexOf(prevJ.branch);
  const order = ((mBranch - 2) % 12 + 12) % 12;
  const monthP = Pillar("월주", (yearP.stemIndex * 2 + 2 + order) % 10, mBranch);

  // --- 일주 ---
  let jdn = jdnOf(s.y, s.mo, s.d);
  if (lateZiNextDay && s.h >= 23) jdn += 1;
  const dIdx = ((jdn - DAY_ANCHOR_JDN) % 60 + 60) % 60;
  const dayP = Pillar("일주", dIdx % 10, dIdx % 12);

  // --- 시주: 일상기시법 ---
  let hourP = null;
  if (hourKnown) {
    const hb = Math.floor((s.h + 1) / 2) % 12;
    hourP = Pillar("시주", (dayP.stemIndex * 2 + hb) % 10, hb);
  }

  // --- 대운 ---
  const forward = yearP.isYang === isMale;
  const nj = nextJie(utcAt);
  const days = forward ? (nj.at - utcAt) / 86400000 : (utcAt - prevJ.at) / 86400000;
  const startAge = pyround(days / 3, 2);
  const luckPillars = [];
  const base = monthP.sexagenaryIndex;
  for (let i = 1; i <= luckCount; i++) {
    const idx = forward ? ((base + i) % 60) : (((base - i) % 60) + 60) % 60;
    luckPillars.push({
      startAge: pyround(startAge + (i - 1) * 10, 2),
      endAge: pyround(startAge + (i - 1) * 10, 2) + 10,
      pillar: Pillar(i + "대운", idx % 10, idx % 12),
    });
  }

  // --- 경고 ---
  const warnings = [];
  const toPrevMin = (utcAt - prevJ.at) / 60000, toNextMin = (nj.at - utcAt) / 60000;
  const kst = (t) => {
    const dd = new Date(toMs(t) + ti.offsetSeconds * 1000);
    const p2 = (n) => String(n).padStart(2, "0");
    return `${p2(dd.getUTCMonth() + 1)}-${p2(dd.getUTCDate())} ${p2(dd.getUTCHours())}:${p2(dd.getUTCMinutes())}`;
  };
  if (toPrevMin < 30) warnings.push(
    `${prevJ.name} 절입(${kst(prevJ.at)}) ${fmt(toPrevMin, 0)}분 뒤에 태어났습니다. 월주가 갈리는 경계이니 만세력으로 확인하세요.`);
  if (toNextMin < 30) warnings.push(
    `${nj.name} 절입(${kst(nj.at)}) ${fmt(toNextMin, 0)}분 전에 태어났습니다. 월주가 갈리는 경계이니 만세력으로 확인하세요.`);
  if (hourKnown && (s.h === 23 || s.h === 0)) warnings.push(
    `자시(23~01시) 출생입니다. 일주를 언제 넘길지 학설이 갈리므로 현재 '${lateZiNextDay ? "정자시" : "야자시"}설'로 계산했습니다.`);
  if (ti.dstActive) warnings.push(
    "서머타임 시행 기간에 태어났습니다. 출생 기록의 시각이 이미 표준시로 환산된 값이라면 결과가 한 시간 밀릴 수 있습니다.");
  if (!hourKnown) warnings.push("출생 시각을 몰라 시주를 비웠습니다. 해석의 정밀도가 떨어집니다.");

  const pillars = [yearP, monthP, dayP].concat(hourP ? [hourP] : []);
  return {
    year: yearP, month: monthP, day: dayP, hour: hourP,
    pillars, hasHour: !!hourP,
    dayMaster: dayP.stem, dayMasterElement: dayP.stemElement,
    monthBranch: monthP.branch,
    timeInfo: ti, isMale, sajuYear,
    luckForward: forward, luckStartAge: startAge, luckPillars,
    warnings, prevJie: prevJ, nextJie: nj,
  };
}

// ===========================================================================
//  십성 · 오행 세력
// ===========================================================================

const WEIGHTS = {
  연주: { stem: 1.0, branch: 1.0 }, 월주: { stem: 1.2, branch: 1.8 },
  일주: { stem: 1.0, branch: 1.4 }, 시주: { stem: 1.0, branch: 1.0 },
};
const wFor = (label, isStem) => WEIGHTS[label][isStem ? "stem" : "branch"];

function tenGodOf(dayMaster, otherStem) {
  const dmI = T.STEMS.indexOf(dayMaster), otI = T.STEMS.indexOf(otherStem);
  const dmEl = T.STEM_ELEMENT[dmI], otEl = T.STEM_ELEMENT[otI];
  const same = T.STEM_YANG[dmI] === T.STEM_YANG[otI];
  if (otEl === dmEl) return same ? "비견" : "겁재";
  if (otEl === shengOf(dmEl)) return same ? "식신" : "상관";
  if (otEl === keOf(dmEl)) return same ? "편재" : "정재";
  if (otEl === keFrom(dmEl)) return same ? "편관" : "정관";
  return same ? "편인" : "정인";
}

function twelveStage(dayMaster, branch) {
  const dmI = T.STEMS.indexOf(dayMaster);
  const start = T.CHANGSAENG_BRANCH[dayMaster];
  const b = T.BRANCHES.indexOf(branch);
  const offset = T.STEM_YANG[dmI] ? ((b - start) % 12 + 12) % 12 : ((start - b) % 12 + 12) % 12;
  return T.TWELVE_STAGES[offset];
}

function elementProfile(saju) {
  const raw = {};
  for (const p of saju.pillars) {
    raw[p.stemElement] = (raw[p.stemElement] || 0) + wFor(p.label, true);
    const bw = wFor(p.label, false);
    for (const [hidden, ratio] of T.HIDDEN_STEMS[p.branch]) {
      const el = T.STEM_ELEMENT[T.STEMS.indexOf(hidden)];
      raw[el] = (raw[el] || 0) + bw * ratio;
    }
  }
  const rawFull = {}; for (const e of T.ELEMENTS) rawFull[e] = pyround(raw[e] || 0, 4);
  const weighted = {};
  for (const e of T.ELEMENTS) weighted[e] = pyround(rawFull[e] * seasonFactor(e, saju.monthBranch), 4);
  const total = psum(T.ELEMENTS.map((e) => weighted[e])) || 1.0;
  const percent = {}; for (const e of T.ELEMENTS) percent[e] = pyround(weighted[e] / total * 100, 1);

  const dmEl = saju.dayMasterElement;
  const support = weighted[dmEl] + weighted[shengFrom(dmEl)];
  const drain = weighted[shengOf(dmEl)] + weighted[keOf(dmEl)] + weighted[keFrom(dmEl)];
  const ratio = pyround(support / ((support + drain) || 1.0), 4);
  let label;
  if (ratio >= 0.62) label = "신강";
  else if (ratio >= 0.52) label = "중화신강";
  else if (ratio >= 0.48) label = "중화";
  else if (ratio >= 0.38) label = "중화신약";
  else label = "신약";

  return {
    raw: rawFull, weighted, percent, dayMasterElement: dmEl,
    supportScore: pyround(support, 3), drainScore: pyround(drain, 3),
    strengthRatio: ratio, isStrong: ratio >= 0.5, strengthLabel: label,
    dominant: T.ELEMENTS.reduce((a, b) => percent[a] >= percent[b] ? a : b),
    missing: T.ELEMENTS.filter((e) => percent[e] < 5.0),
  };
}

const POSITION_NAME = {
  "연주": ["연간", "연지"], "월주": ["월간", "월지"],
  "일주": ["일간", "일지"], "시주": ["시간", "시지"],
};

function tenGodProfile(saju) {
  const scores = {}; for (const g of T.TEN_GODS) scores[g] = 0.0;
  const placements = {};
  const dm = saju.dayMaster;
  const push = (god, pos) => { (placements[god] = placements[god] || []).push(pos); };

  for (const p of saju.pillars) {
    if (p.label !== "일주") {
      const god = tenGodOf(dm, p.stem);
      let w = wFor(p.label, true) * seasonFactor(p.stemElement, saju.monthBranch);
      scores[god] += w;
      push(god, POSITION_NAME[p.label][0]);
    }
    const bw = wFor(p.label, false);
    for (const [hidden, ratio] of T.HIDDEN_STEMS[p.branch]) {
      const god = tenGodOf(dm, hidden);
      const el = T.STEM_ELEMENT[T.STEMS.indexOf(hidden)];
      scores[god] += bw * ratio * seasonFactor(el, saju.monthBranch);
      if (ratio >= 0.5) push(god, POSITION_NAME[p.label][1]);
    }
  }
  for (const k of Object.keys(scores)) scores[k] = pyround(scores[k], 4);

  const groupScores = {}; for (const g of T.GROUPS) groupScores[g] = 0.0;
  for (const god of Object.keys(scores)) groupScores[T.TEN_GOD_GROUP[god]] += scores[god];
  for (const k of Object.keys(groupScores)) groupScores[k] = pyround(groupScores[k], 4);
  const total = psum(T.GROUPS.map((g) => groupScores[g])) || 1.0;
  const groupPercent = {};
  for (const g of T.GROUPS) groupPercent[g] = pyround(groupScores[g] / total * 100, 1);

  return { scores, groupScores, groupPercent, placements };
}
