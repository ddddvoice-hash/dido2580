"""공용 지표(features)와 영역 플러그인(domains) 검증."""

from __future__ import annotations

import random
import statistics
from datetime import datetime, timedelta

import pytest

from saju import constants as K
from saju.domains import REGISTRY, all_domains, read_all
from saju.domains.base import DomainReading, Finding, blend, scale
from saju.features import AXES, build_features
from saju.pillars import build_saju


def _charts(n: int, seed: int = 31):
    rng = random.Random(seed)
    base = datetime(1940, 1, 1)
    for _ in range(n):
        birth = base + timedelta(
            days=rng.randrange(0, 365 * 95), minutes=rng.randrange(0, 1440)
        )
        yield build_features(build_saju(birth, rng.random() < 0.5))


# --------------------------------------------------------------------------
# features
# --------------------------------------------------------------------------

def test_palaces_cover_all_four_pillars():
    f = next(_charts(1))
    assert set(f.palaces) == {"연주", "월주", "일주", "시주"}
    for name, palace in f.palaces.items():
        assert palace.label == name
        assert palace.stands_for
        assert palace.branch_god in K.TEN_GODS
        # 일주의 천간은 일간 자신이므로 십성이 없다. 나머지는 모두 있어야 한다.
        if name == "일주":
            assert palace.stem_god is None
        else:
            assert palace.stem_god in K.TEN_GODS


def test_spouse_and_child_star_follow_gender():
    """남자는 재성이 배우자·관성이 자식, 여자는 관성이 배우자·식상이 자식."""
    male = build_features(build_saju(datetime(1990, 5, 15, 10, 30), True))
    female = build_features(build_saju(datetime(1990, 5, 15, 10, 30), False))

    assert male.spouse.primary == "정재" and male.spouse.secondary == "편재"
    assert male.child.primary == "정관" and male.child.secondary == "편관"
    assert female.spouse.primary == "정관" and female.spouse.secondary == "편관"
    assert female.child.primary == "식신" and female.child.secondary == "상관"


def test_yinyang_adds_up_and_stays_in_range():
    for f in _charts(120):
        total = f.yinyang.yang + f.yinyang.yin
        assert total > 0
        assert 0 <= f.yinyang.yang <= total
        assert 0 <= f.yinyang.yin <= total


def test_day_branch_flags_agree_with_relations():
    """day_branch_* 편의 속성이 relations 와 어긋나지 않아야 한다."""
    for f in _charts(150):
        assert f.day_branch_clashed == f.relations.has("충", "일지")
        assert f.day_branch_punished == f.relations.has("형", "일지")
        assert f.day_branch_combined == any(
            "일지" in r.positions for r in f.relations.of_kind("합")
        )


def test_axis_medians_stay_near_fifty():
    """축 보정이 살아 있는지 — 중앙값이 50 근처여야 한다."""
    samples: dict[str, list[float]] = {axis: [] for axis in AXES}
    for f in _charts(400, seed=404):
        for axis, value in f.axes.scores.items():
            samples[axis].append(value)
    for axis, values in samples.items():
        median = statistics.median(values)
        assert 40 <= median <= 60, f"{axis} 중앙값이 벗어남: {median:.1f}"
        assert max(values) <= 100 and min(values) >= 0


# --------------------------------------------------------------------------
# domains
# --------------------------------------------------------------------------

def test_eight_domains_are_registered():
    keys = {d.key for d in all_domains()}
    assert keys == {
        "공부", "두뇌직업", "진학", "직업", "재물", "애정", "결혼", "자식",
    }
    assert len(REGISTRY) == len(keys)
    # order 가 겹쳐도 key 로 안정 정렬되므로 순서는 결정적이어야 한다
    assert [d.key for d in all_domains()] == [d.key for d in all_domains()]


