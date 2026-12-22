"""음력(陰曆) — 태음태양력 변환.

토정비결은 양력이 아니라 음력 생월·생일로 괘를 뽑는다. 그래서 변환이 필요한데,
한국 음력은 단순한 표가 아니라 천문 계산으로 정의된다.

규칙 세 줄
----------
1. **달의 시작은 삭(朔)이 드는 날.** 해와 달의 황경이 같아지는 순간이 드는
   그 날(한국표준시 기준)이 초하루다. 삭이 자정 직전이면 그 날이, 자정 직후면
   다음 날이 초하루가 된다.
2. **동지가 든 달이 11월.** 열한째 달이 먼저 고정되고 나머지가 거기서 센다.
3. **중기(中氣)가 없는 달이 윤달.** 동지에서 다음 동지까지 열세 달이 들면
   그 중 중기를 품지 못한 첫 달을 윤달로 삼아 앞 달의 번호를 물려준다.

달의 한 바퀴는 29.53일이고 중기와 중기 사이는 30.44일이라, 음력 달은 중기를
하나 품거나 아예 품지 못한다. 둘을 품는 일은 없다. 윤달 판정이 이것으로 끝난다.

왜 ephem 을 쓰지 않는가
-----------------------
절기는 `solar_terms` 가 ephem 으로 구하지만 삭은 Meeus 의 급수를 쓴다.
같은 계산을 자바스크립트로도 옮겨 두 엔진을 맞대어 검증하는데, ephem 은
파이썬에만 있어 한쪽만 더 정확하면 결과가 갈릴 수 있기 때문이다. 급수의
오차는 몇 초 수준이고 ephem 과 비교한 결과는 `tests/test_lunar.py` 에 있다.

계산은 역학시(TT)로 하고 ΔT를 빼서 세계시(UT)로 돌려준다.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from functools import lru_cache

from .solar_terms import delta_t, from_julian_day, julian_day, solar_longitude_at

__all__ = [
    "KST",
    "LunarDate",
    "new_moon_near",
    "nth_new_moon",
    "to_lunar",
    "from_lunar",
    "lunar_months",
]

UTC = timezone.utc
KST = timezone(timedelta(hours=9))
"""한국표준시. 음력의 날짜 경계는 이 시각의 자정이다.

