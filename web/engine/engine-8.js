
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
