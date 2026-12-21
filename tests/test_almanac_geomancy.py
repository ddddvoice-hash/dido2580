"""만세력과 지리·방위 검증."""

from __future__ import annotations

import random
from datetime import date, datetime, timedelta

import pytest

from saju import constants as K
from saju.almanac import (
    KST,
    NAYIN,
    day_ganzhi,
    day_index,
    find_days,
    ganzhi_index,
    ganzhi_name,
    month_table,
    nayin,
    pillars_at,
    void_of,
    year_terms,
)
from saju.features import build_features
from saju.geomancy import SITE_FACTORS, personal_affinity, site_limits
from saju.pillars import build_saju
from saju.solar_terms import MONTH_JIE, MONTH_JUNG, all_terms, is_jie


# --------------------------------------------------------------------------
# 만세력
# --------------------------------------------------------------------------

def test_day_pillar_anchor():
    """2000-01-07 은 갑자일. 이 기준점이 어긋나면 일진 전체가 어긋난다."""
    assert day_ganzhi(date(2000, 1, 7)) == "갑자"
    assert day_index(date(2000, 1, 7)) == 0
    assert day_ganzhi(date(2000, 1, 8)) == "을축"
    assert day_ganzhi(date(2000, 1, 6)) == "계해"
    # 60일 주기
    assert day_ganzhi(date(2000, 3, 7)) == "갑자"


def test_day_pillar_matches_build_saju():
    """만세력의 일진과 사주의 일주가 같아야 한다 — 같은 기준점을 쓰므로."""
    rng = random.Random(4)
    for _ in range(300):
        d = date(1900, 1, 1) + timedelta(days=rng.randrange(0, 55000))
        chart = build_saju(datetime(d.year, d.month, d.day, 12, 0), True)
        assert day_ganzhi(d) == chart.day.stem + chart.day.branch


def test_ganzhi_name_and_index_round_trip():
    for i in range(60):
        name = ganzhi_name(i)
        assert ganzhi_index(name) == i
        assert len(name) == 2


def test_ganzhi_index_rejects_impossible_pairs():
    """양간-음지 조합은 60갑자에 없다."""
    with pytest.raises(ValueError, match="음양"):
        ganzhi_index("갑축")
    with pytest.raises(ValueError, match="천간"):
        ganzhi_index("자축")
    with pytest.raises(ValueError, match="두 글자"):
        ganzhi_index("갑")


def test_void_cycles_match_the_six_sun():
    """육순(六旬)의 공망 — 갑자순은 술해, 갑술순은 신유, …"""
    expected = {
        "갑자": ("술", "해"), "갑술": ("신", "유"), "갑신": ("오", "미"),
        "갑오": ("진", "사"), "갑진": ("인", "묘"), "갑인": ("자", "축"),
    }
    for head, void in expected.items():
        assert void_of(head) == void
        # 같은 순 안의 열 간지는 모두 같은 공망을 갖는다
        start = ganzhi_index(head)
        for offset in range(10):
            assert void_of(ganzhi_name(start + offset)) == void


def test_nayin_is_complete_and_paired():
    """납음은 60갑자를 둘씩 묶어 서른 가지. 짝은 같은 값이어야 한다."""
    assert len(NAYIN) == 60
    names = set()
    for i in range(0, 60, 2):
        a, b = ganzhi_name(i), ganzhi_name(i + 1)
        assert NAYIN[a] == NAYIN[b], f"{a}·{b} 의 납음이 다르다"
        names.add(NAYIN[a][0])
        assert NAYIN[a][1] in K.ELEMENTS
    assert len(names) == 30, "납음 서른 가지가 아니다"
    # 널리 알려진 값 몇 개
    assert nayin("갑자") == ("해중금", "금")
    assert nayin("임술") == ("대해수", "수")
    assert nayin("무오") == ("천상화", "화")


