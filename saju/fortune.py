"""운세(運勢) — 시간축. 대운·세운·월운과 '언제' 질문을 다룬다.

원국은 타고난 조건이고, 운은 그 조건이 시간 위에서 어떻게 건드려지는가다.
결혼 시기·이혼 시기·합격 시기·재물 시기는 모두 같은 질문의 변주다.
**"어느 구간에서 그 영역의 핵심 글자가 움직이는가."**

그래서 영역마다 따로 시기 계산을 짜지 않고, 엔진 하나에 영역별 '신호표'를
꽂는 구조로 만들었다. 결혼 시기는 배우자성이 들어오고 배우자궁이 합을 이루는
구간을 찾는 일이고, 이혼 시기는 배우자궁이 충·형을 맞는 구간을 찾는 일이다.
움직이는 글자만 다를 뿐 계산은 같다.

세 가지 운
----------
**대운(大運)** 10년 단위. 큰 흐름과 환경이 바뀐다. 가장 무겁게 본다.
**세운(歲運)** 1년 단위. 그 해에 실제로 벌어지는 일. 사건의 시점은 여기서 본다.
**월운(月運)** 한 달 단위. 세부 조절.

통변에서는 대운이 판을 깔고 세운이 방아쇠를 당긴다고 본다. 그래서 시기 판정은
대운 점수와 세운 점수를 함께 곱해 보는 쪽이 한쪽만 보는 것보다 낫다.
"""

from __future__ import annotations

from dataclasses import dataclass, field

from . import constants as K
from .features import Features
from .korean import josa
from .pillars import Pillar
from .relations import (
    BRANCH_CLASH,
    BRANCH_HARM,
    BRANCH_RESENT,
    BRANCH_SIX_COMBO,
    BRANCH_TRIAD,
    MUTUAL_PUNISH,
    SELF_PUNISH,
    TRIAD_CARDINAL,
)
from .tenstars import ten_god_of

__all__ = [
    "RELATION_HANJA",
    "relation_label",
    "branch_relation",
    "Period",
    "EventSignal",
    "TimingHit",
    "SIGNALS",
    "luck_periods",
    "annual_periods",
    "monthly_periods",
    "period_score",
    "event_timing",
]


def _year_ganzhi(year: int) -> tuple[int, int]:
    """사주 연도의 천간·지지 인덱스."""
    return (year - 4) % 10, (year - 4) % 12


RELATION_HANJA = {
    "충": "충(沖)", "합": "합(合)", "형": "형(刑)",
    "해": "해(害)", "파": "파(破)", "원진": "원진(怨嗔)",
}
"""관계 이름을 표시할 때 쓰는 한자 병기.

'해'와 '파'는 지지 이름(亥·巳)과 글자가 겹쳐, 한글만 찍으면 '일지 해'가
'일지가 해(亥)'로 읽힌다. 실제로 그렇게 읽히는 출력을 보고 고친 자리다.
"""


def relation_label(relation: str | None) -> str:
    """관계 이름을 사람이 읽을 형태로. None 이면 빈 문자열."""
    if not relation:
        return ""
    return RELATION_HANJA.get(relation, relation)


def branch_relation(a: str, b: str) -> str | None:
    """두 지지 사이의 관계를 한 단어로. 가장 센 것 하나만 돌려준다.

    여럿이 겹치면 센 것 하나만 쓴다. 충과 합이 동시에 걸리는 자리를 둘 다
    적으면 읽는 쪽이 판단할 수 없기 때문이다.
    """
    pair = frozenset((a, b))
    if a == b and a in SELF_PUNISH:
        return "형"
    if len(pair) == 2:
        if pair in BRANCH_CLASH:
            return "충"
        if pair in MUTUAL_PUNISH:
            return "형"
        if pair in BRANCH_SIX_COMBO:
            return "합"
        for triad in BRANCH_TRIAD:
            if pair < triad and TRIAD_CARDINAL[triad] in pair:
                return "합"
        if pair in BRANCH_HARM:
            return "해"
        if pair in BRANCH_RESENT:
            return "원진"
    return None


# --------------------------------------------------------------------------
# 운의 한 구간
# --------------------------------------------------------------------------

