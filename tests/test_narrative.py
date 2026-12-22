"""총평·지나온 대운·신년운세·가까이할 것.

이 층은 수치를 문장으로 바꾼다. 그래서 테스트도 두 가지를 본다 —
**셈이 맞는가**(점수 범위, 구간 경계, 나이 하한)와 **글이 성립하는가**
(빈 문장이 없는가, 조사가 어긋나지 않는가).
"""

from __future__ import annotations

from datetime import datetime

import pytest

from saju import build_features, build_saju
from saju.korean import josa
from saju.narrative import (
    EVENT_FROM_AGE,
    affinities,
    fortune_grade,
    fortune_score,
    new_year,
    overall,
    read_eras,
)
from saju.fortune import annual_periods, luck_periods
from saju.yongsin import determine_yongsin

CHARTS = [
    (datetime(1990, 5, 15, 10, 30), True),
    (datetime(1972, 11, 3, 3, 5), False),
    (datetime(2001, 1, 9, 23, 40), True),
    (datetime(1958, 7, 21, 14, 0), False),
    (datetime(1986, 2, 4, 6, 15), True),
]


def features_of(birth, is_male, **kw):
    return build_features(build_saju(birth, is_male=is_male, **kw))


@pytest.fixture(params=CHARTS, ids=lambda c: c[0].strftime("%Y%m%d"))
def chart(request):
    birth, is_male = request.param
    return features_of(birth, is_male)


# --------------------------------------------------------------------------
# 일반 운 점수
# --------------------------------------------------------------------------

def test_운_점수는_영에서_백_사이(chart):
    y = determine_yongsin(chart)
    for period in luck_periods(chart) + annual_periods(chart, 1990, 60):
        score = fortune_score(chart, period, y)
        assert 0.0 <= score <= 100.0
        assert fortune_grade(score)


def test_용신_운이_기신_운보다_높다(chart):
    """같은 조건이면 용신 오행이 든 구간이 기신 구간보다 높아야 한다."""
    y = determine_yongsin(chart)
    periods = annual_periods(chart, 1924, 120)
    good = [fortune_score(chart, p, y) for p in periods
            if p.pillar.stem_element == y.primary and p.pillar.branch_element == y.primary]
    bad = [fortune_score(chart, p, y) for p in periods
           if p.pillar.stem_element in y.avoid and p.pillar.branch_element in y.avoid]
    if good and bad:
        assert min(good) > max(bad)


def test_점수가_매번_같다(chart):
    y = determine_yongsin(chart)
    period = luck_periods(chart)[2]
    assert fortune_score(chart, period, y) == fortune_score(chart, period, y)


# --------------------------------------------------------------------------
# 지나온 대운
# --------------------------------------------------------------------------

def test_지나온_대운의_시점_구분(chart):
    eras = read_eras(chart, today_year=2026)
    assert eras, "대운이 하나도 나오지 않았습니다"
    assert [e.when for e in eras] == sorted(
        [e.when for e in eras],
        key=lambda w: {"지나옴": 0, "지금": 1, "아직": 2}[w],
    ), "지나옴 → 지금 → 아직 차례여야 합니다"
    assert sum(1 for e in eras if e.when == "지금") <= 1
    assert sum(1 for e in eras if e.when == "아직") <= 2


def test_대운_한_칸은_열_해(chart):
    for era in read_eras(chart, today_year=2026):
        assert era.to_year - era.from_year == 10
        assert era.tag in ("순풍", "반반", "역풍")
        assert era.text.endswith("다.")
        assert "None" not in era.text


def test_아직_오지_않은_대운에는_지나간_신호가_없다(chart):
    for era in read_eras(chart, today_year=2026):
        if era.when == "아직":
            assert era.hits == []


