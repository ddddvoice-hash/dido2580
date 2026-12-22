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