@dataclass(frozen=True)
class Period:
    """운의 한 구간 — 대운 10년, 세운 1년, 월운 한 달."""

    kind: str               # 대운 / 세운 / 월운
    label: str              # "27~37세", "2026년", "2026-03"
    pillar: Pillar
    stem_god: str
    branch_god: str
    day_branch_relation: str | None   # 배우자궁(일지)과의 관계
    month_branch_relation: str | None  # 월지(사회궁)와의 관계
    is_dohwa: bool
    is_yeokma: bool
    start_age: float | None = None
    year: int | None = None

    @property
    def ganzhi(self) -> str:
        return self.pillar.ganzhi

    def __str__(self) -> str:  # pragma: no cover - 표시용
        return f"{self.label} {self.ganzhi}"


def _make_period(
    features: Features, kind: str, label: str, pillar: Pillar,
    start_age: float | None = None, year: int | None = None,
) -> Period:
    saju = features.saju
    dm = saju.day_master
    main_hidden = max(K.HIDDEN_STEMS[pillar.branch], key=lambda hr: hr[1])[0]

    # 원국의 삼합국을 기준으로 도화·역마를 본다
    dohwa = yeokma = False
    for base in (saju.year.branch, saju.day.branch):
        for triad in BRANCH_TRIAD:
            if base in triad:
                if pillar.branch == TRIAD_CARDINAL[triad]:
                    dohwa = True
                idx = {"인": "신", "사": "해", "신": "인", "해": "사"}
                生 = next((b for b in triad if b in idx), None)
                if 生 and pillar.branch == idx[生]:
                    yeokma = True

    return Period(
        kind=kind,
        label=label,
        pillar=pillar,
        stem_god=ten_god_of(dm, pillar.stem),
        branch_god=ten_god_of(dm, main_hidden),
        day_branch_relation=branch_relation(pillar.branch, saju.day.branch),
        month_branch_relation=branch_relation(pillar.branch, saju.month.branch),
        is_dohwa=dohwa,
        is_yeokma=yeokma,
        start_age=start_age,
        year=year,
    )


def luck_periods(features: Features) -> list[Period]:
    """대운 — 원국에 이미 계산돼 있는 것을 구간으로 바꾼다."""
    return [
        _make_period(features, "대운",
                     f"{lp.start_age:.0f}~{lp.end_age:.0f}세", lp.pillar,
                     start_age=lp.start_age)
        for lp in features.saju.luck_pillars
    ]


def annual_periods(features: Features, start_year: int, count: int = 20) -> list[Period]:
    """세운 — 해마다의 간지."""
    out = []
    for y in range(start_year, start_year + count):
        si, bi = _year_ganzhi(y)
        out.append(_make_period(features, "세운", f"{y}년",
                                Pillar("세운", si, bi), year=y))
    return out


def monthly_periods(features: Features, year: int) -> list[Period]:
    """월운 — 한 해 열두 달의 간지. 절기 기준이라 양력 달과 꼭 맞지는 않는다."""
    ys, _ = _year_ganzhi(year)
    out = []
    for order in range(12):                    # 0 = 인월
        stem = (ys * 2 + 2 + order) % 10
        branch = (order + 2) % 12
        label = f"{year}년 {K.BRANCHES[branch]}월"
        out.append(_make_period(features, "월운", label, Pillar("월운", stem, branch)))
    return out


# --------------------------------------------------------------------------
# 사건 신호표
# --------------------------------------------------------------------------

@dataclass(frozen=True)
class EventSignal:
    """'이런 일이 일어나기 쉬운 구간'을 정의하는 신호표.

    영역 모듈이 이걸 하나 꽂으면 시기 계산이 된다.
    """

    name: str
    god_weights: dict[str, float] = field(default_factory=dict)
    clash_day: float = 0.0        # 운이 배우자궁을 충하면
    combine_day: float = 0.0      # 합하면
    punish_day: float = 0.0       # 형하면
    harm_day: float = 0.0
    clash_month: float = 0.0      # 사회궁(월지)을 충하면
    dohwa: float = 0.0
    yeokma: float = 0.0
    description: str = ""