def test_어린_나이에_결혼_신호를_띄우지_않는다(chart):
    """나이 하한이 없으면 여덟 살에 결혼·이혼 신호가 뜬다. 실제로 그랬다."""
    birth_year = chart.saju.time_info.wall.year
    for era in read_eras(chart, today_year=2026):
        for event, year, _grade in era.hits:
            assert year - birth_year >= EVENT_FROM_AGE[event], (
                f"{event} 신호가 {year - birth_year}세에 떴습니다")


def test_기준_연도를_옮기면_지금_칸도_옮겨간다():
    chart = features_of(*CHARTS[0])
    young = read_eras(chart, today_year=2000)
    old = read_eras(chart, today_year=2060)
    now_young = next(e for e in young if e.when == "지금")
    now_old = next((e for e in old if e.when == "지금"), None)
    assert now_old is None or now_old.start_age > now_young.start_age


# --------------------------------------------------------------------------
# 총평
# --------------------------------------------------------------------------

def test_총평이_빠짐없이_채워진다(chart):
    v = overall(chart, today_year=2026)
    assert v.headline and v.summary and v.arc and v.closing
    assert len(v.nature) >= 4
    assert v.strengths, "강점이 비었습니다"
    assert chart.saju.day_master in v.headline
    for text in [v.headline, v.summary, v.closing, *v.nature]:
        assert "None" not in text
        assert "  " not in text.strip(), f"공백이 겹쳤습니다: {text}"


def test_총평의_조사가_어긋나지_않는다(chart):
    """`josa` 를 쓰지 않고 '이/가'를 박아 넣으면 '화이 35%' 같은 말이 나온다."""
    v = overall(chart, today_year=2026)
    body = " ".join([v.headline, v.summary, v.closing, *v.nature])
    for element in ("목", "화", "토", "금", "수"):
        wrong = josa(element, "이") == element + "가" and element + "이 " or None
        if wrong:
            assert wrong not in body, f"'{wrong}'가 보입니다"
    assert "으로 잡았" not in body or "조후으로" not in body


def test_총평은_영역_결과를_다시_계산하지_않아도_된다(chart):
    from saju import read_all
    domains = read_all(chart)
    assert overall(chart, domains=domains, today_year=2026).headline == \
        overall(chart, today_year=2026).headline


# --------------------------------------------------------------------------
# 신년운세
# --------------------------------------------------------------------------

def test_신년운세는_열두_달을_덮는다(chart):
    year = new_year(chart, 2027)
    assert len(year.months) == 12
    assert [m.order for m in year.months] == list(range(12))
    assert year.months[0].branch == "인", "첫 달은 인월(입춘)이어야 합니다"
    for before, after in zip(year.months, year.months[1:]):
        assert before.end == after.start, "절기 달 사이에 틈이 있습니다"
    assert year.months[0].start.month == 2, "인월은 2월 입춘에 시작합니다"


def test_신년운세의_점수와_등급(chart):
    year = new_year(chart, 2027)
    assert 0.0 <= year.score <= 100.0
    assert year.grade
    assert len(year.best_months) == 3 and len(year.hard_months) == 2
    assert year.best_months[0].score >= year.hard_months[0].score
    assert year.do and year.dont
    assert "None" not in year.body


def test_신년운세의_간지가_세운과_맞는다(chart):
    assert new_year(chart, 2027).ganzhi == "정미"
    assert new_year(chart, 2026).ganzhi == "병오"


def test_나이가_안_된_사건은_그_해_신호에도_없다():
    chart = features_of(datetime(2020, 6, 1, 9, 0), True)
    for event, _year, _grade, _reasons in new_year(chart, 2027).events:
        assert EVENT_FROM_AGE[event] <= 2027 - 2020


# --------------------------------------------------------------------------
# 가까이할 것과 멀리할 것
# --------------------------------------------------------------------------

