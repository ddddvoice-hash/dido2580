"""공부·두뇌직업 분석 — 여덟 영역 중 처음 두 영역의 조립 지점.

이 모듈은 한때 이 패키지의 전부였다. 능력 축, 학습 스타일, 직업 적합도,
대운 해석, 한국어 산문이 모두 여기 있었고 672줄이었다.

영역이 여덟 개로 늘면서 그 구조가 무너졌다. 같은 지표 계산이 영역마다
반복되고, "공부" 하나에 묶인 전제가 다른 영역의 발목을 잡았다. 그래서

* 지표 계산 → `features.py`
* 영역별 해석 → `domains/` 의 각 모듈
* 시간축(대운·세운·월운 × 사건) → `fortune.py`

로 갈라냈다. 지금 이 모듈에 남은 것은 두 가지뿐이다.

1. **대운의 학업 관점 해석** (`LuckReading`). `fortune.py` 의 사건 시기와는
   다른 물건이다. 저쪽은 "결혼·이혼 같은 사건이 언제 터지는가"를 보고,
   이쪽은 "이 10년이 공부하기 좋은가"를 본다. 사건이 아니라 상태라서
   별도로 둔다.
2. **`Analysis` 조립과 하위 호환**. 기존 보고서·CLI·테스트가 쓰던 이름
   (`AXES`, `CAREERS`, `Career`, `CareerFit`, `analyze`)을 그대로 유지한다.
   구조를 바꾼다고 쓰던 쪽이 깨지면 안 되기 때문이다.
"""

from __future__ import annotations

from dataclasses import dataclass

from . import constants as K
from .features import (
    AXES,
    AXIS_OFFSET,
    ELEMENT_BASELINE,
    GOD_BASELINE,
    GROUP_BASELINE,
    AxisScores,
    Features,
    axis_scores,
    build_features,
)
from .domains.career import CAREERS, Career, CareerFit, _career_fits
from .domains.study import Axis2, StudyProfile, _style_axes, _study_notes
from .pillars import FourPillars, LuckPillar
from .shinsal import ShinsalHit, find_shinsal
from .tenstars import (
    DEFAULT_WEIGHTS,
    ElementProfile,
    TenGodProfile,
    Weights,
    element_profile,
    ten_god_of,
    ten_god_profile,
)

__all__ = [
    "AXES",
    "AXIS_OFFSET",
    "ELEMENT_BASELINE",
    "GOD_BASELINE",
    "GROUP_BASELINE",
    "AxisScores",
    "Axis2",
    "StudyProfile",
    "Career",
    "CAREERS",
    "CareerFit",
    "LuckReading",
    "Analysis",
    "analyze",
]


# --------------------------------------------------------------------------
# 대운으로 보는 학업 시기
# --------------------------------------------------------------------------

@dataclass
class LuckReading:
    """대운 한 구간의 학업 관점 해석."""

    luck: LuckPillar
    score: float
    tags: list[str]
    comment: str

    @property
    def age_range(self) -> str:
        return f"{self.luck.start_age:.0f}~{self.luck.end_age:.0f}세"


_LUCK_WEIGHT = {
    "정인": 1.00, "편인": 0.85,     # 배움이 들어오는 운
    "식신": 0.70, "상관": 0.55,     # 산출·표현이 터지는 운
    "정관": 0.65, "편관": 0.40,     # 규율과 시험의 운
    "비견": 0.15, "겁재": 0.00,     # 경쟁의 운
    "정재": -0.35, "편재": -0.55,   # 관심이 흩어지는 운(재극인)
}

_LUCK_NOTE = {
    "정인": "배움이 순하게 들어오는 시기입니다. 학위·자격·정규 과정에 붙이기 좋습니다.",
    "편인": "한 분야를 깊이 파기 좋은 시기입니다. 비주류·전문 영역에서 성과가 납니다.",
    "식신": "배운 것을 밖으로 꺼내기 좋은 시기입니다. 발표·집필·창작이 잘 풀립니다.",
    "상관": "기존 틀을 깨는 시기입니다. 독창적 성과가 나지만 제도권과 마찰이 생길 수 있습니다.",
    "정관": "규율이 잡히는 시기입니다. 시험·임용처럼 정해진 관문을 통과하기 좋습니다.",
    "편관": "압박이 커지는 시기입니다. 견디면 급성장하지만 소진을 조심해야 합니다.",
    "비견": "또래와 나란히 달리는 시기입니다. 스터디·협업에서 힘을 받습니다.",
    "겁재": "경쟁이 격해지는 시기입니다. 페이스를 남에게 맡기지 마세요.",
    "정재": "현실적인 일에 시간을 뺏기기 쉬운 시기입니다. 공부 시간을 먼저 확보하세요.",
    "편재": "관심이 넓게 흩어지는 시기입니다. 벌여 놓은 것을 줄이는 결단이 필요합니다.",
}