# 영역별 신호표. 숫자는 가중치이고 합이 1일 필요는 없다.
SIGNALS: dict[str, EventSignal] = {
    "결혼": EventSignal(
        "결혼",
        god_weights={"정재": 1.0, "정관": 1.0, "편재": 0.5, "편관": 0.5,
                     "식신": 0.3, "정인": 0.2, "비견": -0.3, "겁재": -0.5,
                     "상관": -0.4},
        combine_day=1.0, dohwa=0.6, clash_day=-0.2,
        description="배우자성이 들어오고 배우자궁이 합을 이루는 구간",
    ),
    "이혼": EventSignal(
        "이혼",
        god_weights={"겁재": 0.9, "비견": 0.5, "상관": 0.9, "편관": 0.6,
                     "편재": 0.4, "정인": -0.4, "정관": -0.3, "정재": -0.3},
        clash_day=1.2, punish_day=1.0, harm_day=0.5, clash_month=0.3,
        description="배우자궁이 충·형을 맞고 비겁·상관이 왕해지는 구간",
    ),
    "재혼": EventSignal(
        "재혼",
        god_weights={"편재": 0.9, "편관": 0.9, "정재": 0.5, "정관": 0.5,
                     "식신": 0.3, "편인": 0.2},
        combine_day=0.9, clash_day=-0.6, punish_day=-0.4, dohwa=0.5, yeokma=0.4,
        description="배우자궁이 다시 합을 맺고 편재·편관이 들어오는 구간",
    ),
    "연애": EventSignal(
        "연애",
        god_weights={"편재": 0.9, "편관": 0.8, "상관": 0.7, "정재": 0.6,
                     "정관": 0.5, "식신": 0.4},
        combine_day=0.7, clash_day=-0.3, dohwa=1.0,
        description="도화가 동하고 재성·관성이 들어오는 구간",
    ),
    "자식": EventSignal(
        "자식",
        god_weights={"식신": 1.0, "상관": 0.6, "정관": 0.9, "편관": 0.5,
                     "정인": 0.3, "편인": -0.5},
        combine_day=0.4,
        description="자식성이 왕해지고 시주가 움직이는 구간",
    ),
    "진학": EventSignal(
        "진학",
        god_weights={"정인": 1.0, "편인": 0.8, "정관": 0.7, "식신": 0.5,
                     "상관": 0.3, "정재": -0.5, "편재": -0.7},
        description="인성이 들어와 배움이 순해지고 관성이 관문을 열어 주는 구간",
    ),
    "재물": EventSignal(
        "재물",
        god_weights={"정재": 1.0, "편재": 0.9, "식신": 0.7, "상관": 0.4,
                     "겁재": -0.9, "비견": -0.4},
        description="식상이 재성을 생하고 비겁이 덜 건드리는 구간",
    ),
    "출세": EventSignal(
        "출세",
        god_weights={"정관": 1.0, "편관": 0.7, "정인": 0.8, "편인": 0.4,
                     "상관": -0.8, "겁재": -0.3},
        clash_month=0.3, yeokma=0.2,
        description="관성이 들어오고 인성이 받쳐 관인상생이 이루어지는 구간",
    ),
}


def period_score(features: Features, period: Period, signal: EventSignal) -> float:
    """한 구간이 그 사건과 얼마나 맞물리는지 0~100으로 매긴다.

    천간과 지지를 55:45로 본다. 천간은 드러난 일, 지지는 실제 바탕이라
    보통 지지를 더 무겁게 보지만, 사건의 '계기'는 천간에서 먼저 나타난다.
    """
    gw = signal.god_weights
    raw = gw.get(period.stem_god, 0.0) * 0.55 + gw.get(period.branch_god, 0.0) * 0.45

    if period.day_branch_relation == "충":
        raw += signal.clash_day
    elif period.day_branch_relation == "합":
        raw += signal.combine_day
    elif period.day_branch_relation == "형":
        raw += signal.punish_day
    elif period.day_branch_relation in ("해", "원진"):
        raw += signal.harm_day
    if period.month_branch_relation == "충":
        raw += signal.clash_month
    if period.is_dohwa:
        raw += signal.dohwa
    if period.is_yeokma:
        raw += signal.yeokma

    return round(max(0.0, min(100.0, 50 + raw * 20)), 1)