def test_가까이와_멀리가_겹치지_않는다(chart):
    a = affinities(chart)
    y = determine_yongsin(chart)
    near_dirs = {x.item for x in a.near if x.kind == "방위"}
    far_dirs = {x.item for x in a.far if x.kind == "방위"}
    assert not (near_dirs & far_dirs), "같은 방위가 양쪽에 있습니다"
    from saju.yongsin import DIRECTION
    assert DIRECTION[y.primary] in near_dirs
    for element in y.avoid:
        assert DIRECTION[element] in far_dirs


def test_가까이할_것이_빠짐없이_채워진다(chart):
    a = affinities(chart)
    assert len(a.near) >= 8 and a.far
    kinds = {x.kind for x in a.near}
    assert {"방위", "색", "숫자", "때", "일", "음식", "사람"} <= kinds
    for item in a.near + a.far:
        assert item.item and item.why and "None" not in item.why
    assert a.note


def test_빠진_오행은_가까이할_일로_올라온다():
    chart = features_of(*CHARTS[0])
    a = affinities(chart)
    for element in chart.elements.missing:
        assert any(element in x.why for x in a.near if x.kind == "일"), \
            f"빠진 오행 {element}이 권유에 없습니다"


# --------------------------------------------------------------------------
# 글로 찍었을 때
# --------------------------------------------------------------------------

def test_리포트가_괘선_안에_들어온다(chart):
    """`_wrap` 이 글자 수로 접으면 한글 줄이 괘선을 두 배로 넘어간다."""
    from unicodedata import east_asian_width

    from saju.report import life_report

    def columns(text: str) -> int:
        return sum(2 if east_asian_width(ch) in ("W", "F") else 1 for ch in text)

    over = [line for line in life_report(chart, 2027).splitlines() if columns(line) > 70]
    assert not over, f"70칸을 넘는 줄: {over[:3]}"


def test_리포트의_꼭지를_골라_볼_수_있다(chart):
    from saju.report import life_report

    only = life_report(chart, 2027, sections=["토정"])
    assert "■ 2027년 토정비결" in only
    assert "■ 총평" not in only          # 글머리 제목에도 '총평'이 들어가므로 절 표시로 본다
    assert "■ 국가별 외국 인연" not in only


def test_궁합을_붙이면_함께_찍힌다():
    from saju.report import life_report

    one, two = features_of(*CHARTS[0]), features_of(*CHARTS[1])
    out = life_report(one, 2027, sections=["총평"], other=two)
    assert "두 사람의 궁합" in out
    assert one.saju.day_master in out and two.saju.day_master in out


def test_리포트에_빈_자리가_남지_않는다(chart):
    from saju.report import life_report

    out = life_report(chart, 2027)
    assert "None" not in out
    for marker in ("■ 총평", "■ 지나온 대운", "■ 가까이할 것", "■ 멀리할 것",
                   "■ 2027년 운세", "■ 2027년 토정비결", "■ 국가별 외국 인연"):
        assert marker in out, f"{marker} 꼭지가 없습니다"


def test_신년_점수는_대운과_세운을_반씩_본다(chart):
    """세운만 보면 대운이 순풍인 해가 통째로 역풍으로 뒤집혀 읽힌다."""
    year = new_year(chart, 2027)
    assert year.score == pytest.approx((year.luck_score + year.annual_score) / 2)
    lo, hi = sorted((year.luck_score, year.annual_score))
    assert lo <= year.score <= hi
    assert year.luck_ganzhi, "그 해가 걸친 대운의 간지가 비어 있습니다"
    assert year.grade == fortune_grade(year.score)


def test_총평의_살펴볼_자리는_한_영역이_독차지하지_않는다(chart):
    """영역마다 하나씩만 가져온다. 다 담으면 첫 영역이 여섯 자리를 혼자 먹는다."""
    verdict = overall(chart)
    from_domain = [c.label for c in verdict.cautions if " — " in c.label]
    names = [label.split(" — ")[0] for label in from_domain]
    assert len(names) == len(set(names)), f"같은 영역이 여러 번 들어왔습니다: {names}"
