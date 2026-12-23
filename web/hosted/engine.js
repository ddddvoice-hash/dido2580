// ===========================================================================
//  사주 엔진 — 파이썬 패키지(saju/)의 JS 포트.
//  표는 전부 파이썬에서 덤프한 T 에 들어 있고, 여기에는 논리만 둔다.
// ===========================================================================

// --- 파이썬 round() 와 같은 반올림 -----------------------------------------
// 파이썬의 round() 는 값의 *정확한 2진 표현* 을 보고 반올림하며, 정확히 절반인
// 경우에만 짝수 쪽으로 간다. 10의 거듭제곱을 곱해 흉내내면 곱셈에서 생긴
// 오차 때문에 끝자리가 갈린다(78.65 → 78.7 vs 78.6). 그래서 두 단계로 나눈다.
//   1) 정확히 절반인가? n자리에서 동점이 되는 double 은 x = 홀수/2^(n+1) 뿐이다.
//      (x = (k+0.5)/10^n 이 2진수로 떨어지려면 5^n 이 약분돼야 하기 때문.)
//      2의 거듭제곱 곱셈은 오차가 없으므로 이 검사는 정확하다.
//   2) 동점이면 짝수 쪽으로, 아니면 toFixed 에 맡긴다. toFixed 는 명세상
//      정확한 값에서 가장 가까운 쪽으로 반올림하므로 동점만 처리하면 일치한다.
function pyround(x, n) {
  n = n || 0;
  if (!isFinite(x)) return x;
  const t = x * Math.pow(2, n + 1);
  if (Number.isInteger(t) && Math.abs(t % 2) === 1) {
    const p = Math.pow(10, n);
    const lo = Math.floor(x * p);
    return (Math.abs(lo % 2) === 0 ? lo : lo + 1) / p;
  }
  return Number(x.toFixed(n));
}
// 파이썬 포맷 흉내 — f"{x:.1f}" 는 정확한 값의 짝수 반올림이다.
const fmt = (x, n) => pyround(x, n).toFixed(n);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// 파이썬 3.12+ 의 sum() 은 부동소수점에 Neumaier 보정합을 쓴다. 순진하게
// 왼쪽부터 더하면 마지막 자리가 갈리므로(42.85 vs 42.849999999999994),
// 파이썬이 sum() 을 쓰는 자리에서는 이쪽을 쓴다.
function psum(arr) {
  let hi = 0.0, lo = 0.0;
  for (let i = 0; i < arr.length; i++) {
    const x = arr[i];
    const t = hi + x;
    if (Math.abs(hi) >= Math.abs(x)) lo += (hi - t) + x;
    else lo += (x - t) + hi;
    hi = t;
  }
  return hi + lo;
}

// --- 오행 상생상극 ---------------------------------------------------------
const shengOf = (e) => T.SHENG[e];
const shengFrom = (e) => Object.keys(T.SHENG).find((k) => T.SHENG[k] === e);
const keOf = (e) => T.KE[e];
const keFrom = (e) => Object.keys(T.KE).find((k) => T.KE[k] === e);

function seasonFactor(element, monthBranch) {
  const ruling = T.MONTH_BRANCH_SEASON[monthBranch];
  if (element === ruling) return T.WANGSANG["왕"];
  if (element === shengOf(ruling)) return T.WANGSANG["상"];
  if (element === shengFrom(ruling)) return T.WANGSANG["휴"];
  if (element === keFrom(ruling)) return T.WANGSANG["수"];
  return T.WANGSANG["사"];
}

// --- 한국어 조사 -----------------------------------------------------------
const HANGUL_START = 0xac00, HANGUL_END = 0xd7a3;
const JOSA_PAIRS = {
  "은": ["은", "는"], "는": ["은", "는"],
  "이": ["이", "가"], "가": ["이", "가"],
  "을": ["을", "를"], "를": ["을", "를"],
  "과": ["과", "와"], "와": ["과", "와"],
  "으로": ["으로", "로"], "로": ["으로", "로"],
  "이라": ["이라", "라"], "라": ["이라", "라"],
};
function hasFinal(word) {
  if (!word) return false;
  const last = word[word.length - 1];
  const code = last.codePointAt(0);
  if (code >= HANGUL_START && code <= HANGUL_END) return (code - HANGUL_START) % 28 !== 0;
  if (/[0-9]/.test(last)) return "0136780".includes(last);
  return true;
}
function josa(word, particle) {
  const pair = JOSA_PAIRS[particle];
  if (!pair) return word + particle;
  return word + (hasFinal(word) ? pair[0] : pair[1]);
}

// ===========================================================================
//  시각 — 세계시, 표준시 이력, 경도 보정, 균시차
// ===========================================================================

const EPOCH = Date.UTC(1900, 0, 1);              // 덤프 기준점 (밀리초)
const toMs = (t) => EPOCH + t;
const fromMs = (ms) => ms - EPOCH;

