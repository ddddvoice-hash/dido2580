"""궁합 — 두 사람, 그리고 국가별.

국가별은 방위와 풍토를 손으로 적어 만든 표라 '맞다/틀리다'를 외부에서 검증할
수 없다. 대신 **표 자체가 온전한가**와 **용신 쪽이 기신 쪽보다 높게 나오는가**를
본다. 두 사람 궁합은 점수가 대칭인지가 핵심이다 — 누구를 먼저 넣느냐에 따라
궁합이 달라지면 그것은 궁합이 아니다.
"""

from __future__ import annotations

from datetime import datetime

import pytest

from saju import build_features, build_saju
from saju import constants as K
from saju.compat import COUNTRIES, country_fits, pair
from saju.yongsin import DIRECTION, determine_yongsin

CHARTS = [
    (datetime(1990, 5, 15, 10, 30), True),
    (datetime(1972, 11, 3, 3, 5), False),
    (datetime(2001, 1, 9, 23, 40), True),
    (datetime(1958, 7, 21, 14, 0), False),
]


def features_of(birth, is_male):
    return build_features(build_saju(birth, is_male=is_male))


@pytest.fixture(params=CHARTS, ids=lambda c: c[0].strftime("%Y%m%d"))
def chart(request):
    return features_of(*request.param)


# --------------------------------------------------------------------------
# 국가 표
# --------------------------------------------------------------------------

def test_국가표가_온전하다():
    assert len(COUNTRIES) >= 25
    assert len({c.name for c in COUNTRIES}) == len(COUNTRIES), "이름이 겹칩니다"
    for country in COUNTRIES:
        assert country.why, f"{country.name}에 근거가 없습니다"
        assert 1 <= len(country.elements) <= 2
        assert set(country.elements) <= set(K.ELEMENTS)
        assert country.direction


def test_유파가_갈리는_나라는_그것을_적어_둔다():
    split = [c for c in COUNTRIES if c.split]
    assert split, "미국처럼 보는 눈이 갈리는 나라를 적어 두어야 합니다"
    for country in split:
        assert country.name in [f.country.name for f in country_fits(features_of(*CHARTS[0]))]


def test_나라마다_점수가_나온다(chart):
    fits = country_fits(chart)
    assert len(fits) == len(COUNTRIES)
    assert all(0.0 <= f.score <= 100.0 for f in fits)
    assert all(f.reasons for f in fits)
    assert all(f.grade for f in fits)
    assert fits == sorted(fits, key=lambda f: (-f.score, f.country.name))


def test_용신_오행_나라가_기신_오행_나라보다_높다(chart):
    y = determine_yongsin(chart)
    fits = {f.country.name: f for f in country_fits(chart)}
    good = [f.score for f in fits.values() if f.country.elements[0] == y.primary]
    bad = [f.score for f in fits.values() if f.country.elements[0] in y.avoid]
    if good and bad:
        assert min(good) > max(bad)


def test_유파_설명이_근거에_실린다(chart):
    for fit in country_fits(chart):
        if fit.country.split:
            assert fit.country.split in fit.reasons


def test_용신_방위와_겹치는_나라는_가점을_받는다(chart):
    y = determine_yongsin(chart)
    head = DIRECTION[y.primary][0]
    for fit in country_fits(chart):
        if fit.country.direction.startswith(head):
            assert any("방위" in r for r in fit.reasons)


# --------------------------------------------------------------------------
# 두 사람
# --------------------------------------------------------------------------

def test_궁합_점수는_대칭이다():
    """누구를 먼저 넣느냐로 궁합이 달라지면 그것은 궁합이 아니다."""
    for i, one in enumerate(CHARTS):
        for two in CHARTS[i + 1:]:
            a, b = features_of(*one), features_of(*two)
            assert pair(a, b).score == pair(b, a).score


def test_궁합이_근거를_남긴다():
    a, b = features_of(*CHARTS[0]), features_of(*CHARTS[1])
    result = pair(a, b)
    assert 0.0 <= result.score <= 100.0
    assert result.grade and result.headline
    assert result.findings, "근거 없이 점수만 내놓았습니다"
    assert result.advice
    for finding in result.findings:
        assert finding.label and finding.text
        assert finding.strength in ("강", "중", "약")
    assert "None" not in result.headline


def test_일지가_합이면_충보다_높다():
    """배우자궁의 합충은 궁합에서 가장 무겁게 보는 자리다."""
    base = features_of(*CHARTS[0])
    scores = {}
    for birth, is_male in [(datetime(y, 6, 10, 12, 0), False) for y in range(1985, 1999)]:
        other = features_of(birth, is_male)
        from saju.fortune import branch_relation
        rel = branch_relation(base.saju.day.branch, other.saju.day.branch)
        if rel in ("합", "충"):
            scores.setdefault(rel, []).append(pair(base, other).score)
    if "합" in scores and "충" in scores:
        assert max(scores["합"]) > max(scores["충"])


def test_자기_자신과의_궁합도_셈이_된다():
    a = features_of(*CHARTS[0])
    result = pair(a, a)
    assert 0.0 <= result.score <= 100.0
    assert any("같은" in f.label or "일지" in f.label for f in result.findings)