def test_every_domain_produces_a_usable_reading():
    for f in _charts(40, seed=7):
        readings = read_all(f)
        assert len(readings) == 8
        for r in readings:
            assert isinstance(r, DomainReading)
            assert r.domain and r.headline
            assert r.advice, f"{r.domain} 에 대응이 없다"
            if r.score is not None:
                assert 0 <= r.score <= 100
                assert r.grade
            for finding in r.findings:
                assert finding.label and finding.text
                assert finding.strength in ("강", "중", "약")
                assert finding.mark in ("+", "-", "·")


def test_domain_scores_never_saturate():
    """어떤 영역도 0이나 100에 붙어 버리면 변별력이 사라진다."""
    worst: dict[str, tuple[float, float]] = {}
    for f in _charts(250, seed=250):
        for r in read_all(f):
            if r.score is None:
                continue
            lo, hi = worst.get(r.domain, (100.0, 0.0))
            worst[r.domain] = (min(lo, r.score), max(hi, r.score))
    for domain, (lo, hi) in worst.items():
        assert lo > 5.0, f"{domain} 최저 {lo} — 바닥에 붙었다"
        assert hi < 97.0, f"{domain} 최고 {hi} — 천장에 붙었다"
        assert hi - lo > 15.0, f"{domain} 범위가 {hi - lo:.1f} 뿐 — 변별이 안 된다"


def test_only_filter_selects_exactly_those_domains():
    f = next(_charts(1))
    picked = read_all(f, only=["결혼", "자식"])
    assert [r.domain for r in picked] == ["결혼운", "자식운"]
    with pytest.raises(KeyError):
        read_all(f, only=["없는영역"])


def test_marriage_reports_foreign_and_remarriage_structure():
    """결혼 영역은 외국인·재혼 구조 점수를 근거와 함께 내놓아야 한다."""
    seen_foreign = seen_remarry = False
    for f in _charts(200, seed=12):
        r = read_all(f, only=["결혼"])[0]
        assert "foreign_score" in r.extras and "remarry_score" in r.extras
        assert r.extras["foreign_score"] >= 0
        labels = [x.label for x in r.findings]
        # 원방 인연 항목은 점수와 무관하게 늘 하나는 들어간다
        assert any("원방 인연" in label for label in labels)
        if r.extras["foreign_score"] >= 4:
            seen_foreign = True
            assert any(label.startswith("원방 인연 (") for label in labels)
        if r.extras["remarry_score"] >= 4:
            seen_remarry = True
            assert any("재혼 구조 뚜렷" in label for label in labels)
    assert seen_foreign, "200개 표본에서 외국인 결혼 구조가 한 번도 안 나왔다"
    assert seen_remarry, "200개 표본에서 재혼 구조가 한 번도 안 나왔다"


def test_findings_carry_their_direction():
    """유리/불리 표시가 실제로 쓰이고 있어야 한다 — 전부 중립이면 무의미하다."""
    good = bad = 0
    for f in _charts(60, seed=60):
        for r in read_all(f):
            good += len(r.favourable())
            bad += len(r.unfavourable())
    assert good > 50 and bad > 50, f"유리 {good} / 불리 {bad}"


# --------------------------------------------------------------------------
# base 유틸
# --------------------------------------------------------------------------

def test_scale_and_blend():
    assert scale(5, 5, 35) == 0.0
    assert scale(35, 5, 35) == 100.0
    assert scale(20, 5, 35) == 50.0
    assert scale(-10, 5, 35) == 0.0       # 범위 밖은 잘린다
    assert scale(99, 5, 35) == 100.0
    assert scale(10, 5, 5) == 50.0        # 구간이 없으면 중립
    assert blend([(100.0, 1.0), (0.0, 1.0)]) == 50.0
    assert blend([(80.0, 3.0), (40.0, 1.0)]) == 70.0


def test_finding_mark_reflects_favourability():
    assert Finding("a", "b", favourable=True).mark == "+"
    assert Finding("a", "b", favourable=False).mark == "-"
    assert Finding("a", "b").mark == "·"