@dataclass(frozen=True)
class TimingHit:
    """사건이 일어나기 쉬운 한 시점."""

    event: str
    year: int
    year_label: str
    annual: Period
    luck: Period | None
    score: float
    reasons: list[str]

    @property
    def grade(self) -> str:
        """점수를 말로 옮긴다.

        사건의 시기는 본래 확정할 수 없다. 숫자를 그대로 보여 주면 93점이
        '거의 확실'처럼 읽히므로, 신호의 세기로만 말한다.
        """
        if self.score >= 72:
            return "신호 강함"
        if self.score >= 64:
            return "신호 뚜렷"
        return "신호 있음"

    def __str__(self) -> str:  # pragma: no cover - 표시용
        return f"{self.year_label} {self.annual.ganzhi} ({self.grade})"



# 일지(日支)는 영역에 따라 부르는 이름이 다르다. 결혼·애정에서는 배우자궁이지만
# 재물·출세에서는 그냥 '나의 자리'다. 전부 배우자궁이라 부르면 틀린 말이 된다.
# 이름 끝에 괄호를 두면 josa() 가 받침을 판별하지 못해 "자리)을" 처럼 찍힌다.
# 실제 출력을 보고 괄호를 뺀 자리다.
_DAY_PALACE_NAME = {
    "결혼": "배우자궁", "이혼": "배우자궁", "재혼": "배우자궁", "연애": "배우자궁",
    "자식": "가정의 자리",
}


def _day_palace_name(event: str) -> str:
    """일지를 그 사건의 관점에서 뭐라 부를지.

    같은 일지라도 결혼에서는 배우자궁이고 재물·출세에서는 그냥 나의 자리다.
    전부 배우자궁이라 부르면 재물운 설명에 배우자가 등장하는 일이 생긴다.
    """
    return _DAY_PALACE_NAME.get(event, "나의 자리")


def event_timing(
    features: Features,
    event: str,
    from_year: int,
    to_year: int,
    top: int = 5,
    min_score: float = 58.0,
) -> list[TimingHit]:
    """어느 해에 그 사건이 일어나기 쉬운지 추려 본다.

    대운이 판을 깔고 세운이 방아쇠를 당긴다. 처음에는 대운을 7할로 보았는데,
    그러면 좋은 대운 10년이 통째로 높은 점수를 받아 그 안에서 어느 해인지
    가려내지 못했다. 사건이 실제로 일어나는 해는 세운이 정하므로 5:5로 둔다.

    `min_score` 를 넘는 해만 돌려주므로, 결과가 비면 "그 구간에는 뚜렷한
    신호가 없다"는 뜻이다. 그 자체가 정보다.
    """
    signal = SIGNALS[event]
    saju = features.saju
    birth_year = saju.time_info.wall.year
    lucks = luck_periods(features)

    def luck_for(year: int) -> Period | None:
        age = year - birth_year
        for lp in lucks:
            if lp.start_age is not None and lp.start_age <= age < lp.start_age + 10:
                return lp
        return None

    hits: list[TimingHit] = []
    for annual in annual_periods(features, from_year, to_year - from_year + 1):
        luck = luck_for(annual.year)
        a_score = period_score(features, annual, signal)
        l_score = period_score(features, luck, signal) if luck else 50.0
        combined = round(l_score * 0.5 + a_score * 0.5, 1)

        reasons = []
        if luck:
            reasons.append(f"대운 {luck.label} {luck.ganzhi}({luck.stem_god}/{luck.branch_god})")
        reasons.append(f"세운 {annual.ganzhi}({annual.stem_god}/{annual.branch_god})")
        if annual.day_branch_relation:
            reasons.append(
                f"세운이 {josa(_day_palace_name(signal.name), '을')} "
                f"{relation_label(annual.day_branch_relation)}"
            )
        if luck and luck.day_branch_relation:
            reasons.append(
                f"대운이 {josa(_day_palace_name(signal.name), '을')} "
                f"{relation_label(luck.day_branch_relation)}"
            )
        if annual.is_dohwa:
            reasons.append("도화가 동함")
        if annual.is_yeokma:
            reasons.append("역마가 동함")

        if combined >= min_score:
            hits.append(TimingHit(event, annual.year, annual.label, annual,
                                  luck, combined, reasons))

    return sorted(hits, key=lambda h: -h.score)[:top]