def test_twenty_four_terms_are_ordered_and_complete():
    for year in (1950, 1988, 2026, 2050):
        terms = all_terms(year)
        assert len(terms) == 24
        moments = [t.moment_utc for t in terms]
        assert moments == sorted(moments), f"{year} 절기 순서가 뒤엉켰다"
        jie = [t for t in terms if is_jie(t.name)]
        assert len(jie) == 12
        assert {t.name for t in jie} == {n for n, *_ in MONTH_JIE}
        assert {t.name for t in terms if not is_jie(t.name)} == {
            n for n, *_ in MONTH_JUNG
        }


def test_month_table_covers_the_month_and_marks_terms():
    table = month_table(2026, 2)
    assert len(table.days) == 28                      # 2026 is not a leap year
    assert table.days[0].day == date(2026, 2, 1)
    assert table.days[-1].day == date(2026, 2, 28)
    # 2월에는 입춘(절)과 우수(중기)가 든다
    names = {t.name for t in table.terms}
    assert names == {"입춘", "우수"}
    ipchun = next(d for d in table.days if d.term and d.term.name == "입춘")
    assert ipchun.term_mark == "◆"                    # 절
    usu = next(d for d in table.days if d.term and d.term.name == "우수")
    assert usu.term_mark == "◇"                       # 중기
    # 절기는 한국 날짜에 붙어야 한다
    assert ipchun.term.moment_in(KST).date() == ipchun.day
    assert "입춘" in table.render()

    # 29일이 있는 윤년
    assert len(month_table(2024, 2).days) == 29
    assert len(month_table(2026, 12).days) == 31


def test_month_table_rejects_bad_months():
    with pytest.raises(ValueError):
        month_table(2026, 0)
    with pytest.raises(ValueError):
        month_table(2026, 13)


def test_find_days_returns_every_sixtieth_day():
    found = find_days("갑자", date(2026, 1, 1), date(2027, 1, 1))
    assert found
    assert all(day_ganzhi(d) == "갑자" for d in found)
    gaps = {(b - a).days for a, b in zip(found, found[1:])}
    assert gaps <= {60}
    with pytest.raises(ValueError):
        find_days("갑자", date(2026, 1, 1), date(2025, 1, 1))


def test_pillars_at_agrees_with_build_saju():
    moment = datetime(1990, 5, 15, 10, 30)
    assert str(pillars_at(moment)) == str(build_saju(moment, True))
    with pytest.raises(KeyError):
        pillars_at(moment, place="없는도시")


def test_year_terms_is_all_terms():
    assert [t.name for t in year_terms(2026)] == [t.name for t in all_terms(2026)]


# --------------------------------------------------------------------------
# 지리 · 방위
# --------------------------------------------------------------------------

def _charts(n: int, seed: int = 9):
    rng = random.Random(seed)
    base = datetime(1940, 1, 1)
    for _ in range(n):
        birth = base + timedelta(
            days=rng.randrange(0, 365 * 90), minutes=rng.randrange(0, 1440)
        )
        yield build_features(build_saju(birth, rng.random() < 0.5))


def test_affinity_always_has_a_favourable_direction_with_reasons():
    for f in _charts(80):
        g = personal_affinity(f)
        assert g.favourable, "유리한 방위가 하나도 없다"
        assert g.yongsin.reasons, "용신 판단 근거가 비어 있다"
        for a in g.favourable:
            assert a.favourable
            assert a.element in K.ELEMENTS
            assert a.direction and a.colors and a.terrain and a.note
            assert len(a.numbers) == 2
        # 기신이 용신·희신과 겹치면 안 된다
        good = {a.element for a in g.favourable}
        assert not (good & {a.element for a in g.avoid})
        assert g.headline


def test_site_limits_are_always_attached():
    """방위 친화성은 터 감정이 아니라는 경고 없이 나가면 안 된다."""
    for f in _charts(10, seed=10):
        g = personal_affinity(f)
        assert g.limits, "터 판단의 한계가 빠졌다"
        joined = " ".join(g.limits)
        assert "풍수" in joined and "터" in joined
        for name, _ in SITE_FACTORS:
            assert name in joined, f"{name} 가 한계 목록에서 빠졌다"


def test_site_limits_name_the_five_factors():
    limits = site_limits()
    assert len(limits) == len(SITE_FACTORS) + 2      # 머리말 + 다섯 + 맺음말
    assert "좌향(坐向)" in limits[1]
