"""토정비결 — 괘를 뽑는 셈.

여기서 검증할 수 있는 것은 셈이지 풀이가 아니다. 상괘 여덟·중괘 여섯·하괘 셋이
제 범위에 드는가, 같은 입력에 같은 괘가 나오는가, 중간값이 결과와 맞는가.
풀이 글은 이 책력이 지은 것이므로 "원문이 아니다"라고 밝히고 있는지만 본다.
"""

from __future__ import annotations

from datetime import date, timedelta

import pytest

from saju.lunar import lunar_months, to_lunar
from saju.tojeong import BRANCH_NUMBER, STEM_NUMBER, TRIGRAMS, tojeong

BIRTHS = [date(1990, 5, 15), date(1972, 11, 3), date(2001, 1, 9),
          date(1958, 7, 21), date(1960, 8, 15), date(2000, 2, 29)]
YEARS = [2026, 2027, 2030]


@pytest.mark.parametrize("birth", BIRTHS, ids=lambda d: d.isoformat())
@pytest.mark.parametrize("year", YEARS)
def test_세_괘가_제_범위에_든다(birth, year):
    h = tojeong(birth, year)
    assert 1 <= h.upper <= 8
    assert 1 <= h.middle <= 6
    assert 1 <= h.lower <= 3
    assert h.number == h.upper * 100 + h.middle * 10 + h.lower
    assert 111 <= h.number <= 863


def test_중간값이_결과와_맞는다():
    """책과 맞대어 볼 수 있도록 남긴 중간값이 실제 셈과 같은가."""
    h = tojeong(date(1990, 5, 15), 2027)
    assert (h.korean_age + h.taese[1]) % 8 % 8 == h.upper % 8
    assert (h.wolgeon[1] + h.month_days) % 6 % 6 == h.middle % 6
    assert (h.iljin[1] + h.lunar.day) % 3 % 3 == h.lower % 3
    assert len(h.workings) == 3
    for line in h.workings:
        assert "나머지" in line


def test_나이는_세는나이다():
    assert tojeong(date(1990, 5, 15), 1990).korean_age == 1
    assert tojeong(date(1990, 12, 31), 2027).korean_age == 38
    assert tojeong(date(1990, 1, 1), 2027).korean_age == 38


def test_음력_생월과_생일을_쓴다():
    h = tojeong(date(1990, 5, 15), 2027)
    assert h.birth_lunar == to_lunar(date(1990, 5, 15))
    assert h.lunar.month == h.birth_lunar.month
    assert h.lunar.year == 2027


def test_같은_입력에_같은_괘():
    for birth in BIRTHS:
        assert tojeong(birth, 2027).number == tojeong(birth, 2027).number


def test_해가_바뀌면_상괘가_한_칸_움직인다():
    """나이가 한 살 늘고 태세수가 바뀌므로 상괘는 해마다 달라진다."""
    birth = date(1990, 5, 15)
    uppers = {tojeong(birth, y).upper for y in range(2020, 2032)}
    assert len(uppers) >= 6, "열두 해에 상괘가 여섯 가지도 안 나옵니다"


def test_윤달에_난_사람이_윤달_없는_해를_본다():
    """1960년 윤6월생. 2027년에는 윤6월이 없으므로 평6월로 본다."""
    birth = date(1960, 8, 15)
    assert to_lunar(birth).is_leap
    assert not any(m.is_leap and m.month == 6 for m in lunar_months(2027))
    h = tojeong(birth, 2027)
    assert h.lunar.month == 6
    assert h.month_days in (29, 30)
    assert 1 <= h.lunar.day <= h.month_days


def test_작은달이면_그믐으로_당긴다():
    """음력 30일에 난 사람이 29일까지인 달을 만나면 29일로 본다."""
    found = False
    for year in range(1980, 2000):
        for month in lunar_months(year):
            if month.days == 30:
                birth = month.start + timedelta(days=29)    # 그 달 30일
                assert to_lunar(birth).day == 30
                h = tojeong(birth, 2027)
                assert h.lunar.day <= h.month_days
                found = True
                break
        if found:
            break
    assert found


def test_괘가_고르게_퍼진다():
    """144괘 가운데 상당수가 실제로 나와야 한다. 한쪽으로 쏠리면 셈이 틀린 것이다.

    한 해만 보면 중괘는 그 해의 음력 생월 열둘에서만 나오므로 여섯 가운데
    하나가 빌 수 있다. 셈의 성질이지 결함이 아니라서, 중괘는 여러 해에 걸쳐
    여섯 가지가 다 나오는지로 본다.
    """
    seen = set()
    day = date(1950, 1, 1)
    while day < date(1990, 1, 1):
        seen.add(tojeong(day, 2027).number)
        day += timedelta(days=11)
    assert len(seen) >= 90, f"144괘 중 {len(seen)}가지밖에 나오지 않았습니다"
    assert {n // 100 for n in seen} == set(range(1, 9))
    assert {n % 10 for n in seen} == set(range(1, 4))
    assert len({n // 10 % 10 for n in seen}) >= 5

    # 묻는 해는 늘 태어난 해 이후여야 한다. 중괘는 월건과 그 달 날수에서만
    # 나오므로, 해를 생년에 붙여 움직여도 보려는 것은 그대로 본다.
    across = {tojeong(date(1950 + i, 1 + i % 12, 1 + i % 27), 1950 + i + i % 9).middle
              for i in range(96)}
    assert across == set(range(1, 7)), f"여러 해에 걸쳐도 중괘가 {sorted(across)}뿐입니다"


def test_다른_판본의_수_배당도_받는다():
    birth, year = date(1990, 5, 15), 2027
    flipped = {k: 11 - v for k, v in STEM_NUMBER.items()}
    base = tojeong(birth, year)
    other = tojeong(birth, year, stem_numbers=flipped)
    assert other.taese[1] != base.taese[1]
    assert 1 <= other.upper <= 8


def test_수_배당표가_온전하다():
    from saju import constants as K
    assert set(STEM_NUMBER) == set(K.STEMS)
    assert set(BRANCH_NUMBER) == set(K.BRANCHES)
    assert all(1 <= v <= 10 for v in STEM_NUMBER.values())
    assert all(1 <= v <= 10 for v in BRANCH_NUMBER.values())
    assert len(TRIGRAMS) == 8


def test_원문이_아님을_밝힌다():
    """지어낸 글을 원문이라 내놓지 않는 것이 이 모듈의 약속이다."""
    h = tojeong(date(1990, 5, 15), 2027)
    assert "원문" in h.note
    assert "아닙니다" in h.note
    assert str(h.number) in h.note
    assert len(h.verse) == 4
    assert all(v.strip() for v in h.verse)


def test_태어나기_전_해는_거절한다():
    """한국 나이가 0 이하가 되면 괘가 음수로 떨어진다. 아예 막는다."""
    born = date(1990, 5, 15)
    with pytest.raises(ValueError, match="태어나기 전"):
        tojeong(born, 1989)
    # 태어난 해는 한국 나이 1세로 셈이 선다.
    assert tojeong(born, 1990).number > 0