def _luck_readings(saju: FourPillars) -> list[LuckReading]:
    dm = saju.day_master
    readings: list[LuckReading] = []
    for lp in saju.luck_pillars:
        stem_god = ten_god_of(dm, lp.pillar.stem)
        # 지지는 정기(지장간의 대표 글자)로 본다
        main_hidden = max(K.HIDDEN_STEMS[lp.pillar.branch], key=lambda hr: hr[1])[0]
        branch_god = ten_god_of(dm, main_hidden)

        raw = _LUCK_WEIGHT[stem_god] * 0.55 + _LUCK_WEIGHT[branch_god] * 0.45
        score = round(50 + raw * 45, 1)

        tags = sorted({stem_god, branch_god})
        note = _LUCK_NOTE[stem_god]
        if branch_god != stem_god:
            note += " " + _LUCK_NOTE[branch_god]
        readings.append(LuckReading(lp, score, tags, note))
    return readings

# --------------------------------------------------------------------------
# 전체 분석
# --------------------------------------------------------------------------

@dataclass
class Analysis:
    """공부·두뇌직업 분석 결과 한 벌.

    여덟 영역 전체를 보려면 `saju.read()` 나 `domains.all_domains()` 를 쓴다.
    이 클래스는 처음 두 영역(공부·두뇌직업)에 한정된, 기존 보고서용 묶음이다.
    """

    saju: FourPillars
    elements: ElementProfile
    gods: TenGodProfile
    shinsal: list[ShinsalHit]
    study: StudyProfile
    careers: list[CareerFit]
    luck: list[LuckReading]
    features: Features | None = None

    @property
    def axes(self) -> AxisScores:
        return self.study.axes

    def best_study_years(
        self, top: int = 3, max_age: float = 45.0, min_score: float = 55.0
    ) -> list[LuckReading]:
        """학업에 유리한 대운.

        학습 연령대(기본 45세 이전)의 대운 중 실제로 유리한 것만 돌려준다.
        상위 몇 개를 무조건 뽑으면 불리한 시기까지 '유리한 시기'로 올라오므로,
        `min_score` 를 넘는 것만 남긴다. 하나도 없으면 빈 목록이 나온다 —
        그 자체가 "학습 연령대에 뚜렷한 학업운이 없다"는 정보다.
        """
        candidates = [
            r for r in self.luck
            if r.luck.start_age < max_age and r.score >= min_score
        ]
        return sorted(candidates, key=lambda r: -r.score)[:top]

    def hardest_study_years(
        self, top: int = 2, max_age: float = 45.0, max_score: float = 45.0
    ) -> list[LuckReading]:
        """반대로, 학습 연령대 중 공부가 밀리기 쉬운 대운."""
        candidates = [
            r for r in self.luck
            if r.luck.start_age < max_age and r.score <= max_score
        ]
        return sorted(candidates, key=lambda r: r.score)[:top]

    def top_careers(self, n: int = 5) -> list[CareerFit]:
        return self.careers[:n]

    def careers_in(self, field: str) -> list[CareerFit]:
        return [f for f in self.careers if f.career.field == field]


def analyze(saju: FourPillars, weights: Weights = DEFAULT_WEIGHTS) -> Analysis:
    """사주 하나를 받아 공부·직업 분석을 끝까지 수행한다.

    지표는 `build_features` 가 한 번에 뽑고, 여기서는 그것을 공부·직업
    관점으로 조립하기만 한다. 가중치를 바꿔 부르는 경우가 있어 `weights`
    를 그대로 받아 넘긴다.
    """
    if weights is DEFAULT_WEIGHTS:
        f = build_features(saju)
        elements, gods, shinsal, axes = f.elements, f.gods, f.shinsal, f.axes
    else:
        # 가중치를 바꿔 부르는 경우 — 공용 지표를 쓸 수 없으므로 직접 계산한다.
        f = None
        elements = element_profile(saju, weights)
        gods = ten_god_profile(saju, weights)
        shinsal = find_shinsal(saju)
        axes = axis_scores(gods, elements, shinsal)

    strengths, cautions, tips = _study_notes(axes, gods, elements, shinsal)
    study = StudyProfile(
        axes=axes,
        style_axes=_style_axes(axes, gods),
        strengths=strengths,
        cautions=cautions,
        method_tips=tips,
    )

    return Analysis(
        saju=saju,
        elements=elements,
        gods=gods,
        shinsal=shinsal,
        study=study,
        careers=_career_fits(axes),
        luck=_luck_readings(saju),
        features=f,
    )
