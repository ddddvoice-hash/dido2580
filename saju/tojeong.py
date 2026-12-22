"""토정비결(土亭祕訣) — 괘를 뽑는 셈.

사주와는 다른 책이다. 사주가 여덟 글자로 타고난 결을 보는 것이라면,
토정비결은 **그 해 한 해**를 음력 생월·생일과 나이로 뽑은 괘 하나에 맡긴다.
그래서 입력도 다르다. 태어난 시각은 쓰지 않고, 양력이 아니라 음력을 쓴다.

괘 뽑는 법
----------
세 자리 수를 만든다. 상괘(上卦) 여덟, 중괘(中卦) 여섯, 하괘(下卦) 셋이라
8 × 6 × 3 = 144괘가 된다.

* **상괘** = (그 해 태세수 + 나이) ÷ 8 의 나머지, 0이면 8
* **중괘** = (그 해 생월의 월건수 + 그 달의 날수) ÷ 6 의 나머지, 0이면 6
* **하괘** = (그 해 생일의 일진수 + 음력 생일) ÷ 3 의 나머지, 0이면 3

태세수·월건수·일진수는 간지의 천간수와 지지수를 더한 것이다. 나이는 세는나이
(그 해 − 태어난 해 + 1)를 쓴다.

판본 차이
---------
수 배당은 책마다 갈린다. 여기 쓴 것은 가장 널리 도는 하도수(河圖數) 배당이고,
`STEM_NUMBER` · `BRANCH_NUMBER` 를 바꿔 넘기면 다른 표로도 돌릴 수 있다.
계산에 쓴 중간값(태세수·월건수·일진수와 세 나머지)을 결과에 그대로 담아 두었으니,
들고 계신 책과 맞대어 보실 수 있다.

원문에 관하여
-------------
**1800년대 『토정비결』 원문의 한시 구절은 여기 싣지 않았다.** 외워 적으면
틀리고, 틀린 것을 원문이라 내놓는 편이 안 내놓는 것보다 나쁘다. 괘 번호는
전통 방식 그대로 뽑으니, 원문이 필요하면 그 번호로 책을 찾으면 된다.
여기 붙은 풀이는 상괘의 팔괘 상(象)과 중괘·하괘의 결을 엮어 **이 책력이 지은
것**이며, 괘의 뼈대를 따랐을 뿐 원문의 번역이 아니다.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, timedelta

from . import constants as K
from .almanac import day_ganzhi
from .lunar import LunarDate, lunar_months, to_lunar

__all__ = [
    "STEM_NUMBER",
    "BRANCH_NUMBER",
    "TRIGRAMS",
    "Hexa",
    "tojeong",
]

# 하도수(河圖數) 배당 — 토정비결에서 가장 널리 쓰는 표
STEM_NUMBER = {"갑": 3, "을": 8, "병": 7, "정": 2, "무": 5,
               "기": 10, "경": 9, "신": 4, "임": 1, "계": 6}
BRANCH_NUMBER = {"자": 1, "축": 10, "인": 3, "묘": 8, "진": 5, "사": 2,
                 "오": 7, "미": 10, "신": 9, "유": 4, "술": 5, "해": 6}

# 상괘 1~8 — 복희팔괘 차서
TRIGRAMS: list[tuple[str, str, str]] = [
    ("건", "乾", "하늘"), ("태", "兌", "못"), ("리", "離", "불"), ("진", "震", "우레"),
    ("손", "巽", "바람"), ("감", "坎", "물"), ("간", "艮", "산"), ("곤", "坤", "땅"),
]

_UPPER_LINE = [
    "하늘이 열리니 뜻을 크게 세울 때라. 남을 따르기보다 앞에 서는 해다.",
    "못에 물이 고이니 사람이 모이고 말이 오간다. 입으로 얻고 입으로 잃는다.",
    "불이 밝으니 감추어 둔 것이 드러난다. 이름이 나되 말도 함께 난다.",
    "우레가 치니 묵은 것이 흔들린다. 놀랄 일이 있으나 그 끝이 나쁘지 않다.",
    "바람이 드니 멀리까지 닿는다. 오가는 일과 거래에서 길이 열린다.",
    "물이 깊으니 건널 때를 가려야 한다. 서두르면 빠지고 기다리면 건넌다.",
    "산이 멈추어 섰으니 서두르면 다친다. 그칠 줄 아는 것이 이 해의 재주다.",
    "땅이 두터우니 심은 대로 거둔다. 크게 벌지 않아도 새지 않는 해다.",
]
_MIDDLE_LINE = [
    "이른 봄 싹이 트듯 시작은 더디나 끝은 있다.",
    "먼저 막히고 뒤에 트인다. 앞자락을 견디면 뒷자락이 편하다.",
    "안팎이 고르니 큰 기복 없이 한 해가 간다.",
    "먼저 트이고 뒤에 막힌다. 잘될 때 거두어 두어야 한다.",
    "오르내림이 잦다. 한 번에 정하지 말고 두 번 보라.",
    "늦게 이룬다. 서둘러 얻은 것은 오래 머물지 않는다.",
]
_UPPER_ADVICE = [
    "앞에 서되 독단하지 말라. 뜻은 크게 세우고 말은 적게 하라.",
    "사람과 말로 얻는 해이니, 약속한 것은 반드시 글로 남기라.",
    "드러나는 해이니, 감출 것을 먼저 정리해 두라.",
    "놀랄 일에 놀라지 말라. 한 번 흔들린 뒤에 자리가 잡힌다.",
    "멀리 오가는 데 길이 있으니 한곳에 묶이지 말라.",
    "깊은 데는 때를 가려 건너고, 혼자 건너려 하지 말라.",
    "그칠 줄 아는 것이 이 해의 재주다. 못 이룬 것을 억지로 밀지 말라.",
    "심은 대로 거두니, 새로 벌이기보다 하던 것을 두텁게 하라.",
]

_LOWER_LINE = [
    "구하면 얻으나 혼자서는 더디다. 사람을 빌리라.",
    "지키면 온전하고 욕심내면 샌다.",
    "움직이면 이롭다. 머물러 있으면 때를 놓친다.",
]


@dataclass(frozen=True)
class Hexa:
    """토정비결 한 해의 괘."""

    year: int
    lunar: LunarDate            # 그 해에 맞춘 음력 생월·생일
    birth_lunar: LunarDate      # 태어난 날의 음력
    korean_age: int
    upper: int
    middle: int
    lower: int

    taese: tuple[str, int]      # 그 해 태세 간지와 그 수
    wolgeon: tuple[str, int]    # 생월의 월건 간지와 그 수
    iljin: tuple[str, int]      # 생일의 일진 간지와 그 수
    month_days: int             # 그 달의 날수 (큰달 30 / 작은달 29)

    verse: list[str] = field(default_factory=list)
    note: str = ""

    @property
    def number(self) -> int:
        """144괘 가운데 몇 번인가. 상·중·하를 그대로 이어 붙인 세 자리 수."""
        return self.upper * 100 + self.middle * 10 + self.lower

    @property
    def trigram(self) -> str:
        name, hanja, image = TRIGRAMS[self.upper - 1]
        return f"{name}({hanja}) — {image}"

    @property
    def workings(self) -> list[str]:
        """계산에 쓴 중간값. 들고 있는 책과 맞대어 볼 수 있게 남긴다."""
        return [
            f"나이 {self.korean_age}세(세는나이) + 태세 {self.taese[0]} "
            f"{self.taese[1]} = {self.korean_age + self.taese[1]} → 8로 나눈 나머지 "
            f"{self.upper} (상괘)",
            f"월건 {self.wolgeon[0]} {self.wolgeon[1]} + 그 달 날수 {self.month_days} "
            f"= {self.wolgeon[1] + self.month_days} → 6으로 나눈 나머지 "
            f"{self.middle} (중괘)",
            f"일진 {self.iljin[0]} {self.iljin[1]} + 음력 생일 {self.lunar.day} "
            f"= {self.iljin[1] + self.lunar.day} → 3으로 나눈 나머지 "
            f"{self.lower} (하괘)",
        ]

    def __str__(self) -> str:  # pragma: no cover - 표시용
        return f"{self.year}년 제{self.number}괘 {self.trigram}"


def _ganzhi_number(ganzhi: str, stems: dict, branches: dict) -> int:
    return stems[ganzhi[0]] + branches[ganzhi[1]]


def _year_ganzhi(year: int) -> str:
    return K.STEMS[(year - 4) % 10] + K.BRANCHES[(year - 4) % 12]


def _lunar_month_ganzhi(year: int, month: int) -> str:
    """음력 n월의 월건. 정월이 인월(寅月)이다."""
    year_stem = (year - 4) % 10
    branch = (month + 1) % 12                     # 1월 → 인
    stem = (year_stem * 2 + 2 + (month - 1)) % 10  # 년상기월법
    return K.STEMS[stem] + K.BRANCHES[branch]


def _same_month_in(year: int, month: int, prefer_leap: bool) -> tuple[date, int]:
    """그 해의 같은 음력 달. 초하루의 양력 날짜와 그 달의 날수를 돌려준다."""
    months = lunar_months(year)
    same = [m for m in months if m.month == month]
    if not same:                                   # pragma: no cover - 1~12월은 늘 있다
        raise ValueError(f"음력 {year}년 {month}월을 찾지 못했습니다")
    chosen = next((m for m in same if m.is_leap), same[0]) if prefer_leap else same[0]
    return chosen.start, chosen.days


def tojeong(
    birth: date,
    year: int,
    stem_numbers: dict[str, int] | None = None,
    branch_numbers: dict[str, int] | None = None,
) -> Hexa:
    """`birth` 에 태어난 사람의 `year` 년 토정비결 괘.

    Args:
        birth: 양력 생년월일. 시각은 쓰지 않는다.
        year: 보려는 해 (양력 기준 연도).
        stem_numbers / branch_numbers: 다른 판본의 수 배당을 쓸 때.
    """
    stems = stem_numbers or STEM_NUMBER
    branches = branch_numbers or BRANCH_NUMBER

    if year < birth.year:
        raise ValueError(f"{year}년은 태어나기 전입니다 (출생 {birth.year}년)")

    birth_lunar = to_lunar(birth)
    korean_age = year - birth.year + 1

    taese_gz = _year_ganzhi(year)
    taese = (taese_gz, _ganzhi_number(taese_gz, stems, branches))

    month_start, month_days = _same_month_in(year, birth_lunar.month, birth_lunar.is_leap)
    wolgeon_gz = _lunar_month_ganzhi(year, birth_lunar.month)
    wolgeon = (wolgeon_gz, _ganzhi_number(wolgeon_gz, stems, branches))

    # 그 해의 같은 음력 날. 그 달이 작은달이라 30일이 없으면 그믐으로 당긴다.
    # 윤달에 난 사람이 윤달 없는 해를 볼 때는 `_same_month_in` 이 같은 번호의
    # 평달을 골라 주므로, 초하루에서 날짜를 세는 것으로 늘 맞는다.
    day_in_month = min(birth_lunar.day, month_days)
    solar_day = month_start + timedelta(days=day_in_month - 1)
    iljin_gz = day_ganzhi(solar_day)
    iljin = (iljin_gz, _ganzhi_number(iljin_gz, stems, branches))

    upper = (korean_age + taese[1]) % 8 or 8
    middle = (wolgeon[1] + month_days) % 6 or 6
    lower = (iljin[1] + day_in_month) % 3 or 3

    this_lunar = LunarDate(year=year, month=birth_lunar.month, day=day_in_month,
                           is_leap=birth_lunar.is_leap, is_long_month=month_days == 30)
    _, _, image = TRIGRAMS[upper - 1]
    verse = [
        _UPPER_LINE[upper - 1],
        _MIDDLE_LINE[middle - 1],
        _LOWER_LINE[lower - 1],
        f"{image}의 상(象)이다. {_UPPER_ADVICE[upper - 1]}",
    ]
    note = (
        "괘를 뽑는 셈은 전통 방식 그대로이고, 위 네 줄은 상괘의 팔괘 상과 "
        "중괘·하괘의 결을 엮어 이 책력이 지은 글입니다. 1800년대 『토정비결』 "
        "원문의 한시 구절이 아닙니다. 원문은 제"
        f"{upper * 100 + middle * 10 + lower}괘로 찾으시면 됩니다."
    )
    return Hexa(
        year=year, lunar=this_lunar, birth_lunar=birth_lunar, korean_age=korean_age,
        upper=upper, middle=middle, lower=lower,
        taese=taese, wolgeon=wolgeon, iljin=iljin, month_days=month_days,
        verse=verse, note=note,
    )