1908년 이전 조선은 북경 시각으로 계산한 시헌력을 썼으므로, 그 시절 날짜는
당시 역서와 하루 어긋날 수 있다. `to_lunar` 가 경계에 가까우면 알려 준다.
"""

_SYNODIC = 29.530588861


# --------------------------------------------------------------------------
# 삭(朔) — Meeus, *Astronomical Algorithms* 49장
# --------------------------------------------------------------------------

# (계수, M' 배수, M 배수, F 배수, E 차수)
_NEW_MOON_TERMS: list[tuple[float, int, int, int, int]] = [
    (-0.40720, 1, 0, 0, 0), (+0.17241, 0, 1, 0, 1), (+0.01608, 2, 0, 0, 0),
    (+0.01039, 0, 0, 2, 0), (+0.00739, 1, -1, 0, 1), (-0.00514, 1, 1, 0, 1),
    (+0.00208, 0, 2, 0, 2), (-0.00111, 1, 0, -2, 0), (-0.00057, 1, 0, 2, 0),
    (+0.00056, 2, 1, 0, 1), (-0.00042, 3, 0, 0, 0), (+0.00042, 0, 1, 2, 1),
    (+0.00038, 0, 1, -2, 1), (-0.00024, 2, -1, 0, 1), (-0.00007, 1, 2, 0, 0),
    (+0.00004, 2, 0, -2, 0), (+0.00004, 0, 3, 0, 0), (+0.00003, 1, 1, -2, 0),
    (+0.00003, 2, 0, 2, 0), (-0.00003, 1, 1, 2, 0), (+0.00003, 1, -1, 2, 0),
    (-0.00002, 1, -1, -2, 0), (-0.00002, 3, 1, 0, 0), (+0.00002, 4, 0, 0, 0),
]

# 행성 섭동 보정 A1~A14 (상수, k 계수, 진폭)
_PLANETARY: list[tuple[float, float, float]] = [
    (299.77, 0.107408, 0.000325), (251.88, 0.016321, 0.000165),
    (251.83, 26.651886, 0.000164), (349.42, 36.412478, 0.000126),
    (84.66, 18.206239, 0.000110), (141.74, 53.303771, 0.000062),
    (207.14, 2.453732, 0.000060), (154.84, 7.306860, 0.000056),
    (34.52, 27.261239, 0.000047), (207.19, 0.121824, 0.000042),
    (291.34, 1.844379, 0.000040), (161.72, 24.198154, 0.000037),
    (239.56, 25.513099, 0.000035), (331.55, 3.592518, 0.000023),
]


def _sin(deg: float) -> float:
    return math.sin(math.radians(deg))


@lru_cache(maxsize=8192)
def nth_new_moon(k: int) -> datetime:
    """2000년 1월 6일 삭을 k=0 으로 세었을 때 k 번째 삭의 세계시.

    k 가 음수면 그 이전의 삭이다. 달의 주기는 29.53일이므로 k 는 곧
    "2000년 초부터 몇 번째 초하루인가"와 같다.
    """
    t = k / 1236.85
    t2, t3, t4 = t * t, t ** 3, t ** 4

    jde = (2451550.09766 + _SYNODIC * k
           + 0.00015437 * t2 - 0.000000150 * t3 + 0.00000000073 * t4)
    e = 1 - 0.002516 * t - 0.0000074 * t2
    m = 2.5534 + 29.10535670 * k - 0.0000014 * t2 - 0.00000011 * t3
    mp = (201.5643 + 385.81693528 * k + 0.0107582 * t2
          + 0.00001238 * t3 - 0.000000058 * t4)
    f = (160.7108 + 390.67050284 * k - 0.0016118 * t2
         - 0.00000227 * t3 + 0.000000011 * t4)
    omega = 124.7746 - 1.56375588 * k + 0.0020672 * t2 + 0.00000215 * t3

    corr = sum(
        coef * (e ** epow) * _sin(a * mp + b * m + c * f)
        for coef, a, b, c, epow in _NEW_MOON_TERMS
    )
    corr += -0.00017 * _sin(omega)
    corr += sum(amp * _sin(const + kc * k) for const, kc, amp in _PLANETARY)

    jde += corr
    return from_julian_day(jde - delta_t(2000.0 + k / 12.3685) / 86400.0)


def _k_near(moment: datetime) -> int:
    """그 시각에 가장 가까운 삭의 k."""
    years = (julian_day(moment) - 2451545.0) / 365.25
    return round(years * 12.3685)


def new_moon_near(moment: datetime) -> datetime:
    """그 시각 **이전**의 가장 가까운 삭."""
    k = _k_near(moment)
    while nth_new_moon(k) > moment:
        k -= 1
    while nth_new_moon(k + 1) <= moment:
        k += 1
    return nth_new_moon(k)


def _kst_date(moment: datetime) -> date:
    """세계시 한 순간이 한국 어느 날에 드는가."""
    return moment.astimezone(KST).date()


def _month_start(k: int) -> date:
    """k 번째 삭이 드는 한국 날짜 — 그 음력 달의 초하루."""
    return _kst_date(nth_new_moon(k))


def _kst_midnight_jd(d: date) -> float:
    """한국 날짜의 자정(00:00 KST)을 율리우스일로."""
    return julian_day(datetime(d.year, d.month, d.day, tzinfo=KST).astimezone(UTC))


def _has_jungqi(k: int) -> bool:
    """k 번째 달이 중기(中氣)를 품는가.

    중기는 태양 황경이 30의 배수가 되는 순간이다. 품는지 아닌지는 **날**로
    따진다 — 삭 순간이 아니라 초하루 자정부터 다음 초하루 자정까지다.

    순간으로 따지면 틀린다. 2020년 6월 21일은 하지(05:44)와 삭(15:41)이 같은
    날에 들었다. 순간으로 보면 하지가 앞 달에 들어 그 달이 중기를 품은 것이
    되지만, 날로 보면 6월 21일은 이미 다음 달 초하루라 앞 달은 중기가 없다.
    실제로 2020년의 윤달은 윤4월이고, 순간으로 세면 윤5월이 나온다.
    """
    jd0 = _kst_midnight_jd(_month_start(k))
    jd1 = _kst_midnight_jd(_month_start(k + 1))
    lon0 = solar_longitude_at(jd0)
    arc = (solar_longitude_at(jd1) - lon0) % 360.0
    return math.floor(lon0 / 30.0) != math.floor((lon0 + arc) / 30.0)


def _winter_solstice_k(year: int) -> int:
    """`year` 년 동지가 든 달의 k. 이 달이 음력 11월이다.

    여기서도 기준은 날이다. 동지가 든 한국 날짜가 어느 달의 범위에 드는가로
    본다.
    """
    # 동지는 12월 21~22일. 황경 270도에 맞춰 하루 단위로 당긴다.
    jd = julian_day(datetime(year, 12, 22, 3, tzinfo=UTC))
    for _ in range(6):
        diff = ((270.0 - solar_longitude_at(jd) + 180.0) % 360.0) - 180.0
        jd += diff / 0.9856                      # 하루에 약 0.9856도
    ws_date = _kst_date(from_julian_day(jd))
    k = _k_near(from_julian_day(jd))
    while _month_start(k) > ws_date:
        k -= 1
    while _month_start(k + 1) <= ws_date:
        k += 1
    return k


@dataclass(frozen=True)
class LunarDate:
    """음력 한 날."""

    year: int
    month: int
    day: int
    is_leap: bool = False
    is_long_month: bool = True     # 큰달(30일) / 작은달(29일)

    def __str__(self) -> str:  # pragma: no cover - 표시용
        leap = "윤" if self.is_leap else ""
        return f"음력 {self.year}년 {leap}{self.month}월 {self.day}일"


@dataclass(frozen=True)
class LunarMonth:
    """음력 한 달 — 초하루와 번호."""

    start: date
    days: int
    year: int
    month: int
    is_leap: bool


@lru_cache(maxsize=1024)
def _sui(year: int) -> tuple[LunarMonth, ...]:
    """세차(歲次) 하나 — `year` 년 동지가 든 11월부터 다음 11월 직전까지.

    음력 해는 세차와 한 칸 어긋나 있다. 세차는 11월에 시작해 이듬해 10월에
    끝나므로, 한 음력 해(정월~섣달)를 채우려면 세차 두 개가 필요하다.
    윤달 판정은 세차 단위로만 할 수 있어 — 동지에서 동지까지 열세 달이
    들었는가로 보기 때문에 — 이 함수를 따로 두었다.
    """
    k11 = _winter_solstice_k(year)
    span = _winter_solstice_k(year + 1) - k11          # 12 또는 13

    leap_index: int | None = None
    if span == 13:
        # 동지가 든 달은 늘 중기를 품으므로 i=0 은 윤달이 될 수 없다
        leap_index = next((i for i in range(1, 13) if not _has_jungqi(k11 + i)), 12)

    out: list[LunarMonth] = []
    number, lunar_year = 11, year
    for i in range(span):
        leap = (i == leap_index)
        if i and not leap:
            number += 1
            if number == 13:
                number, lunar_year = 1, lunar_year + 1
        start = _month_start(k11 + i)
        out.append(LunarMonth(start=start, days=(_month_start(k11 + i + 1) - start).days,
                              year=lunar_year, month=number, is_leap=leap))
    return tuple(out)


def lunar_months(lunar_year: int) -> tuple[LunarMonth, ...]:
    """그 음력 해의 정월부터 섣달까지. 윤달이 있으면 그 자리에 함께 들어 있다.

    정월~시월은 앞 세차에서, 동짓달·섣달은 그 해 세차에서 온다.
    """
    return tuple(m for m in _sui(lunar_year - 1) + _sui(lunar_year)
                 if m.year == lunar_year)


def to_lunar(d: date) -> LunarDate:
    """양력 날짜를 음력으로."""
    for ly in (d.year, d.year - 1, d.year + 1):
        for m in lunar_months(ly):
            if m.start <= d < m.start + timedelta(days=m.days):
                return LunarDate(year=m.year, month=m.month,
                                 day=(d - m.start).days + 1,
                                 is_leap=m.is_leap, is_long_month=m.days == 30)
    raise ValueError(f"음력으로 옮기지 못했습니다: {d}")   # pragma: no cover


def from_lunar(year: int, month: int, day: int, is_leap: bool = False) -> date:
    """음력 날짜를 양력으로."""
    for m in lunar_months(year):
        if m.month == month and m.is_leap == is_leap:
            if not 1 <= day <= m.days:
                raise ValueError(
                    f"음력 {year}년 {'윤' if is_leap else ''}{month}월은 "
                    f"{m.days}일까지입니다 (받은 값: {day}일)"
                )
            return m.start + timedelta(days=day - 1)
    leap_note = "윤달이 없습니다" if is_leap else "그런 달이 없습니다"
    raise ValueError(f"음력 {year}년 {month}월: {leap_note}")
