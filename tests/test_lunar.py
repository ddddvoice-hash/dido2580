"""음력 변환 — 천문 계산으로 세운 달력이 실제 역서와 맞는가.

설날과 윤달은 외부에서 검증할 수 있는 고정점이다. 삭의 시각을 몇 초만 틀려도
초하루가 하루 밀리고, 중기 판정을 한 번 틀리면 윤달이 통째로 어긋난다.
그래서 여기 적은 날짜들은 모두 **계산이 아니라 바깥에서 가져온 값**이다.
"""

from __future__ import annotations

from datetime import date, timedelta

import pytest

from saju.lunar import (
    KST,
    from_lunar,
    lunar_months,
    nth_new_moon,
    to_lunar,
)
from saju.solar_terms import julian_day, solar_longitude_at

# 한국천문연구원 역서의 설날(음력 1월 1일). 바깥에서 가져온 고정점이다.
SEOLLAL = {
    2000: date(2000, 2, 5), 2010: date(2010, 2, 14), 2020: date(2020, 1, 25),
    2021: date(2021, 2, 12), 2022: date(2022, 2, 1), 2023: date(2023, 1, 22),
    2024: date(2024, 2, 10), 2025: date(2025, 1, 29), 2026: date(2026, 2, 17),
    2027: date(2027, 2, 7),
}

# 윤달이 든 해와 그 달. 19년에 일곱 번 드는 치윤법의 결과다.
LEAP_MONTHS = {2014: 9, 2017: 5, 2020: 4, 2023: 2, 2025: 6, 2028: 5, 2031: 3}
NO_LEAP_YEARS = [2015, 2016, 2018, 2019, 2021, 2022, 2024, 2026, 2027]


@pytest.mark.parametrize("year,expected", sorted(SEOLLAL.items()))
def test_설날이_역서와_맞는다(year, expected):
    assert from_lunar(year, 1, 1) == expected


@pytest.mark.parametrize("year,month", sorted(LEAP_MONTHS.items()))
def test_윤달이_든_해와_그_달(year, month):
    leaps = [m for m in lunar_months(year) if m.is_leap]
    assert len(leaps) == 1, f"{year}년 윤달이 하나여야 합니다"
    assert leaps[0].month == month


@pytest.mark.parametrize("year", NO_LEAP_YEARS)
def test_윤달이_없는_해(year):
    assert [m for m in lunar_months(year) if m.is_leap] == []


def test_달은_스물아홉_또는_서른_날이다():
    for year in range(1950, 2051):
        for m in lunar_months(year):
            assert m.days in (29, 30), f"{year}년 {m.month}월이 {m.days}일입니다"


def test_한_해는_열두_달_또는_열세_달():
    for year in range(1900, 2101):
        months = lunar_months(year)
        leaps = [m for m in months if m.is_leap]
        assert len(months) == 12 + len(leaps)
        assert len(leaps) <= 1


def test_달_번호가_정월부터_섣달까지_이어진다():
    for year in (1912, 1988, 2020, 2057):
        numbers = [m.month for m in lunar_months(year)]
        assert numbers[0] == 1 and numbers[-1] == 12
        assert sorted(set(numbers)) == list(range(1, 13))


def test_달이_빈틈없이_이어진다():
    for year in range(1990, 2031):
        months = lunar_months(year)
        for before, after in zip(months, months[1:]):
            assert before.start + timedelta(days=before.days) == after.start


def test_양음력_왕복():
    day = date(1900, 3, 1)
    while day < date(2100, 1, 1):
        lunar = to_lunar(day)
        assert from_lunar(lunar.year, lunar.month, lunar.day, lunar.is_leap) == day
        day += timedelta(days=37)        # 달의 주기와 어긋나게 걸어 본다


def test_동지는_언제나_음력_십일월에_든다():
    """동지가 든 달을 11월로 삼는 것이 치윤법의 출발점이다."""
    for year in range(1950, 2051):
        jd = julian_day(__import__("datetime").datetime(year, 12, 22, 3,
                                                        tzinfo=__import__("datetime").timezone.utc))
        for _ in range(6):
            diff = ((270.0 - solar_longitude_at(jd) + 180.0) % 360.0) - 180.0
            jd += diff / 0.9856
        from saju.solar_terms import from_julian_day
        solstice = from_julian_day(jd).astimezone(KST).date()
        assert to_lunar(solstice).month == 11, f"{year}년 동지가 11월이 아닙니다"


def test_삭은_평균_삭망월_간격으로_온다():
    gaps = [(nth_new_moon(k + 1) - nth_new_moon(k)).total_seconds() / 86400
            for k in range(-1200, 1200)]
    assert 29.18 < min(gaps) < 29.35          # 가장 짧은 삭망월
    assert 29.70 < max(gaps) < 29.85          # 가장 긴 삭망월
    assert abs(sum(gaps) / len(gaps) - 29.530588) < 0.001


def test_없는_날짜는_거절한다():
    with pytest.raises(ValueError, match="일까지입니다"):
        from_lunar(2026, 1, 31)
    with pytest.raises(ValueError, match="윤달이 없습니다"):
        from_lunar(2026, 5, 1, is_leap=True)
    with pytest.raises(ValueError, match="그런 달이 없습니다"):
        from_lunar(2026, 13, 1)


def test_ephem_과_같은_날에_삭이_든다():
    """급수로 구한 삭이 ephem 과 같은 한국 날짜에 드는가.

    두 엔진(파이썬·자바스크립트)을 같은 급수로 맞추려고 ephem 을 쓰지 않았다.
    그 선택이 정확도를 깎지 않았는지 여기서 확인한다. 1900~2100년의 모든 삭을
    대조하며, 하루라도 어긋나면 그 해의 음력이 통째로 밀린다.
    """
    ephem = pytest.importorskip("ephem")
    from saju.solar_terms import _EPHEM_EPOCH_JD

    mismatches = []
    for k in range(-1240, 1250):               # 1900년 무렵부터 2100년 무렵까지
        ours = nth_new_moon(k)
        theirs = ephem.previous_new_moon(ephem.Date(julian_day(ours) + 0.5 - _EPHEM_EPOCH_JD))
        theirs_dt = theirs.datetime().replace(tzinfo=__import__("datetime").timezone.utc)
        if ours.astimezone(KST).date() != theirs_dt.astimezone(KST).date():
            mismatches.append((ours, theirs_dt))
    assert not mismatches, f"ephem 과 날짜가 다른 삭: {mismatches[:5]}"
