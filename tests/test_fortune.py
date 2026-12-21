"""시간축 — 대운·세운·월운과 사건 시기 검증."""

from __future__ import annotations

import random
import statistics
from datetime import datetime, timedelta

import pytest

from saju import constants as K
from saju.features import build_features
from saju.fortune import (
    RELATION_HANJA,
    SIGNALS,
    annual_periods,
    event_timing,
    luck_periods,
    monthly_periods,
    period_score,
    relation_label,
)
from saju.pillars import build_saju


def _charts(n: int, seed: int = 3):
    rng = random.Random(seed)
    base = datetime(1940, 1, 1)
    for _ in range(n):
        birth = base + timedelta(
            days=rng.randrange(0, 365 * 90), minutes=rng.randrange(0, 1440)
        )
        yield build_features(build_saju(birth, rng.random() < 0.5))


def test_annual_ganzhi_matches_the_known_anchor():
    """1984년은 갑자년이다. 60갑자가 거기서부터 맞아떨어져야 한다."""
    f = next(_charts(1))
    years = {p.year: p.pillar for p in annual_periods(f, 1984, 61)}
    assert str(years[1984]).startswith("갑자")
    assert str(years[2044]).startswith("갑자")      # 60년 뒤
    assert str(years[2026]).startswith("병오")
    assert str(years[1988]).startswith("무진")


def test_monthly_periods_cover_twelve_months_in_order():
    f = next(_charts(1))
    months = monthly_periods(f, 2026)
    assert len(months) == 12
    # 월지는 인월부터 축월까지 순서대로
    branches = [m.pillar.branch for m in months]
    expected = [K.BRANCHES[(2 + i) % 12] for i in range(12)]
    assert branches == expected


def test_luck_periods_match_the_chart():
    for f in _charts(30):
        periods = luck_periods(f)
        assert len(periods) == len(f.saju.luck_pillars)
        for period, pillar in zip(periods, f.saju.luck_pillars):
            assert period.pillar is pillar.pillar
            assert period.start_age == pillar.start_age
            assert period.kind == "대운"


def test_period_scores_stay_in_range_and_spread():
    """구간 점수가 0~100 안에 있고, 한곳에 뭉치지 않아야 한다."""
    values: list[float] = []
    for f in _charts(60, seed=606):
        for period in annual_periods(f, 2026, 10):
            values.append(period_score(f, period, SIGNALS["결혼"]))
    assert all(0.0 <= v <= 100.0 for v in values)
    assert statistics.pstdev(values) > 5.0, "점수가 거의 변하지 않는다"
    assert max(values) < 100.0 and min(values) > 0.0


def test_divorce_and_remarriage_do_not_pick_the_same_years():
    """이혼과 재혼이 같은 해를 가리키면 둘 중 하나는 틀린 신호다.

    처음 만들었을 때 두 사건이 2035·2036년을 똑같이 1·2위로 뽑았다. 재혼에
    배우자궁 충·형 감점이 없어서 생긴 일이었고, 그 감점을 넣고 나서 이 검사를
    붙였다.
    """
    overlaps = 0
    charts = 0
    for f in _charts(60, seed=1212):
        charts += 1
        divorce = {h.year for h in event_timing(f, "이혼", 2026, 2056)}
        remarry = {h.year for h in event_timing(f, "재혼", 2026, 2056)}
        if divorce & remarry:
            overlaps += 1
    # 완전히 0일 필요는 없지만, 절반 넘게 겹치면 신호가 구별되지 않는 것이다
    assert overlaps < charts * 0.3, f"{charts}개 중 {overlaps}개가 겹친다"


def test_timing_hits_carry_reasons_and_grades():
    for f in _charts(25, seed=25):
        for event in SIGNALS:
            for hit in event_timing(f, event, 2026, 2046):
                assert hit.event == event
                assert 2026 <= hit.year <= 2046
                assert hit.reasons, f"{event} {hit.year} 에 근거가 없다"
                assert hit.grade in ("신호 강함", "신호 뚜렷", "신호 있음")
                assert hit.year_label
                # 근거에 '배우자궁'이 나오는 것은 관계 사건뿐이어야 한다
                if event not in ("결혼", "이혼", "재혼", "연애"):
                    assert not any("배우자궁" in r for r in hit.reasons), (
                        f"{event} 근거에 배우자궁이 나온다: {hit.reasons}"
                    )


def test_timing_respects_the_window_and_threshold():
    f = next(_charts(1))
    hits = event_timing(f, "결혼", 2030, 2035)
    assert all(2030 <= h.year <= 2035 for h in hits)
    assert hits == sorted(hits, key=lambda h: -h.score)

    strict = event_timing(f, "결혼", 2030, 2035, min_score=95.0)
    assert len(strict) <= len(hits)

    limited = event_timing(f, "결혼", 2026, 2056, top=2)
    assert len(limited) <= 2


def test_unknown_event_is_rejected():
    f = next(_charts(1))
    with pytest.raises(KeyError):
        event_timing(f, "승진", 2026, 2030)


def test_relation_labels_disambiguate_hae_and_pa():
    """'해'·'파'는 지지 이름과 겹쳐서 한자를 병기해야 한다."""
    assert relation_label("해") == "해(害)"
    assert relation_label("파") == "파(破)"
    assert relation_label("충") == "충(沖)"
    assert relation_label(None) == ""
    assert set(RELATION_HANJA) == {"충", "합", "형", "해", "파", "원진"}


def test_every_signal_has_weights_and_a_description():
    for name, signal in SIGNALS.items():
        assert signal.name == name
        assert signal.description
        assert signal.god_weights, f"{name} 에 십성 가중치가 없다"
        for god in signal.god_weights:
            assert god in K.TEN_GODS
