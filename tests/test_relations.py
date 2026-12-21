"""합·충·형·해·파·원진과 합화(合化) 검증."""

from __future__ import annotations

import random
from datetime import datetime, timedelta

from saju import constants as K
from saju.pillars import build_saju
from saju.relations import (
    BRANCH_CLASH,
    BRANCH_DIRECTIONAL,
    BRANCH_SIX_COMBO,
    BRANCH_TRIAD,
    STEM_COMBO,
    TRIAD_CARDINAL,
    find_relations,
)


def test_six_clash_pairs_are_exactly_opposite():
    """육충은 지지 열두 자리에서 정확히 여섯 칸 떨어진 짝이다."""
    assert len(BRANCH_CLASH) == 6
    for pair in BRANCH_CLASH:
        a, b = sorted(pair, key=K.BRANCHES.index)
        gap = (K.BRANCHES.index(b) - K.BRANCHES.index(a)) % 12
        assert gap == 6, f"{a}·{b} 가 여섯 칸이 아님: {gap}"


def test_triads_are_evenly_spaced_and_have_a_cardinal():
    """삼합은 네 칸씩 떨어진 세 글자이고, 반드시 왕지를 품는다."""
    cardinals = {"자", "오", "묘", "유"}
    assert len(BRANCH_TRIAD) == 4
    for triad, element in BRANCH_TRIAD.items():
        assert len(triad) == 3
        idx = sorted(K.BRANCHES.index(b) for b in triad)
        gaps = {(idx[1] - idx[0]) % 12, (idx[2] - idx[1]) % 12}
        assert gaps == {4}, f"{triad} 간격이 4가 아님: {gaps}"
        assert triad & cardinals, f"{triad} 에 왕지가 없음"
        assert TRIAD_CARDINAL[triad] in cardinals
        assert element in K.ELEMENTS


def test_half_combination_requires_the_cardinal_branch():
    """반합은 왕지가 있어야 성립한다 — 술·인처럼 왕지 없는 짝은 반합이 아니다."""
    # 인오술 삼합의 왕지는 오. 오 없이 인·술만 있으면 반합으로 세지 않는다.
    saju = build_saju(datetime(1994, 2, 10, 20, 0), True)   # 인·술은 들되 오가 없는 날
    halves = [r for r in find_relations(saju).of_kind("합") if r.detail == "반합"]
    for r in halves:
        triads = [t for t in BRANCH_TRIAD if set(r.members) < t]
        assert triads, f"{r.members} 가 어떤 삼합에도 속하지 않음"
        assert any(TRIAD_CARDINAL[t] in r.members for t in triads), (
            f"왕지 없는 반합이 잡혔다: {r.members}"
        )


def test_six_combo_and_directional_tables_are_complete():
    """육합 여섯 짝과 방합 네 묶음이 열두 지지를 빠짐없이 덮는다."""
    assert len(BRANCH_SIX_COMBO) == 6
    covered: set[str] = set()
    for pair in BRANCH_SIX_COMBO:
        covered |= set(pair)
    assert covered == set(K.BRANCHES)

    assert len(BRANCH_DIRECTIONAL) == 4
    covered = set()
    for group in BRANCH_DIRECTIONAL:
        assert len(group) == 3
        covered |= set(group)
    assert covered == set(K.BRANCHES)


def test_stem_combo_table_is_five_pairs_five_apart():
    """천간합은 다섯 짝이고, 각 짝은 천간 열 자리에서 다섯 칸 떨어져 있다."""
    assert len(STEM_COMBO) == 5
    for pair, element in STEM_COMBO.items():
        a, b = sorted(pair, key=K.STEMS.index)
        gap = (K.STEMS.index(b) - K.STEMS.index(a)) % 10
        assert gap == 5, f"{a}·{b} 간격이 5가 아님: {gap}"
        assert element in K.ELEMENTS


def test_relations_are_consistent_across_many_charts():
    """무작위 사주를 돌려 구조적 불변식이 깨지지 않는지 본다."""
    rng = random.Random(77)
    base = datetime(1940, 1, 1)
    positions = {"연간", "연지", "월간", "월지", "일간", "일지", "시간", "시지"}
    for _ in range(300):
        birth = base + timedelta(
            days=rng.randrange(0, 365 * 90), minutes=rng.randrange(0, 1440)
        )
        saju = build_saju(birth, rng.random() < 0.5)
        for r in find_relations(saju):
            assert len(r.members) == len(r.positions)
            assert set(r.positions) <= positions
            # 化한 관계는 반드시 변하는 오행과 설명을 들고 있어야 한다
            if r.transformed:
                assert r.becomes in K.ELEMENTS
                assert r.note, f"{r.kind}{r.detail} 가 化했다면서 근거가 없다"
            # 化하지 못했다면 왜 못했는지 적혀 있어야 한다
            if r.becomes and not r.transformed:
                assert r.note


def test_transformation_needs_support_and_is_blocked_by_clash():
    """합화는 월령의 지원이 있어야 하고, 충을 맞으면 막힌다."""
    rng = random.Random(99)
    base = datetime(1950, 1, 1)
    saw_transformed = saw_blocked = False
    for _ in range(400):
        birth = base + timedelta(
            days=rng.randrange(0, 365 * 70), minutes=rng.randrange(0, 1440)
        )
        saju = build_saju(birth, True)
        rel_set = find_relations(saju)
        clashed = {
            pos for r in rel_set.of_kind("충") for pos in r.positions
        }
        for r in rel_set.of_kind("합"):
            if r.becomes is None:
                continue
            if r.transformed:
                saw_transformed = True
                # 충을 맞은 자리는 化할 수 없다
                assert not (set(r.positions) & clashed), (
                    f"충 맞은 자리가 化했다: {r.members} {r.positions}"
                )
            elif set(r.positions) & clashed:
                saw_blocked = True
    assert saw_transformed, "400개 표본에서 합화가 한 번도 성립하지 않았다"
    assert saw_blocked, "400개 표본에서 충으로 막힌 합이 한 번도 없었다"