// 지역 시계 시각(연,월,일,시,분)을 그 지역 표준시로 해석해 UTC ms 로.
// 전이표는 [UTC밀리초, offset초, dst초] 이 UTC 오름차순.
function resolveZone(tzName, y, mo, d, h, mi) {
  const table = T.TZ[tzName];
  const wall = fromMs(Date.UTC(y, mo - 1, d, h, mi));   // '시계값을 UTC로 본' 값

  // offset o 가 맞으려면 (wall - o) 시점에 실제로 o 가 쓰이고 있어야 한다.
  // 서머타임이 끝나는 시각에는 같은 시계값이 두 번 오므로 조건을 만족하는
  // offset 이 둘 나온다. 파이썬 zoneinfo 는 fold=0, 곧 이른 쪽을 쓰므로
  // 여기서도 UTC 가 이른 후보를 택한다.
  const base = tzIndexAt(table, wall);
  const valid = [];
  for (let k = Math.max(0, base - 2); k <= Math.min(table.length - 1, base + 2); k++) {
    const o = table[k][1];
    const utc = wall - o * 1000;
    const j = tzIndexAt(table, utc);
    if (table[j][1] === o) valid.push({ off: o, dst: table[j][2], utc });
  }
  if (valid.length) {
    valid.sort((a, b) => a.utc - b.utc);
    const v = valid[0];
    return { utcMs: toMs(v.utc), offset: v.off, dst: v.dst };
  }
  // 서머타임이 시작되며 건너뛴 한 시간 — 그런 시계값은 존재하지 않는다.
  // PEP 495 의 fold=0 과 같이 전이 직전의 offset 을 쓴다.
  for (let k = Math.max(1, base - 2); k <= Math.min(table.length - 1, base + 2); k++) {
    const prev = table[k - 1][1], next = table[k][1];
    if (next <= prev) continue;
    const gapFrom = table[k][0] + prev * 1000;
    const gapTo = table[k][0] + next * 1000;
    if (wall >= gapFrom && wall < gapTo)
      return { utcMs: toMs(wall - prev * 1000), offset: prev, dst: table[k - 1][2] };
  }
  return { utcMs: toMs(wall - table[base][1] * 1000), offset: table[base][1], dst: table[base][2] };
}
function tzIndexAt(table, utc) {
  let lo = 0, hi = table.length - 1, idx = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (table[mid][0] <= utc) { idx = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return idx;
}

function julianDayFromMs(ms) {
  const dt = new Date(ms);
  let y = dt.getUTCFullYear(), m = dt.getUTCMonth() + 1;
  const day = dt.getUTCDate()
    + (dt.getUTCHours() + (dt.getUTCMinutes() + dt.getUTCSeconds() / 60) / 60) / 24;
  if (m <= 2) { y -= 1; m += 12; }
  const a = Math.floor(y / 100);
  const b = 2 - a + Math.floor(a / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + b - 1524.5;
}
const julianCentury = (jd) => (jd - 2451545.0) / 36525.0;
function yearOfJd(jd) { return 2000.0 + (jd - 2451545.0) / 365.25; }

// ΔT — saju/solar_terms.py 의 delta_t 와 같은 식 (Espenak & Meeus)
function deltaT(year) {
  let t, u;
  if (year < 1900) { u = (year - 1820) / 100; return -20 + 32 * u * u; }
  if (year < 1920) { t = year - 1900;
    return -2.79 + 1.494119 * t - 0.0598939 * t ** 2 + 0.0061966 * t ** 3 - 0.000197 * t ** 4; }
  if (year < 1941) { t = year - 1920;
    return 21.20 + 0.84493 * t - 0.076100 * t ** 2 + 0.0020936 * t ** 3; }
  if (year < 1961) { t = year - 1950;
    return 29.07 + 0.407 * t - t ** 2 / 233 + t ** 3 / 2547; }
  if (year < 1986) { t = year - 1975;
    return 45.45 + 1.067 * t - t ** 2 / 260 - t ** 3 / 718; }
  if (year < 2005) { t = year - 2000;
    return 63.86 + 0.3345 * t - 0.060374 * t ** 2 + 0.0017275 * t ** 3
      + 0.000651814 * t ** 4 + 0.00002373599 * t ** 5; }
  if (year < 2050) { t = year - 2000;
    return 62.92 + 0.32217 * t + 0.005589 * t ** 2; }
  if (year < 2150) { return -20 + 32 * ((year - 1820) / 100) ** 2 - 0.5628 * (2150 - year); }
  u = (year - 1820) / 100;
  return -20 + 32 * u * u;
}

const rad = Math.PI / 180, deg = 180 / Math.PI;

// 균시차(분) — Meeus 28장. timeutil.equation_of_time 과 같은 식.
function equationOfTime(jdUt) {
  const t = julianCentury(jdUt + deltaT(yearOfJd(jdUt)) / 86400.0);
  const l0 = (280.4664567 + 360007.6982779 * (t / 10) + 0.03032028 * (t / 10) ** 2) % 360;
  const m = (357.52911 + 35999.05029 * t - 0.0001537 * t * t) * rad;
  const e = 0.016708634 - 0.000042037 * t - 0.0000001267 * t * t;
  const eps = ((23 * 3600 + 26 * 60 + 21.448 - 46.8150 * t - 0.00059 * t * t) / 3600) * rad;
  const y = Math.tan(eps / 2) ** 2;
  const l0r = l0 * rad;
  const eotRad = y * Math.sin(2 * l0r)
    - 2 * e * Math.sin(m)
    + 4 * e * y * Math.sin(m) * Math.cos(2 * l0r)
    - 0.5 * y * y * Math.sin(4 * l0r)
    - 1.25 * e * e * Math.sin(2 * m);
  return eotRad * deg * 4;
}

// --- 절기 평탄화 -----------------------------------------------------------
// 덤프의 JIE[y][i] 는 연도별 12절이지만, 소한(i=11)은 그 해 1월이라
// 연도 행 안의 순서가 시간 순서와 다르다. 전부 펴서 정렬해 쓴다.
let JIE_FLAT = null;
function jieFlat() {
  if (JIE_FLAT) return JIE_FLAT;
  const out = [];
  for (let i = 0; i < T.JIE.length; i++) {
    const yr = T.JIE_YEAR0 + i;
    for (let j = 0; j < 12; j++) {
      out.push({ at: T.JIE[i][j], name: T.JIE_NAMES[j], branch: T.JIE_BRANCH[j], year: yr, idx: j });
    }
  }
  out.sort((a, b) => a.at - b.at);
  JIE_FLAT = out;
  return out;
}
function jieIndexAt(utc) {              // utc(밀리초) 직전(이하) 절의 인덱스
  const f = jieFlat();
  let lo = 0, hi = f.length - 1, idx = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (f[mid].at <= utc) { idx = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return idx;
}
function previousJie(utc) { const i = jieIndexAt(utc); return i < 0 ? null : jieFlat()[i]; }
function nextJie(utc) { const i = jieIndexAt(utc); const f = jieFlat(); return i + 1 < f.length ? f[i + 1] : null; }
function lichunAt(year) {               // 그 해 입춘 (JIE_NAMES[0])
  const i = year - T.JIE_YEAR0;
  if (i < 0 || i >= T.JIE.length) return null;
  return T.JIE[i][0];
}

// ===========================================================================
//  기둥
// ===========================================================================

function Pillar(label, stemIndex, branchIndex) {
  const si = ((stemIndex % 10) + 10) % 10, bi = ((branchIndex % 12) + 12) % 12;
  return {
    label, stemIndex: si, branchIndex: bi,
    stem: T.STEMS[si], branch: T.BRANCHES[bi],
    ganzhi: T.STEMS[si] + T.BRANCHES[bi],
    hanja: T.STEMS_HANJA[si] + T.BRANCHES_HANJA[bi],
    stemElement: T.STEM_ELEMENT[si],
    branchElement: T.BRANCH_ELEMENT[bi],
    isYang: T.STEM_YANG[si],
    sexagenaryIndex: ((si * 6 - bi * 5) % 60 + 60) % 60,
  };
}

const DAY_ANCHOR_JDN = 2451551;
function jdnOf(year, month, day) {
  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  return day + Math.floor((153 * m + 2) / 5) + 365 * y
    + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) - 32045;
}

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

// ===========================================================================
//  영역 공통 틀
// ===========================================================================

function Finding(label, text, strength, favourable) {
  return { label, text, strength: strength === undefined ? "중" : strength,
           favourable: favourable === undefined ? null : favourable,
           mark: favourable === true ? "+" : (favourable === false ? "-" : "·") };
}
function scale(value, low, high) {
  if (high <= low) return 50.0;
  return clamp((value - low) / (high - low) * 100, 0.0, 100.0);
}
function blend(parts) {
  const total = psum(parts.map((p) => p[1])) || 1.0;
  return pyround(psum(parts.map((p) => p[0] * p[1])) / total, 1);
}
function gradeOf(score) {
  if (score === null) return "—";
  if (score >= 70) return "매우 좋음";
  if (score >= 60) return "좋음";
  if (score >= 45) return "보통";
  if (score >= 35) return "다소 약함";
  return "약함";
}
function reading(domain, headline, score, findings, advice, timingEvents, extras) {
  return { domain, headline, score, findings, advice,
           timingEvents: timingEvents || [], extras: extras || {},
           grade: gradeOf(score) };
}

// ===========================================================================
//  공부운
// ===========================================================================

const STUDY_DETAIL = {
  "흡수력": ["개념을 받아들이는 속도가 빠릅니다. 새 과목의 진입장벽이 낮은 편입니다.",
            "읽고 들은 것이 오래 남지 않는 편입니다. 입력량보다 정리가 관건입니다."],
  "표현력": ["이해한 것을 밖으로 꺼내는 힘이 좋습니다. 서술형·발표·논술에서 유리합니다.",
            "아는 것을 설명하려면 막히는 편입니다. 시험에서 손해를 보기 쉽습니다."],
  "논리력": ["구조를 세우고 끝까지 따지는 힘이 있습니다. 수리·법리·코드에 맞습니다.",
            "논리적 전개가 느슨해지기 쉽습니다. 근거를 적어 가며 푸는 습관이 필요합니다."],
  "창의력": ["정해진 답 밖을 보는 눈이 있습니다. 연구 주제를 스스로 잡는 데 강합니다.",
            "기존 틀 안에서 안정적으로 움직입니다. 정답이 있는 분야가 편합니다."],
  "정밀성": ["숫자와 디테일에서 실수가 적습니다. 계산·검증 과목에서 점수를 지킵니다.",
            "실수로 잃는 점수가 많을 수 있습니다. 검산 절차를 습관으로 만드세요."],
  "몰입력": ["한 주제에 오래 잠기는 힘이 강합니다. 연구와 장기 프로젝트에 맞습니다.",
            "오래 앉아 있기가 힘든 편입니다. 짧게 끊어 가는 구성이 유리합니다."],
  "지구력": ["매일 같은 분량을 끌고 가는 힘이 있습니다. 장기 수험에서 강합니다.",
            "일정이 흐트러지기 쉽습니다. 외부 장치(스터디·학원)로 리듬을 고정하세요."],
  "경쟁력": ["겨루는 상황에서 오히려 실력이 올라갑니다. 모의고사형 환경이 맞습니다.",
            "경쟁이 압박으로만 작용하기 쉽습니다. 자기 기록을 상대로 두세요."],
  "실행력": ["마감이 걸리면 결과를 냅니다. 압박을 동력으로 씁니다.",
            "시작이 늦어지기 쉽습니다. 마감을 인위적으로 만들어 두세요."],
  "소통력": ["사람을 통해 배우고 가르치며 정리하는 데 능합니다.",
            "혼자 하는 편이 효율적입니다. 그룹 스터디는 오히려 손해일 수 있습니다."],
  "직관력": ["전체 그림을 먼저 잡는 감이 있습니다. 새 분야 적응이 빠릅니다.",
            "감보다 절차가 안전합니다. 단계를 밟아 확인하는 쪽이 맞습니다."],
};

function axis2(left, right, value, note) {
  const label = Math.abs(value) < 15 ? `${left} · ${right} 균형` : (value > 0 ? right : left);
  return { left, right, value, note, label };
}

function styleAxes(axes, gods) {
  const spread = (a, b) => pyround(clamp((b - a) * 2.0, -100.0, 100.0), 1);
  const totalGod = psum(Object.values(gods.scores)) || 1.0;
  const gi = (name) => indexOf(gods.scores[name] / totalGod * 100, T.GOD_BASELINE);
  const gri = (name) => indexOf(gods.groupPercent[name] || 0.0, T.GROUP_BASELINE);
  return [
    axis2("암기·흡수형", "이해·표현형", spread(axes["흡수력"], axes["표현력"]),
          "인성(받아들이는 힘)과 식상(내보내는 힘) 중 어느 쪽이 두터운가"),
    axis2("제도권 시험형", "자기주도 연구형",
          spread(0.5 * gri("관성") + 0.5 * gi("정인"), 0.5 * gri("식상") + 0.5 * gi("편인")),
          "정해진 커리큘럼·시험에 강한가, 스스로 주제를 파는 쪽에 강한가"),
    axis2("꾸준한 누적형", "단기 몰입형", spread(axes["지구력"], axes["몰입력"]),
          "매일 조금씩 쌓는 쪽인가, 한번에 몰아쳐 끝내는 쪽인가"),
    axis2("혼자 파는 쪽", "함께 겨루는 쪽", spread(axes["몰입력"], axes["경쟁력"]),
          "고립된 환경이 효율적인가, 경쟁과 자극이 있어야 오르는가"),
    axis2("구조·논리 우선", "직관·감각 우선", spread(axes["논리력"], axes["직관력"]),
          "차근차근 쌓아 올리는가, 전체 그림을 먼저 잡는가"),
  ];
}

function studyNotes(axes, gods, elements, shinsal) {
  const strengths = [], cautions = [], tips = [];
  const hi = new Set(Object.keys(axes).filter((k) => axes[k] >= 65));
  const lo = new Set(Object.keys(axes).filter((k) => axes[k] <= 35));
  for (const axis of Object.keys(T.AXES)) {
    if (hi.has(axis)) strengths.push(`[${axis} ${fmt(axes[axis], 0)}] ${STUDY_DETAIL[axis][0]}`);
    else if (lo.has(axis)) cautions.push(`[${axis} ${fmt(axes[axis], 0)}] ${STUDY_DETAIL[axis][1]}`);
  }
  const grp = (n) => gods.groupPercent[n] || 0.0;

  if (axes["흡수력"] - axes["표현력"] >= 20)
    tips.push("받아들이는 힘이 내보내는 힘보다 큽니다. 읽은 다음 반드시 백지에 복원하거나 남에게 설명하는 단계를 넣어야 점수로 바뀝니다.");
  if (axes["표현력"] - axes["흡수력"] >= 20)
    tips.push("내보내는 힘이 앞섭니다. 아는 것처럼 느껴지는 착각을 조심하고, 기본서를 처음부터 한 번 통독하는 시간을 따로 확보하세요.");
  if (axes["몰입력"] >= 60 && axes["지구력"] <= 45)
    tips.push("몰아치기형입니다. 짧고 굵은 집중 구간을 여러 번 배치하고, 쉬는 날을 계획에 미리 넣어 번아웃을 관리하세요.");
  if (axes["지구력"] >= 60 && axes["몰입력"] <= 45)
    tips.push("누적형입니다. 하루 분량을 작게 고정해 오래 끌고 가는 방식이 맞고, 벼락치기 전략으로 바꾸면 오히려 손해입니다.");
  if (grp("재성") >= 28 && grp("인성") <= 15)
    tips.push("재성이 인성을 누르는 구조입니다(재극인). 관심사가 넓게 흩어져 공부가 뒤로 밀리기 쉬우니, 학습 시간을 먼저 떼어 놓고 나머지를 배치하는 순서로 바꾸세요.");
  if (grp("인성") >= 35)
    tips.push("인성이 매우 두텁습니다. 자료를 모으고 계획을 다듬는 데 시간을 다 쓰기 쉽습니다. 입력을 줄이고 문제 풀이 비중을 올리세요.");
  if (grp("관성") <= 10)
    cautions.push("[관성 부족] 외부에서 걸어 주는 규율이 약합니다. 스스로 정한 계획은 무너지기 쉬우니 시험 일정·스터디처럼 강제력이 있는 장치를 붙이는 편이 안전합니다.");
  if (elements.missing.length) {
    const lacking = elements.missing.join("·");
    tips.push(`오행 중 ${josa(lacking, "이")} 거의 없습니다. 해당 성향의 과목이나 활동을 의도적으로 섞으면 균형이 잡힙니다.`);
  }
  for (const hit of shinsal) {
    if (hit.isProminent)
      tips.push(`${josa(hit.name, "이")} ${hit.positions.join("·")}에 있어 작용이 뚜렷합니다. ${hit.meaning}.`);
  }
  return [strengths, cautions, tips];
}

function readStudy(f) {
  const style = styleAxes(f.axes, f.gods);
  const [strengths, cautions, tips] = studyNotes(f.axes, f.gods, f.elements, f.shinsalIn("공부"));

  const findings = [];
  for (const a of style) {
    findings.push(Finding(`${a.left} ↔ ${a.right}`, `${a.label} — ${a.note}`,
      Math.abs(a.value) >= 40 ? "강" : (Math.abs(a.value) >= 15 ? "중" : "약"), null));
  }
  for (const text of strengths) {
    const i = text.indexOf("] ");
    findings.push(Finding(text.slice(0, i).replace(/^\[+/, ""), text.slice(i + 2), "강", true));
  }
  for (const text of cautions) {
    const i = text.indexOf("] ");
    findings.push(Finding(text.slice(0, i).replace(/^\[+/, ""), text.slice(i + 2), "강", false));
  }

  const core = ["흡수력", "논리력", "몰입력", "지구력", "정밀성"];
  const score = pyround(psum(core.map((k) => f.axes[k])) / core.length, 1);

  const axisKeys = Object.keys(T.AXES);
  if (!tips.length) {
    const best = axisKeys.reduce((a, b) => f.axes[a] >= f.axes[b] ? a : b);
    const worst = axisKeys.reduce((a, b) => f.axes[a] <= f.axes[b] ? a : b);
    tips.push(`뚜렷하게 치우친 구조가 없습니다. ${josa(best, "이")} 가장 높고 `
      + `${josa(worst, "이")} 가장 낮으니, 공부법을 고를 때 ${josa(best, "을")} 쓰는 방식을 `
      + `먼저 시도하고 ${worst}에 기대는 방식은 뒤로 미루십시오.`);
    tips.push("치우침이 없다는 것은 어느 공부법이든 적당히 통한다는 뜻이기도 합니다. 방법을 고르는 데 시간을 쓰기보다 하나를 정해 분량을 채우는 쪽이 이 유형에는 효율이 높습니다.");
  }
  const top = axisKeys.reduce((a, b) => f.axes[a] >= f.axes[b] ? a : b);
  return reading("공부운", `${style[0].label} · 최고 능력축 ${top} ${fmt(f.axes[top], 0)}`,
    score, findings, tips, ["진학"],
    { styleAxes: style, strengths, cautions });
}

// ===========================================================================
//  두뇌 직업
// ===========================================================================

function careerFits(axes) {
  const fits = T.CAREERS.map((career) => {
    const keys = Object.keys(career.weights);
    const totalW = psum(keys.map((k) => career.weights[k]));
    const score = psum(keys.map((k) => axes[k] * career.weights[k])) / totalW;
    const ranked = keys.slice().sort((a, b) => career.weights[b] - career.weights[a]);
    const matched = ranked.filter((a) => axes[a] >= 62).slice(0, 3).map((a) => [a, axes[a]]);
    const lacking = ranked.filter((a) => axes[a] <= 40 && career.weights[a] >= 2.0)
                          .slice(0, 2).map((a) => [a, axes[a]]);
    const parts = [];
    if (matched.length) parts.push("강점이 맞물림: " + matched.map(([a, v]) => `${a} ${fmt(v, 0)}`).join(", "));
    if (lacking.length) parts.push("보완 필요: " + lacking.map(([a, v]) => `${a} ${fmt(v, 0)}`).join(", "));
    let grade;
    const sc = pyround(score, 1);
    if (sc >= 70) grade = "매우 높음"; else if (sc >= 60) grade = "높음";
    else if (sc >= 50) grade = "보통"; else if (sc >= 40) grade = "낮음"; else grade = "매우 낮음";
    return { career, score: sc, matched, lacking, grade,
             reason: parts.length ? parts.join(" / ") : "두드러진 편차 없음" };
  });
  fits.sort((a, b) => b.score - a.score);
  return fits;
}

function readCareer(f) {
  const fits = careerFits(f.axes);
  const best = fits[0];
  const findings = fits.slice(0, 5).map((fit) => Finding(
    `${fit.career.name} (${fit.career.field}) ${fmt(fit.score, 1)}`,
    fit.career.blurb + " — " + fit.reason,
    fit.score >= 65 ? "강" : (fit.score >= 55 ? "중" : "약"),
    fit.score >= 60 ? true : null));
  return reading("두뇌 직업 적합도", `${best.career.name} ${fmt(best.score, 1)}`,
    best.score, findings, fits.slice(0, 3).map((x) => x.career.advice),
    ["출세"], { fits });
}

// ===========================================================================
//  진학운
// ===========================================================================

const ADMISSION_STARS = [
  ["문창귀인", "글과 시험의 별입니다. 필기·논술형에서 실제로 유리하게 작용합니다."],
  ["학당귀인", "배움의 자리에 앉는 별입니다. 학교·연구기관과 인연이 깊습니다."],
  ["문곡귀인", "문장과 학술의 별입니다. 쓰면서 정리하는 공부가 특히 잘 맞습니다."],
  ["천을귀인", "어려울 때 도와주는 별입니다. 결정적 순간에 사람의 도움을 받습니다."],
];

function readAdmission(f) {
  const findings = [], advice = [];
  const seal = f.group("인성"), officer = f.group("관성"), wealth = f.group("재성");

  const sealScore = scale(seal, 5, 40);
  if (seal >= 32) {
    findings.push(Finding("인성 두터움",
      "받아들이고 쌓는 힘이 강합니다. 장기 수험에 필요한 기본 체력이 갖춰져 있습니다. 다만 자료만 모으다 시험장에 가는 쪽으로도 흐르기 쉽습니다.", "강", true));
    advice.push("입력을 줄이고 문제 풀이 비중을 올리십시오. 이 구조는 '덜 읽고 더 푸는' 쪽으로 바꿀 때 점수가 오릅니다.");
  } else if (seal <= 12) {
    findings.push(Finding("인성 부족",
      "쌓아 두는 힘이 약합니다. 읽은 것이 오래 남지 않아 같은 범위를 여러 번 돌려야 합니다.", "강", false));
    advice.push("회독 수를 늘리는 쪽이 이 구조에는 맞습니다. 한 번 깊이보다 여러 번 얕게가 효율이 높습니다.");
  }

  let officerScore = scale(officer, 5, 35);
  if (officer <= 10) {
    officerScore -= 10;
    findings.push(Finding("관성 부족",
      "밖에서 걸어 주는 규율이 약합니다. 스스로 세운 계획이 무너지기 쉬워 독학으로 긴 시험을 끌고 가기가 가장 어려운 유형입니다.", "강", false));
    advice.push("강제력이 있는 장치를 먼저 붙이십시오. 스터디, 학원 일정, 모의고사 예약처럼 어기면 손해가 나는 구조가 필요합니다.");
  } else if (officer >= 30) {
    findings.push(Finding("관성 강함",
      "제도와 규칙 안에서 움직이는 힘이 강합니다. 정해진 커리큘럼과 시험 일정이 오히려 편한 유형입니다.", "강", true));
  }

  let flowScore = 50.0;
  if (seal >= 20 && officer >= 20) {
    flowScore += 22;
    findings.push(Finding("관인상생",
      "관성이 인성을 살리는 흐름입니다. 전통적으로 시험·자격·학위처럼 제도가 인정하는 관문을 통과하는 데 가장 좋은 구조로 봅니다.", "강", true));
  } else if (wealth >= 28 && seal <= 15) {
    flowScore -= 22;
    findings.push(Finding("재극인",
      "재성이 인성을 깹니다. 현실의 관심사(돈, 사람, 일)가 공부를 밀어내기 쉬운 구조입니다. 머리가 나쁜 것이 아니라 공부가 뒤로 밀리는 것이라는 점이 중요합니다.", "강", false));
    advice.push("학습 시간을 먼저 떼어 놓고 나머지 일정을 그 뒤에 배치하십시오. 순서를 바꾸는 것만으로 이 구조의 손해가 크게 줄어듭니다.");
  }

  let starScore = 50.0;
  for (const [name, text] of ADMISSION_STARS) {
    if (f.hasShinsal(name)) {
      const prom = f.shinsalProminent(name);
      starScore += prom ? 10 : 6;
      findings.push(Finding(name, text, prom ? "강" : "중", true));
    }
  }
  if (f.hasShinsal("역마") && f.shinsalProminent("역마"))
    findings.push(Finding("역마 뚜렷",
      "자리를 옮겨 배우는 구조입니다. 유학, 타지 진학, 편입처럼 환경을 바꾸는 선택이 이 사주에는 손해가 아니라 이득으로 작용합니다.", "강", true));
  if (f.hasShinsal("화개") && f.shinsalProminent("화개"))
    findings.push(Finding("화개 뚜렷",
      "홀로 깊이 파는 힘이 강합니다. 경쟁형 입시보다 연구·전형·논문처럼 혼자 쌓은 것을 평가받는 길이 더 맞습니다.", "강", null));

  const score = blend([[sealScore, 2.0], [officerScore, 1.5], [flowScore, 2.0],
    [starScore, 1.5], [f.axes["지구력"], 1.5], [f.axes["흡수력"], 1.0]]);
  if (!advice.length) advice.push("진학을 가로막는 구조는 두드러지지 않습니다. 아래 시기 항목에서 진학 신호가 강한 해를 참고하십시오.");

  return reading("진학운",
    `인성 ${fmt(seal, 0)}% · 관성 ${fmt(officer, 0)}%` + ((seal >= 20 && officer >= 20) ? " · 관인상생" : ""),
    score, findings, advice, ["진학"]);
}

// ===========================================================================
//  직업운·관운
// ===========================================================================

const OFFICER_STYLE = {
  "정관": ["정도(正道)형", "규칙과 절차를 지켜 올라가는 쪽입니다. 공조직, 대기업, 전문 자격처럼 제도가 보장하는 자리에서 힘을 받습니다."],
  "편관": ["돌파형", "압력이 큰 자리에서 오히려 실력을 냅니다. 위기 관리, 집행, 경쟁이 거친 현장에서 두각을 냅니다. 대신 늘 긴장 위에 서 있게 됩니다."],
};

function readOccupation(f) {
  const findings = [], advice = [];
  const officer = f.group("관성"), seal = f.group("인성"),
        output = f.group("식상"), wealth = f.group("재성");
  const jeonggwan = f.god("정관"), pyeongwan = f.god("편관"),
        siksin = f.god("식신"), sanggwan = f.god("상관");
  const strong = f.elements.isStrong;

  const lead = jeonggwan >= pyeongwan ? "정관" : "편관";
  if (officer >= 8) {
    const [label, text] = OFFICER_STYLE[lead];
    findings.push(Finding(`관성 중심 ${lead} — ${label}`, text, "강", null));
  }

  let capacity = 50.0;
  if (officer >= 30 && !strong) {
    capacity -= 24;
    findings.push(Finding("관살 과다·신약",
      "감당할 수 있는 것보다 많은 압력이 걸립니다. 책임이 늘수록 소모되는 구조라, 직급보다 역할의 폭을 좁히는 쪽이 오래 갑니다.", "강", false));
    advice.push("승진 자체보다 '맡는 범위를 좁히는 승진'을 고르십시오. 이 구조는 권한이 넓어질 때 가장 빨리 소진됩니다.");
  } else if (officer >= 22 && strong) {
    capacity += 24;
    findings.push(Finding("신왕관왕",
      "나도 강하고 관성도 두텁습니다. 큰 조직의 큰 자리를 감당할 수 있는 구조로, 관운에서 가장 좋은 형태로 봅니다.", "강", true));
  } else if (officer <= 8) {
    capacity -= 12;
    findings.push(Finding("관성 부족",
      "조직이 걸어 주는 자리와 규율이 약합니다. 승진 사다리를 타고 올라가는 방식보다 내 실력이 직접 값이 되는 길(전문직, 기술, 자기 사업)이 맞습니다.", "강", false));
    advice.push("조직 안의 직급을 목표로 두면 보람이 잘 안 생기는 구조입니다. 자격·기술·작품처럼 내 이름으로 남는 것을 축으로 삼으십시오.");
  }

  let flow = 50.0;
  if (officer >= 18 && seal >= 18) {
    flow += 24;
    findings.push(Finding(lead === "편관" ? "살인상생" : "관인상생",
      lead === "편관"
        ? "편관의 험한 기운이 인성을 거쳐 순화됩니다. 거친 자리를 겪고 나서 자리를 얻는 구조입니다."
        : "관성이 인성을 거쳐 나에게 옵니다. 제도권에서 순리대로 올라가는 관운의 정도입니다.",
      "강", true));
    advice.push("자격·학위·공인된 경력이 이 구조에서는 실제로 가장 크게 작용합니다. 실무 경험만으로는 통로가 열리지 않습니다.");
  }
  if (wealth >= 20 && officer >= 18) {
    flow += 12;
    findings.push(Finding("재생관",
      "재물이 관성을 살립니다. 성과와 실적이 곧 자리로 이어지는 구조로, 숫자로 증명되는 분야에서 특히 빠르게 올라갑니다.", "중", true));
  }

  let friction = 50.0;
  if (sanggwan >= 12 && jeonggwan >= 10) {
    friction -= 24;
    findings.push(Finding("상관견관",
      "상관이 정관을 칩니다. 조직의 규율과 윗사람의 방식에 납득이 안 되면 그냥 넘기지 못하는 구조입니다. 실력이 있어도 마찰로 손해를 보기 쉬운, 관운에서 가장 어려운 형태로 봅니다.", "강", false));
    advice.push("옳은 말을 하는 것이 손해가 되는 구조입니다. 지적을 문서로 남기고 자리에서는 삼키는 쪽이, 이 사주에서는 실제로 가장 이득이 큽니다.");
    advice.push("규율이 느슨하고 결과로 평가하는 조직을 고르십시오. 위계가 센 곳에 갈수록 같은 실력으로 더 적게 인정받습니다.");
  }
  if (siksin >= 12 && pyeongwan >= 12) {
    friction += 20;
    findings.push(Finding("식신제살",
      "식신이 편관을 눌러 다스립니다. 압력을 실력으로 제어하는 구조로, 전문직·기술직·현장 지휘에서 강합니다.", "강", true));
  }
  if (f.hasShinsal("양인") && pyeongwan >= 10) {
    friction += 10;
    findings.push(Finding("양인 + 편관",
      "칼과 권위가 함께 섭니다. 전통적으로 무관(武官)의 구조로 보며, 군·경·법·의료·감사처럼 집행하고 자르는 일에서 힘을 받습니다.", "강", true));
  }
  if (f.hasShinsal("괴강"))
    findings.push(Finding("괴강",
      "극단으로 가는 별입니다. 크게 서거나 크게 꺾이는 쪽이라, 평범한 자리에서는 오히려 답답함을 느낍니다.", "중", null));
  if (f.hasShinsal("천라지망")) {
    friction -= 8;
    findings.push(Finding("천라지망",
      "그물에 걸리는 구조입니다. 송사·징계·규제처럼 제도에 묶이는 일이 생기기 쉬우니, 절차를 남기는 습관이 이 사주에는 보험이 됩니다.", "중", false));
  }
  if (f.hasShinsal("역마") && officer >= 15)
    findings.push(Finding("역마 + 관성",
      "자리를 옮기며 올라가는 구조입니다. 전근, 해외 발령, 이직이 손해가 아니라 승진의 계기가 되기 쉽습니다.", "중", true));

  const score = blend([[capacity, 2.5], [flow, 2.0], [friction, 2.0],
    [scale(officer, 5, 35), 1.0], [f.axes["실행력"], 1.0], [f.axes["경쟁력"], 0.5]]);
  if (!advice.length) advice.push("조직에서 크게 막히는 구조는 두드러지지 않습니다. 아래 시기 항목에서 출세 신호가 강한 해를 참고하십시오.");

  const bits = [`관성 ${fmt(officer, 0)}%`];
  if (officer >= 8) bits.push(OFFICER_STYLE[lead][0]);
  if (sanggwan >= 12 && jeonggwan >= 10) bits.push("상관견관");
  else if (officer >= 18 && seal >= 18) bits.push(lead === "편관" ? "살인상생" : "관인상생");

  return reading("직업운·관운", bits.join(" · "), score, findings, advice,
    ["출세"], { officerLead: lead, output });
}

// ===========================================================================
//  재물운
// ===========================================================================

function readWealth(f) {
  const findings = [], advice = [];
  const wealth = f.group("재성"), output = f.group("식상"), rival = f.group("비겁");
  const strong = f.elements.isStrong;
  const dayElement = f.elements.dayMasterElement;
  const wealthElement = keOf(dayElement);

  let balance = 50.0;
  if (strong && wealth >= 22) {
    balance += 25;
    findings.push(Finding("신왕재왕",
      "내가 강하고 재성도 두텁습니다. 큰 돈을 감당할 수 있는 구조로, 전통 명리에서 재물운의 가장 좋은 형태로 봅니다. 벌이의 규모를 키우는 쪽이 맞습니다.", "강", true));
  } else if (strong && wealth <= 12) {
    balance -= 8;
    findings.push(Finding("신강재약",
      "내 힘은 강한데 쓸 재성이 적습니다. 능력에 비해 벌이가 따라오지 않는다는 느낌을 받기 쉽습니다. 실력보다 '파는 구조'가 빠진 경우입니다.", "강", false));
    advice.push("식상(만들어 내보내는 일)을 거쳐 재물로 가는 길을 만드십시오. 이 구조는 월급보다 결과물을 파는 쪽에서 재물이 붙습니다.");
  } else if (!strong && wealth >= 28) {
    balance -= 25;
    findings.push(Finding("재다신약",
      "재성은 많은데 내가 약합니다. 돈이 기회가 아니라 짐이 되기 쉬운 구조입니다. 큰 거래, 과도한 레버리지, 감당 못 할 규모의 투자에서 가장 크게 다칩니다.", "강", false));
    advice.push("규모를 줄이는 것이 이 구조의 핵심 대응입니다. 빚을 내어 키우는 방식은 같은 수익률에서도 유독 손해가 큽니다.");
    advice.push("비겁(동료·동업자)과 인성(배움·자격)으로 나를 먼저 키운 다음 재물을 키우는 순서가 맞습니다.");
  } else if (!strong && wealth <= 15) {
    balance -= 5;
    findings.push(Finding("신약재약",
      "나도 재성도 두텁지 않습니다. 큰 변동 없이 흘러가는 구조로, 안정된 급여와 고정 지출 관리가 가장 잘 맞습니다.", "중", null));
  }

  let flow = 50.0;
  if (output >= 20 && wealth >= 18) {
    flow += 24;
    findings.push(Finding("식상생재",
      "만들어 내보내는 힘이 재물로 이어지는 흐름이 있습니다. 재물운에서 가장 건강한 구조로, 내 손에서 나온 것을 파는 방식이 잘 맞습니다.", "강", true));
  } else if (output <= 10 && wealth >= 22) {
    flow -= 12;
    findings.push(Finding("식상 없는 재성",
      "재성은 있으나 그것을 낳아 주는 식상이 비었습니다. 들어오는 돈이 내 생산이 아니라 바깥 사정에 달리기 쉽습니다.", "중", false));
    advice.push("재물의 원천을 하나라도 '내가 만드는 것'으로 바꾸십시오. 그것이 이 구조에서 수입을 안정시키는 가장 직접적인 방법입니다.");
  }

  let leak = 50.0;
  if (rival >= 32 && wealth <= 18) {
    leak -= 24;
    findings.push(Finding("비겁탈재",
      "비겁이 재성을 겁탈하는 구조입니다. 동업, 보증, 돈을 빌려주는 일, 형제·동료와의 금전 거래에서 손실이 나기 쉽습니다.", "강", false));
    advice.push("돈이 오가는 관계는 반드시 문서로 남기십시오. 이 구조에서 구두 약속은 거의 예외 없이 손해로 끝납니다.");
  } else if (rival >= 28) {
    leak -= 10;
    findings.push(Finding("비겁 강함",
      "함께 나누는 힘이 강합니다. 사람은 모이지만 내 몫이 줄어드는 쪽으로 작용하기 쉽습니다.", "중", false));
  }
  if (f.hasShinsal("역마") && wealth >= 18) {
    leak += 8;
    findings.push(Finding("역마 + 재성",
      "움직여서 버는 구조입니다. 한자리에 머무는 일보다 이동·유통·해외가 걸린 일에서 재물이 붙습니다.", "중", true));
  }

  const storeBranch = T.STORAGE_BRANCH[wealthElement];
  const branches = f.saju.pillars.map((p) => p.branch);
  if (storeBranch && branches.includes(storeBranch)) {
    const opened = f.relations.ofKind("충").some((r) => r.members.includes(storeBranch));
    if (opened) {
      leak += 12;
      findings.push(Finding(`재고(${storeBranch}) 열림`,
        `재성(${wealthElement})이 묻히는 고(庫)가 원국에 있고 충으로 열려 있습니다. 묶여 있던 돈이 목돈으로 움직이는 구조입니다.`, "강", true));
    } else {
      findings.push(Finding(`재고(${storeBranch}) 닫힘`,
        `재성(${wealthElement})의 고(庫)가 있으나 닫혀 있습니다. 모으는 힘은 있는데 쓰거나 굴리지 못하고 묶어 두기 쉽습니다. 고를 여는 것은 충(沖)이라, 전통적으로 그 글자가 오는 해에 목돈이 움직인다고 봅니다.`, "중", null));
    }
  }
  if (f.hasShinsal("금여"))
    findings.push(Finding("금여",
      "타고난 복록의 별로 봅니다. 생활이 급격히 무너지지 않는 쪽입니다.", "중", true));

  const score = blend([[balance, 2.5], [flow, 2.0], [leak, 2.0],
    [scale(wealth, 5, 35), 1.0], [f.axes["실행력"], 1.0]]);
  if (!advice.length) advice.push("재물을 크게 새게 하는 구조는 두드러지지 않습니다. 아래 시기 항목에서 재물 신호가 강한 해를 참고하십시오.");

  return reading("재물운",
    `재성 ${fmt(wealth, 0)}% · ${f.elements.strengthLabel}` + ((output >= 20 && wealth >= 18) ? " · 식상생재" : ""),
    score, findings, advice, ["재물"]);
}

// ===========================================================================
//  애정운
// ===========================================================================

const DAY_BRANCH_GOD = {
  "비견": "대등하게 겨루며 함께 가는 관계를 편하게 느낍니다. 친구 같은 연인이 맞습니다.",
  "겁재": "끌리는 힘이 셉니다. 다만 주도권을 두고 부딪치기 쉬우니 경계를 정해 두는 편이 낫습니다.",
  "식신": "편안하고 따뜻한 관계를 좋아합니다. 함께 먹고 쉬는 시간이 애정의 중심이 됩니다.",
  "상관": "재미있고 자극이 있는 상대에게 끌립니다. 다만 말이 앞서 상처를 주기 쉽습니다.",
  "편재": "넓게 만나고 분위기로 끌립니다. 한 사람에게 정착하기까지 시간이 걸립니다.",
  "정재": "성실하고 현실적인 관계를 택합니다. 조건과 계획을 함께 보는 편입니다.",
  "편관": "강하게 끌리고 깊이 빠집니다. 긴장감이 있는 관계를 사랑으로 느끼기 쉽습니다.",
  "정관": "반듯하고 책임 있는 관계를 원합니다. 결혼을 전제로 만나는 쪽이 편합니다.",
  "편인": "정신적으로 통하는 상대를 찾습니다. 혼자만의 영역을 지켜 주는 사람이어야 합니다.",
  "정인": "품어 주고 돌봐 주는 관계를 편하게 느낍니다. 기대는 쪽이든 받아 주는 쪽이든 그렇습니다.",
};

function readLove(f) {
  const findings = [], advice = [];
  const dohwa = f.hasShinsal("도화"), hongyeom = f.hasShinsal("홍염");
  const gosin = f.hasShinsal("고신"), gwasuk = f.hasShinsal("과숙");
  const gwimun = f.hasShinsal("귀문관살"), hwagae = f.shinsalProminent("화개");

  let attract = 50.0;
  if (dohwa) {
    const prom = f.shinsalProminent("도화");
    attract += prom ? 18 : 10;
    findings.push(Finding("도화", "인기와 매력이 또렷합니다. 이성 인연이 비교적 일찍, 자주 옵니다.", prom ? "강" : "중", true));
  }
  if (hongyeom) {
    attract += 10;
    findings.push(Finding("홍염", "겉모습보다 분위기로 끄는 힘이 있습니다. 은근한 끌림이 오래 갑니다.", "중", true));
  }
  if (!dohwa && !hongyeom)
    findings.push(Finding("도화·홍염 없음",
      "먼저 눈에 띄어 끌어당기는 유형은 아닙니다. 오래 알고 지내다 마음이 열리는 쪽에 가깝습니다.", "중", null));

  const express = f.axes["표현력"];
  if (express <= 35) {
    findings.push(Finding("표현력 부족",
      "마음이 있어도 전달이 늦습니다. 상대가 먼저 다가오기를 기다리다 인연을 놓치기 쉽습니다.", "강", false));
    advice.push("마음을 말로 옮기는 연습이 가장 효율이 높습니다. 감정을 설명하려 들기보다 사실 하나만 전하면 충분합니다.");
  }

  let solitude = 0.0;
  for (const [name, hit] of [["고신", gosin], ["과숙", gwasuk]]) {
    if (hit) {
      solitude += 12;
      findings.push(Finding(name,
        "인연이 늦거나 떨어져 지내는 시기가 있기 쉽습니다. 혼자 있는 시간을 편하게 느끼는 성향과 겹칩니다.", "중", false));
    }
  }
  if (hwagae) {
    solitude += 10;
    findings.push(Finding("화개",
      "정신적인 충족을 관계보다 앞에 두는 성향이 있습니다. 연애가 늦어도 결핍으로 느끼지 않는 편입니다.", "중", null));
  }
  if (gwimun) {
    findings.push(Finding("귀문관살",
      "상대의 기분을 지나치게 읽어 냅니다. 직관이 날카로운 대신 확인하고 또 확인하는 쪽으로 흐르기 쉽습니다.", "중", false));
    advice.push("관계가 불안할 때 상대를 관찰해 답을 찾으려 하면 더 멀어집니다. 직접 물어 확인하는 편이 빠릅니다.");
  }

  const dayGod = f.palaces["일주"].branchGod;
  findings.push(Finding(`배우자궁 ${dayGod}`, DAY_BRANCH_GOD[dayGod], "강", null));

  if (f.dayBranchCombined)
    findings.push(Finding("배우자궁 합",
      "인연이 잘 맺히는 구조입니다. 한번 맺으면 오래 가는 편이나, 묶여서 끊지 못하는 쪽으로도 작용합니다.", "강", true));
  if (f.dayBranchClashed)
    findings.push(Finding("배우자궁 충",
      "관계에 변동이 잦습니다. 만나고 헤어짐이 분명한 편이고, 거리를 두었다 다시 가까워지기를 반복하기 쉽습니다.", "강", false));

  const star = f.spouse;
  if (star.isAbsent) {
    findings.push(Finding(`${star.primary} 부족`,
      "이성에 대한 상이 뚜렷하지 않습니다. 끌리는 유형이 그때그때 달라지거나, 관계 자체에 관심이 늦게 붙는 편입니다.", "강", false));
    advice.push("인연을 기다리기보다 사람이 모이는 자리에 꾸준히 나가는 쪽이 실제로 효과가 큽니다. 원국에 드러나지 않은 것은 환경으로 채웁니다.");
  } else if (star.isExcessive) {
    findings.push(Finding(`${star.primary}·${star.secondary} 과다`,
      "이성 인연이 여럿 겹칩니다. 선택지가 많은 만큼 관계가 복잡해지기 쉽고, 한 사람에게 정착하는 데 시간이 걸립니다.", "강", false));
  }

  const score = blend([
    [attract, 2.0], [express, 1.5],
    [scale(100 - solitude * 2, 0, 100), 1.0],
    [50 + (f.dayBranchCombined ? 18 : 0) - (f.dayBranchClashed ? 14 : 0), 1.5],
    [star.isAbsent ? scale(star.score, 5, 30) : 60.0, 1.0],
  ]);
  if (!advice.length) advice.push("관계에서 특별히 발목을 잡는 구조는 보이지 않습니다. 만나는 빈도를 늘리는 것이 가장 단순하고 확실한 방법입니다.");

  return reading("애정운",
    `배우자궁 ${dayGod} · ` + (attract >= 62 ? "끌림이 또렷한 편" : "천천히 스며드는 편"),
    score, findings, advice, ["연애"]);
}

// ===========================================================================
//  결혼운
// ===========================================================================

const MOVING = ["인", "신", "사", "해"];
const STORAGE_B = ["진", "술", "축", "미"];
const CARDINAL_B = ["자", "오", "묘", "유"];
const DAY_BRANCH_TYPE = {};
for (const b of MOVING) DAY_BRANCH_TYPE[b] = ["움직이는 자리",
  "배우자와의 인연이 이동·변화와 함께 옵니다. 이사, 이직, 유학, 출장길에서 만나는 경우가 많습니다."];
for (const b of STORAGE_B) DAY_BRANCH_TYPE[b] = ["지키는 자리",
  "한번 맺으면 지키려는 힘이 강합니다. 대신 쌓아 두고 말하지 않는 쪽으로 흐르기 쉽습니다."];
for (const b of CARDINAL_B) DAY_BRANCH_TYPE[b] = ["버티는 자리",
  "관계에서 자기 자리를 분명히 합니다. 서로 물러서지 않으면 정면으로 부딪칩니다."];

const MARRIAGE_STAGE = {
  "장생": ["배우자 자리가 살아 있습니다. 상대의 도움을 실제로 받는 구조입니다.", true],
  "목욕": ["배우자 자리에 기복이 있습니다. 감정의 진폭이 관계를 흔들기 쉽습니다.", false],
  "관대": ["자기 주장이 또렷합니다. 관계 초반에 주도권 다툼이 있기 쉽습니다.", null],
  "건록": ["배우자 자리가 든든합니다. 서로 독립적이면서 오래 가는 구조입니다.", true],
  "제왕": ["둘 다 세게 섭니다. 눌러서 되는 상대가 아니니 역할을 나누는 편이 낫습니다.", null],
  "쇠": ["배우자 자리가 한풀 꺾여 있습니다. 조용하고 담백한 관계가 맞습니다.", null],
  "병": ["배우자의 건강이나 기운을 챙겨야 하는 구조입니다.", false],
  "사": ["배우자 자리가 비어 있는 편입니다. 정서적 거리감이 생기기 쉽습니다.", false],
  "묘": ["배우자 자리가 묻혀 있습니다. 관계가 안으로만 향하기 쉽습니다.", false],
  "절": ["끊어졌다 이어지는 자리입니다. 인연의 단절과 재회가 반복되기 쉽습니다.", false],
  "태": ["새로 맺히는 자리입니다. 늦게 시작해도 잘 자리잡는 편입니다.", true],
  "양": ["품어 주는 자리입니다. 서로 돌보는 관계가 됩니다.", true],
};

function readMarriage(f) {
  const findings = [], advice = [];
  const dayBranch = f.saju.day.branch;
  const star = f.spouse;
  const palace = f.palaces["일주"];

  let starScore = 50.0;
  if (star.isAbsent) {
    starScore -= 18;
    findings.push(Finding(`${star.primary} 무력`,
      `배우자성(${star.primary}·${star.secondary})이 원국에 거의 드러나지 않습니다. 인연이 늦게 오거나, 결혼이라는 틀 자체를 늦게 받아들이는 편입니다. 없는 것이 나쁜 것은 아니고, 스스로 찾아 나서야 하는 구조입니다.`, "강", false));
    advice.push("원국에 드러나지 않은 인연은 대운·세운이 끌어옵니다. 아래 시기 항목을 참고해 그 구간에 사람을 만나는 자리를 늘리십시오.");
  } else if (star.isExcessive) {
    starScore -= 10;
    findings.push(Finding(`${star.primary} 과다`,
      "배우자성이 지나치게 많습니다. 인연이 여럿 겹쳐 선택이 어렵고, 결혼 후에도 관계가 단순해지지 않기 쉽습니다.", "강", false));
  } else {
    starScore += 12;
    findings.push(Finding(`${star.primary} 적정`,
      `배우자성이 ${star.palace || "원국"}에 적절히 자리잡았습니다. 배우자상이 뚜렷하고 관계를 끌고 갈 힘이 있습니다.`, "강", true));
  }

  const a = f.god(star.primary), b = f.god(star.secondary);
  const mixed = a >= 8.0 && b >= 8.0;
  if (mixed) {
    starScore -= 12;
    findings.push(Finding(star.primary === "정관" ? "관살혼잡" : "재성혼잡",
      "정(正)과 편(偏)이 모두 강합니다. 성향이 다른 인연이 번갈아 들어와 마음이 한 곳에 머물지 못하기 쉽습니다. 전통적으로 재혼 구조의 대표 신호로 보는 항목입니다.", "강", false));
    advice.push("혼잡은 '정리'로 푼다고 봅니다. 동시에 여러 관계를 열어 두는 쪽이 가장 불리하니, 한 번에 하나만 두는 원칙을 세우는 편이 낫습니다.");
  }

  let palaceScore = 50.0;
  const [kind, text] = DAY_BRANCH_TYPE[dayBranch];
  findings.push(Finding(`배우자궁 ${dayBranch} — ${kind}`, text, "중", null));

  if (MARRIAGE_STAGE[palace.stage]) {
    const [note, fav] = MARRIAGE_STAGE[palace.stage];
    palaceScore += fav === true ? 10 : (fav === false ? -10 : 0);
    findings.push(Finding(`배우자궁 십이운성 ${palace.stage}`, note, "중", fav));
  }
  if (f.dayBranchCombined) {
    palaceScore += 14;
    findings.push(Finding("배우자궁 합",
      "배우자 자리가 다른 자리와 합을 이룹니다. 인연이 잘 맺히고 오래 가는 구조입니다. 다만 묶여서 끊지 못하는 쪽으로도 작용합니다.", "강", true));
  }
  if (f.dayBranchClashed) {
    palaceScore -= 16;
    findings.push(Finding("배우자궁 충",
      "배우자 자리가 충을 맞습니다. 관계에 변동이 잦고, 떨어져 지내거나 크게 부딪친 뒤 정리되는 일이 생기기 쉽습니다.", "강", false));
    advice.push("충은 '거리'로 완화된다고 봅니다. 주말부부, 각자의 작업 공간처럼 물리적 거리를 구조적으로 확보하면 오히려 안정되는 유형입니다.");
  }
  if (f.dayBranchPunished) {
    palaceScore -= 10;
    findings.push(Finding("배우자궁 형",
      "배우자 자리에 형(刑)이 듭니다. 서로 간섭하고 따지는 쪽으로 관계가 소모되기 쉽습니다.", "중", false));
  }
  if (f.hasShinsal("배우자궁 공망")) {
    palaceScore -= 14;
    findings.push(Finding("배우자궁 공망",
      "배우자 자리가 비어 있습니다. 함께 있어도 채워지지 않는 느낌이 들거나, 결혼 시기가 늦춰지기 쉽습니다.", "강", false));
    advice.push("공망은 '늦게 채우면 된다'고 봅니다. 서두른 결혼이 가장 불리하니 충분히 겪어 보고 정하는 쪽이 낫습니다.");
  }
  for (const [name, good] of [["금여", true], ["천을귀인", true], ["고신", false], ["과숙", false]]) {
    if (!f.hasShinsal(name)) continue;
    palaceScore += good ? 8 : -8;
    if (name === "금여")
      findings.push(Finding("금여", "배우자 덕이 있는 구조로 봅니다. 결혼 후 생활이 안정되는 쪽입니다.", "중", true));
    else if (name === "천을귀인")
      findings.push(Finding("천을귀인", "어려울 때 도와주는 사람이 붙습니다. 중매·소개로 좋은 인연이 오기 쉽습니다.", "중", true));
    else
      findings.push(Finding(name, "인연이 늦거나 떨어져 지내는 구조가 함께 있습니다.", "중", false));
  }

  let blockScore = 50.0;
  if (f.saju.isMale) {
    const rival = f.group("비겁");
    if (rival >= 35 && star.score <= 20) {
      blockScore -= 20;
      findings.push(Finding("비겁 과다·재성 약",
        "경쟁자는 많고 내 몫은 적은 구조입니다. 인연을 두고 겨루는 일이 생기거나, 관계에 쓸 시간과 돈이 다른 데로 새기 쉽습니다.", "강", false));
      advice.push("이 구조는 '내 것을 분명히 하기'로 풉니다. 관계에 쓰는 시간과 비용을 따로 떼어 두십시오.");
    }
  } else {
    const hurt = f.group("식상");
    if (hurt >= 35 && star.score <= 25) {
      blockScore -= 20;
      findings.push(Finding("식상 과다·관성 약",
        "표현하고 나서는 힘이 배우자성을 누릅니다. 전통적으로 '상관견관'이라 하여 배우자를 답답해하기 쉬운 구조로 봅니다.", "강", false));
      advice.push("말이 관계를 깎는 구조라 봅니다. 지적이 떠오를 때 하루만 미뤄 보는 것이 이 유형에는 가장 효과가 큽니다.");
    }
  }
  if (f.hasShinsal("백호대살")) {
    blockScore -= 8;
    findings.push(Finding("백호대살",
      "배우자나 가족의 건강·사고에 신경이 쓰이는 구조입니다. 불길함이 아니라 '챙겨야 할 자리가 있다'는 표시로 읽습니다.", "중", false));
  }

  let foreign = 0; const foreignReasons = [];
  if (MOVING.includes(dayBranch)) { foreign += 2; foreignReasons.push(`배우자궁이 ${dayBranch} — 사생지(움직이는 자리)`); }
  if (f.hasShinsal("역마")) { foreign += f.shinsalProminent("역마") ? 2 : 1; foreignReasons.push("역마살"); }
  if (star.primary.startsWith("편") || f.god(star.secondary) > f.god(star.primary)) {
    foreign += 1; foreignReasons.push(`배우자성이 편(${star.secondary}) 쪽으로 기움`);
  }
  if (star.palace && star.palace !== "일지" && star.palace !== "일간") {
    foreign += 1; foreignReasons.push(`배우자성의 중심이 ${star.palace} — 일주에서 떨어짐`);
  }
  if (f.dayBranchClashed && MOVING.includes(dayBranch)) {
    foreign += 1; foreignReasons.push("역마축이 충을 맞아 움직임이 커짐");
  }
  if (foreign >= 4)
    findings.push(Finding("원방 인연 (외국인·원거리 결혼)",
      "외국인이나 멀리 떨어진 지역의 사람과 맺어질 소지가 뚜렷합니다. 근거: " + foreignReasons.join(", ")
      + ". 유학, 해외 근무, 이주처럼 생활권이 바뀌는 길에서 인연이 오기 쉽습니다.", "강", null));
  else if (foreign >= 2)
    findings.push(Finding("원방 인연 가능성",
      "외국인·원거리 인연의 소지가 일부 있습니다. 근거: " + foreignReasons.join(", ") + ".", "중", null));
  else
    findings.push(Finding("원방 인연 약함",
      "생활권 안에서 인연이 맺어지는 쪽에 가깝습니다. 외국인과의 결혼을 가로막는다는 뜻이 아니라, 원국이 그쪽으로 끌지는 않는다는 뜻입니다.", "약", null));

  let remarry = 0; const remarryReasons = [];
  if (f.dayBranchClashed) { remarry += 2; remarryReasons.push("배우자궁 충"); }
  if (f.dayBranchPunished) { remarry += 1; remarryReasons.push("배우자궁 형"); }
  if (f.hasShinsal("배우자궁 공망")) { remarry += 2; remarryReasons.push("배우자궁 공망"); }
  if (mixed) { remarry += 2; remarryReasons.push(star.primary === "정관" ? "관살혼잡" : "재성혼잡"); }
  if (star.isExcessive) { remarry += 1; remarryReasons.push("배우자성 과다"); }
  if (["절", "사", "묘"].includes(palace.stage)) { remarry += 1; remarryReasons.push(`배우자궁 ${palace.stage}`); }

  if (remarry >= 4) {
    findings.push(Finding("재혼 구조 뚜렷",
      "한 번으로 끝나지 않는 구조가 여러 겹 있습니다. 근거: " + remarryReasons.join(", ")
      + ". 다만 이것은 '반드시 그렇게 된다'가 아니라 '그런 압력이 있다'는 뜻입니다. 같은 구조를 가진 사람이 한 번의 결혼을 지켜 내는 경우도 흔합니다.", "강", null));
    advice.push("재혼 구조는 결혼을 늦추고 길게 겪어 보는 것으로 상당 부분 상쇄된다고 봅니다. 아래 시기 항목에서 결혼 신호가 강한 해를 고르되, 그 전에 충분히 함께 지내 보십시오.");
  } else if (remarry >= 2) {
    findings.push(Finding("재혼 소지 일부",
      "관계가 한 번 크게 정리될 소지가 있습니다. 근거: " + remarryReasons.join(", ") + ".", "중", null));
  }

  const score = blend([[starScore, 2.0], [palaceScore, 2.0], [blockScore, 1.5],
    [scale(100 - remarry * 12, 0, 100), 1.0]]);
  if (!advice.length) advice.push("결혼을 가로막는 구조는 두드러지지 않습니다. 시기 항목에서 신호가 강한 해를 참고하십시오.");

  const bits = [`배우자성 ${star.primary}`, `배우자궁 ${dayBranch}`];
  if (foreign >= 4) bits.push("원방 인연");
  if (remarry >= 4) bits.push("재혼 구조");

  return reading("결혼운", bits.join(" · "), score, findings, advice,
    ["결혼", "이혼", "재혼"], { foreignScore: foreign, remarryScore: remarry, mixedStar: mixed });
}

// ===========================================================================
//  자식운
// ===========================================================================

const CHILD_STAGE = {
  "장생": ["자식 자리가 살아 있습니다. 자식 덕을 보고 말년이 밝은 구조입니다.", true],
  "목욕": ["자식과의 관계에 기복이 있습니다. 감정으로 부딪치기 쉽습니다.", false],
  "관대": ["자식이 일찍 제 주장을 세웁니다. 간섭하면 멀어지는 유형입니다.", null],
  "건록": ["자식이 제 앞가림을 하는 구조입니다. 말년이 든든합니다.", true],
  "제왕": ["자식의 기세가 셉니다. 부모가 눌러서 되지 않습니다.", null],
  "쇠": ["자식 자리가 한풀 꺾여 있습니다. 기대보다 돌보는 쪽이 됩니다.", null],
  "병": ["자식의 건강이나 진로에 손이 많이 가는 구조입니다.", false],
  "사": ["자식 자리가 비어 있는 편입니다. 정서적 거리가 생기기 쉽습니다.", false],
  "묘": ["자식 자리가 묻혀 있습니다. 늦자식이거나 멀리 두고 지내기 쉽습니다.", false],
  "절": ["끊어졌다 이어지는 자리입니다. 왕래가 뜸해졌다 다시 가까워지기 쉽습니다.", false],
  "태": ["새로 맺히는 자리입니다. 늦게 본 자식과 더 깊이 통하는 편입니다.", true],
  "양": ["기르고 품는 자리입니다. 끝까지 돌보는 쪽이 됩니다.", true],
};
const CHILD_STAR_NOTE = {
  "식신": "자식을 넉넉하게 품고 기릅니다. 먹이고 돌보는 일에서 보람을 느낍니다.",
  "상관": "자식에게 많이 쏟고 많이 기대합니다. 재능을 끌어내는 데는 강하나 요구가 앞서기 쉽습니다.",
  "정관": "자식을 반듯하게 세우려 합니다. 규칙과 도리를 먼저 가르치는 쪽입니다.",
  "편관": "자식에게 엄하고 강하게 대합니다. 든든한 울타리가 되지만 숨 쉴 틈을 함께 주어야 합니다.",
};

function readChildren(f) {
  const findings = [], advice = [];
  const star = f.child;
  const palace = f.palaces["시주"] || null;

  let starScore = 50.0;
  const note = CHILD_STAR_NOTE[star.primary];
  if (note) findings.push(Finding(`자식성 ${star.primary}`, note, "강", null));

  if (star.isAbsent) {
    starScore -= 16;
    findings.push(Finding(`${star.primary} 무력`,
      `자식성(${star.primary}·${star.secondary})이 원국에 거의 드러나지 않습니다. 자식과의 인연이 늦게 오거나, 자식보다 다른 일에 마음이 먼저 가는 시기가 깁니다.`, "강", false));
    advice.push("자식성이 약한 사주는 '늦게, 하나에 깊게'가 맞습니다. 서두르는 쪽이 오히려 불리합니다.");
  } else if (star.isExcessive) {
    starScore -= 8;
    findings.push(Finding(`${star.primary} 과다`,
      "자식 자리에 기운이 지나칩니다. 자식에게 쏟는 에너지가 너무 커서 내 몫이 비는 쪽으로 흐르기 쉽습니다.", "중", false));
    advice.push("자식에게 쏟는 몫과 내 몫을 처음부터 나눠 두십시오. 이 구조는 다 주고 허전해지는 쪽으로 가기 쉽습니다.");
  } else {
    starScore += 12;
    findings.push(Finding(`${star.primary} 적정`,
      "자식 자리의 기운이 적절합니다. 자식과 거리를 잘 잡는 편입니다.", "강", true));
  }

  let blockScore = 50.0;
  if (!f.saju.isMale) {
    const seal = f.group("인성"), output = f.group("식상");
    if (seal >= 30 && output <= 15) {
      blockScore -= 22;
      findings.push(Finding("도식 (효신탈식)",
        "인성이 식상을 누르는 구조입니다. 전통적으로 자식 자리가 막히는 대표 형태로 보며, 실제로는 '내가 낳아 기르는 것'(자식·작품·사업)이 생각 단계에서 멈추기 쉬운 성향으로 나타납니다.", "강", false));
      advice.push("도식은 '내보내기'로 풉니다. 생각을 더 쌓지 말고 작게라도 밖으로 내는 습관이 이 구조에는 가장 직접적인 해법입니다.");
    }
  } else {
    const output = f.group("식상");
    if (output >= 32 && star.score <= 20) {
      blockScore -= 20;
      findings.push(Finding("상관견관",
        "식상이 관성을 칩니다. 자식 자리가 흔들리거나, 자식과 권위를 두고 부딪치기 쉬운 구조입니다.", "강", false));
      advice.push("자식에게 지시로 접근하면 가장 크게 부딪치는 유형입니다. 설명하고 선택하게 하는 쪽이 훨씬 잘 통합니다.");
    }
  }

  let palaceScore = 50.0;
  if (palace === null) {
    findings.push(Finding("자식궁 없음",
      "출생 시각을 모르면 시주가 서지 않습니다. 시주가 곧 자식궁이므로 자식 자리에 대한 해석은 여기서 할 수 없습니다. 아래 점수는 자식성(십성)만으로 낸 것이라 참고치로만 보십시오.", "강", null));
    advice.push("출생 시각을 확인할 수 있다면 이 영역이 가장 크게 달라집니다. 자식운은 네 기둥 중 시주에 거의 전부가 걸려 있습니다.");
  } else if (CHILD_STAGE[palace.stage]) {
    const [text, fav] = CHILD_STAGE[palace.stage];
    palaceScore += fav === true ? 10 : (fav === false ? -10 : 0);
    findings.push(Finding(`자식궁 십이운성 ${palace.stage}`, text, "중", fav));
  }

  if (palace !== null && f.hasShinsal("자식궁 공망")) {
    palaceScore -= 14;
    findings.push(Finding("자식궁 공망",
      "자식 자리가 비어 있습니다. 자식과 떨어져 지내거나, 자식에게 기대기보다 스스로 말년을 꾸리는 쪽이 됩니다.", "강", false));
    advice.push("공망은 '내가 채운다'로 봅니다. 말년의 일과 관계를 자식과 별개로 미리 만들어 두는 것이 이 구조의 핵심 대비입니다.");
  }
  if (f.hasShinsal("백호대살")) {
    palaceScore -= 8;
    findings.push(Finding("백호대살",
      "자식이나 가족의 건강에 신경이 쓰이는 구조입니다. 정기 검진처럼 미리 챙기는 쪽으로 풉니다.", "중", false));
  }
  if (palace !== null && f.relations.ofKind("충").some((r) => r.positions.includes("시지"))) {
    palaceScore -= 10;
    findings.push(Finding("자식궁 충",
      "자식 자리가 충을 맞습니다. 자식의 진로나 거주가 자주 바뀌거나, 말년에 자리를 옮기는 일이 생기기 쉽습니다.", "중", false));
  }
  if (palace !== null && (star.palace === "시지" || star.palace === "시간") && !star.isAbsent) {
    palaceScore += 12;
    findings.push(Finding("자식성이 자식궁에 자리함",
      "자식성이 시주에 앉았습니다. 자식 자리가 제 모양을 갖춘 구조로, 자식과의 관계가 인생 후반의 중심이 되기 쉽습니다.", "강", true));
  }

  const score = blend([[starScore, 2.0], [blockScore, 1.5], [palaceScore, 2.0],
    [scale(f.axes["지구력"], 20, 80), 0.5]]);
  if (!advice.length) advice.push("자식 자리를 막는 구조는 두드러지지 않습니다. 아래 시기 항목에서 자식 신호가 강한 구간을 참고하십시오.");

  const palaceLabel = (palace === null || !f.saju.hasHour)
    ? "시주 미상 (해석 제한)" : (palace.stage || f.saju.hour.branch);
  return reading("자식운", `자식성 ${star.primary} · 자식궁 ${palaceLabel}`,
    score, findings, advice, ["자식"]);
}

// ===========================================================================
//  전체 조립
// ===========================================================================

const DOMAIN_ORDER = [
  // 파이썬 all_domains() 가 order 로 정렬해 내놓는 차례 그대로. 총평은 이 차례로
  // 훑으므로 배열 순서 자체가 결과에 들어간다.
  ["공부", readStudy, 10], ["두뇌직업", readCareer, 11], ["진학", readAdmission, 12],
  ["직업", readOccupation, 20], ["재물", readWealth, 21],
  ["애정", readLove, 40], ["결혼", readMarriage, 41], ["자식", readChildren, 42],
];

function fullReading(opts) {
  const saju = buildSaju(opts);
  const f = buildFeatures(saju);
  const domains = {};
  for (const [key, fn] of DOMAIN_ORDER) domains[key] = fn(f);
  const yongsin = determineYongsin(f);
  const geomancy = readGeomancy(f);

  const fromYear = opts.fromYear || new Date().getFullYear();
  const years = opts.years || 30;
  const timing = {};
  for (const ev of Object.keys(T.SIGNALS))
    timing[ev] = eventTiming(f, ev, fromYear, fromYear + years - 1);

  return { saju, features: f, domains, yongsin, geomancy, timing,
           luck: luckPeriods(f), annual: annualPeriods(f, fromYear, years) };
}

// ===========================================================================
//  음력 · 해석층 · 토정비결 · 궁합 — saju/lunar.py, narrative.py,
//  tojeong.py, compat.py 의 JS 포트.
// ===========================================================================

const DAY_MS = 86400000, KST_MS = 9 * 3600 * 1000;

// 한국 날짜 하나를 'UTC 자정'으로 나타낸다. 이렇게 두면 날짜 빼기가 그냥
// 밀리초 빼기가 되고, 파이썬의 date 와 하루 단위로 정확히 맞는다.
function kstDay(ms) { return Math.floor((ms + KST_MS) / DAY_MS) * DAY_MS; }
function dayIso(day) { return new Date(day).toISOString().slice(0, 10); }
function dayOfYmd(y, m, d) { return Date.UTC(y, m - 1, d); }
function ymdOfDay(day) {
  const t = new Date(day);
  return [t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()];
}
// 한국 날짜 자정(00:00 KST)의 율리우스일
function kstMidnightJd(day) { return julianDayFromMs(day - KST_MS); }

// 율리우스일 → 밀리초. 파이썬 from_julian_day 와 같이 **초 단위로 반올림**한다.
// 거기서 초로 끊으므로 여기서도 끊어야 삭의 한국 날짜가 어긋나지 않는다.
function msFromJulianDay(jd) {
  jd += 0.5;
  const z = Math.floor(jd), frac = jd - z;
  let a = z;
  if (z >= 2299161) {
    const alpha = Math.floor((z - 1867216.25) / 36524.25);
    a = z + 1 + alpha - Math.floor(alpha / 4);
  }
  const b = a + 1524;
  const c = Math.floor((b - 122.1) / 365.25);
  const d = Math.floor(365.25 * c);
  const e = Math.floor((b - d) / 30.6001);
  const dayF = b - d - Math.floor(30.6001 * e) + frac;
  const month = e < 14 ? e - 1 : e - 13;
  const year = month > 2 ? c - 4716 : c - 4715;
  const seconds = pyround((dayF - Math.floor(dayF)) * 86400, 0);
  return Date.UTC(year, month - 1, Math.floor(dayF)) + seconds * 1000;
}

// --- 삭(朔) — Meeus 49장 급수 ----------------------------------------------
// 파이썬도 ephem 이 아니라 이 급수를 쓴다. 두 엔진이 같은 수를 내게 하려는
// 것이고, 그 선택이 정확도를 깎지 않았는지는 파이썬 쪽 테스트가 1900~2100년의
// 삭 2,490개를 ephem 과 대조해 지킨다.
const sinDeg = (x) => Math.sin(x * rad);
const NEW_MOON_CACHE = new Map();

function nthNewMoon(k) {
  if (NEW_MOON_CACHE.has(k)) return NEW_MOON_CACHE.get(k);
  const t = k / 1236.85, t2 = t * t, t3 = t * t * t, t4 = t2 * t2;
  let jde = 2451550.09766 + T.LUNAR.synodic * k
    + 0.00015437 * t2 - 0.000000150 * t3 + 0.00000000073 * t4;
  const e = 1 - 0.002516 * t - 0.0000074 * t2;
  const m = 2.5534 + 29.10535670 * k - 0.0000014 * t2 - 0.00000011 * t3;
  const mp = 201.5643 + 385.81693528 * k + 0.0107582 * t2
    + 0.00001238 * t3 - 0.000000058 * t4;
  const f = 160.7108 + 390.67050284 * k - 0.0016118 * t2
    - 0.00000227 * t3 + 0.000000011 * t4;
  const omega = 124.7746 - 1.56375588 * k + 0.0020672 * t2 + 0.00000215 * t3;

  // 파이썬이 sum() 으로 더하는 자리 — 보정합을 써야 끝자리가 맞는다.
  let corr = psum(T.LUNAR.terms.map(
    ([coef, a, b, c, epow]) => coef * Math.pow(e, epow) * sinDeg(a * mp + b * m + c * f)));
  corr += -0.00017 * sinDeg(omega);
  corr += psum(T.LUNAR.planetary.map(([cst, kc, amp]) => amp * sinDeg(cst + kc * k)));

  jde += corr;
  const ms = msFromJulianDay(jde - deltaT(2000.0 + k / 12.3685) / 86400.0);
  NEW_MOON_CACHE.set(k, ms);
  return ms;
}

function kNear(ms) {
  return pyround(((julianDayFromMs(ms) - 2451545.0) / 365.25) * 12.3685, 0);
}
function newMoonNear(ms) {
  let k = kNear(ms);
  while (nthNewMoon(k) > ms) k -= 1;
  while (nthNewMoon(k + 1) <= ms) k += 1;
  return nthNewMoon(k);
}
const monthStart = (k) => kstDay(nthNewMoon(k));

// --- 치윤(置閏) -------------------------------------------------------------
// 중기(中氣)는 태양 황경이 30의 배수가 되는 순간이다. 파이썬은 황경을 직접
// 재서 두 자정 사이에 30의 경계를 넘는지 보고, 여기서는 덤프해 둔 중기 시각이
// 그 날 범위에 드는지 본다. 한 달이 29도쯤밖에 못 가므로 두 판정은 같다.
function hasJungqi(k) {
  const a = monthStart(k), b = monthStart(k + 1);
  for (let y = T.JIE_YEAR0; y < T.JIE_YEAR0 + T.JUNG.length; y++) {
    const row = T.JUNG[y - T.JIE_YEAR0];
    for (let i = 0; i < 12; i++) {
      const at = toMs(row[i]);
      if (at >= a - KST_MS && at < b - KST_MS) return true;
    }
  }
  return false;
}
// 위의 전수 훑기는 느리다. 중기를 날짜 순으로 한 번만 펴 두고 이분 탐색한다.
let JUNG_FLAT = null;
function jungFlat() {
  if (JUNG_FLAT) return JUNG_FLAT;
  const out = [];
  for (let i = 0; i < T.JUNG.length; i++)
    for (let j = 0; j < 12; j++)
      out.push({ at: toMs(T.JUNG[i][j]), name: T.JUNG_NAMES[j],
                 year: T.JIE_YEAR0 + i, idx: j });
  out.sort((x, y) => x.at - y.at);
  JUNG_FLAT = out;
  return out;
}
function jungBetween(fromMsExcl, toMsExcl) {
  const flat = jungFlat();
  let lo = 0, hi = flat.length;
  while (lo < hi) {                       // fromMsExcl 이상인 첫 중기
    const mid = (lo + hi) >> 1;
    if (flat[mid].at < fromMsExcl) lo = mid + 1; else hi = mid;
  }
  return lo < flat.length && flat[lo].at < toMsExcl ? flat[lo] : null;
}
function hasJungqiFast(k) {
  return jungBetween(monthStart(k) - KST_MS, monthStart(k + 1) - KST_MS) !== null;
}

function winterSolsticeK(year) {
  const row = T.JUNG[year - T.JIE_YEAR0];
  if (!row) throw new Error(`${year}년은 표 밖입니다 (${T.JIE_YEAR0}~${T.JIE_YEAR0 + T.JUNG.length - 1})`);
  const wsDay = kstDay(toMs(row[10]));          // 10 = 동지
  let k = kNear(toMs(row[10]));
  while (monthStart(k) > wsDay) k -= 1;
  while (monthStart(k + 1) <= wsDay) k += 1;
  return k;
}

// 세차(歲次) 하나 — year 년 동지가 든 11월부터 다음 11월 직전까지.
const SUI_CACHE = new Map();
function sui(year) {
  if (SUI_CACHE.has(year)) return SUI_CACHE.get(year);
  const k11 = winterSolsticeK(year);
  const span = winterSolsticeK(year + 1) - k11;        // 12 또는 13
  let leapIndex = null;
  if (span === 13) {
    leapIndex = 12;                                    // 못 찾으면 마지막 달
    for (let i = 1; i <= 12; i++) if (!hasJungqiFast(k11 + i)) { leapIndex = i; break; }
  }
  const out = [];
  let number = 11, lunarYear = year;
  for (let i = 0; i < span; i++) {
    const leap = i === leapIndex;
    if (i && !leap) {
      number += 1;
      if (number === 13) { number = 1; lunarYear += 1; }
    }
    const start = monthStart(k11 + i);
    out.push({ start, days: Math.round((monthStart(k11 + i + 1) - start) / DAY_MS),
               year: lunarYear, month: number, isLeap: leap });
  }
  SUI_CACHE.set(year, out);
  return out;
}

// 그 음력 해의 정월부터 섣달까지. 정월~시월은 앞 세차, 동짓달·섣달은 그 해 세차.
function lunarMonths(lunarYear) {
  return sui(lunarYear - 1).concat(sui(lunarYear)).filter((m) => m.year === lunarYear);
}

function toLunar(day) {
  const [y] = ymdOfDay(day);
  for (const ly of [y, y - 1, y + 1]) {
    for (const m of lunarMonths(ly)) {
      if (m.start <= day && day < m.start + m.days * DAY_MS) {
        return { year: m.year, month: m.month,
                 day: Math.round((day - m.start) / DAY_MS) + 1,
                 isLeap: m.isLeap, isLongMonth: m.days === 30 };
      }
    }
  }
  throw new Error(`음력으로 옮기지 못했습니다: ${dayIso(day)}`);
}

function fromLunar(year, month, day, isLeap) {
  const months = lunarMonths(year);
  const same = months.filter((m) => m.month === month);
  if (!same.length) throw new Error(`음력 ${year}년에는 그런 달이 없습니다: ${month}월`);
  const picked = isLeap ? same.find((m) => m.isLeap) : same.find((m) => !m.isLeap);
  if (!picked) throw new Error(`음력 ${year}년 ${month}월에는 윤달이 없습니다`);
  if (day < 1 || day > picked.days)
    throw new Error(`음력 ${year}년 ${month}월은 ${picked.days}일까지입니다`);
  return picked.start + (day - 1) * DAY_MS;
}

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
