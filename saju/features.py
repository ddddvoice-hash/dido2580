"""공용 지표 — 원국 하나에서 모든 영역이 함께 쓰는 재료를 뽑는다.

영역이 여덟 개로 늘면서 생긴 문제가 있었다. 공부·진학·재물·애정·결혼·자식·
직업운이 저마다 십성과 오행을 다시 계산하면 같은 일을 여덟 번 하고, 더 나쁘게는
영역마다 조금씩 다른 값을 쓰게 된다. 그래서 계산은 여기서 **한 번만** 하고,
영역 모듈은 그 결과를 읽기만 한다.

여기서 뽑는 것

* `elements` / `gods`  — 오행 세력과 십성 분포 (tenstars 에서)
* `shinsal`            — 신살 전부 (영역별 필터는 각 모듈이)
* `relations`          — 합·충·형·해·파·원진 (relations 에서)
* `palaces`            — 궁위(宮位). 네 기둥이 각각 인생의 어느 자리인가
* `axes`               — 열한 개 능력 축 (0~100, 50이 평균)
* `spouse` / `child`   — 배우자성·자식성이 무엇이고 어디에 있는가

궁위와 배우자성은 공부 영역에는 필요 없지만 관계 영역에는 없으면 아무것도
못 한다. 배우자궁(일지)이 충을 맞는지, 배우자성이 아예 없는지가 그 영역
해석의 출발점이기 때문이다.
"""

from __future__ import annotations

from dataclasses import dataclass

from . import constants as K
from .pillars import FourPillars
from .relations import RelationSet, find_relations
from .shinsal import ShinsalHit, find_shinsal, void_branches
from .tenstars import (
    DEFAULT_WEIGHTS,
    ElementProfile,
    TenGodProfile,
    Weights,
    element_profile,
    ten_god_of,
    ten_god_profile,
    twelve_stage,
)

__all__ = [
    "AXES",
    "AXIS_OFFSET",
    "ELEMENT_BASELINE",
    "GROUP_BASELINE",
    "GOD_BASELINE",
    "MAX_SHINSAL_BONUS",
    "AxisScores",
    "Palace",
    "YinYang",
    "StarInfo",
    "Features",
    "index_of",
    "axis_scores",
    "build_features",
]


# --------------------------------------------------------------------------
# 능력 축
# --------------------------------------------------------------------------

AXES: dict[str, str] = {
    "흡수력": "새 개념을 받아들이고 암기해 체계로 쌓는 힘",
    "표현력": "이해한 것을 말과 글로 내보내는 힘",
    "논리력": "구조를 세우고 따져서 결론까지 밀고 가는 힘",
    "창의력": "기존 틀을 의심하고 다르게 엮어 보는 힘",
    "정밀성": "숫자와 디테일을 틀리지 않고 끝까지 챙기는 힘",
    "몰입력": "한 주제에 오래 잠겨 파고드는 힘",
    "지구력": "매일 같은 분량을 흔들림 없이 끌고 가는 힘",
    "경쟁력": "겨루는 상황에서 오히려 올라가는 힘",
    "실행력": "마감과 압박을 결과로 바꾸는 힘",
    "소통력": "사람을 읽고 설득하며 함께 굴리는 힘",
    "직관력": "근거가 다 모이기 전에 방향을 감지하는 힘",
}

MAX_SHINSAL_BONUS = 18.0
"""신살이 한 능력 축에 더할 수 있는 최대 점수."""

# 오행별 평균 세력 — 1940~2038년 무작위 사주 3000개를 돌려 실측한 값이다.
# 토(土)가 유독 높은 것은 진·술·축·미 네 지지가 모두 토인 데다 다른 지지의
# 지장간에도 무·기가 자주 섞여 들어가기 때문이다.
ELEMENT_BASELINE: dict[str, float] = {
    "목": 18.25, "화": 17.62, "토": 26.98, "금": 19.30, "수": 17.86,
}
GROUP_BASELINE = 20.0
GOD_BASELINE = 10.0

# 축별 보정값 — 무작위 표본의 중앙값이 50이 되도록 평행이동시킨다.
# `tools/calibrate.py` 로 다시 뽑을 수 있다.
AXIS_OFFSET: dict[str, float] = {
    "흡수력": 0.9, "표현력": 2.8, "논리력": 2.3, "창의력": 6.8,
    "정밀성": 5.9, "몰입력": -0.8, "지구력": 5.0, "경쟁력": 2.9,
    "실행력": 0.4, "소통력": 0.9, "직관력": -0.4,
}


def index_of(percent: float, average: float) -> float:
    """비율을 '50이 평균'인 지수로 바꾼다."""
    if average <= 0:
        return 50.0
    return round(min(100.0, percent / average * 50.0), 1)


@dataclass
class AxisScores:
    """열한 개 능력 축의 점수."""

    scores: dict[str, float]

    def __getitem__(self, key: str) -> float:
        return self.scores[key]

    def get(self, key: str, default: float = 50.0) -> float:
        return self.scores.get(key, default)

    def top(self, n: int = 3) -> list[tuple[str, float]]:
        return sorted(self.scores.items(), key=lambda kv: -kv[1])[:n]

    def bottom(self, n: int = 3) -> list[tuple[str, float]]:
        return sorted(self.scores.items(), key=lambda kv: kv[1])[:n]

    def bar(self, axis: str, width: int = 20) -> str:
        filled = round(self.scores[axis] / 100 * width)
        return "█" * filled + "·" * (width - filled)


_SHINSAL_AXIS_BONUS = {
    "문창귀인": [("표현력", 8), ("흡수력", 5)],
    "학당귀인": [("흡수력", 8), ("지구력", 4)],
    "문곡귀인": [("논리력", 5), ("몰입력", 4)],
    "천을귀인": [("소통력", 5)],
    "화개": [("몰입력", 6), ("직관력", 4)],
    "역마": [("실행력", 5), ("소통력", 3)],
    "양인": [("경쟁력", 8), ("실행력", 5)],
    "괴강": [("몰입력", 5), ("경쟁력", 6)],
    "천문성": [("직관력", 8)],
    "귀문관살": [("직관력", 6)],
}


def axis_scores(
    gods: TenGodProfile, elements: ElementProfile, shinsal: list[ShinsalHit]
) -> AxisScores:
    """십성·오행·신살을 능력 축으로 환산한다."""
    g = {n: index_of(p, GROUP_BASELINE) for n, p in gods.group_percent.items()}
    e = {n: index_of(p, ELEMENT_BASELINE[n]) for n, p in elements.percent.items()}
    total_god = sum(gods.scores.values()) or 1.0
    s = {n: index_of(v / total_god * 100, GOD_BASELINE) for n, v in gods.scores.items()}

    bonus: dict[str, float] = {axis: 0.0 for axis in AXES}
    for hit in shinsal:
        mult = 2.0 if hit.is_prominent else 1.0
        for axis, pts in _SHINSAL_AXIS_BONUS.get(hit.name, []):
            bonus[axis] += pts * mult
    bonus = {a: min(v, MAX_SHINSAL_BONUS) for a, v in bonus.items()}

    raw = {
        "흡수력": 0.70 * g["인성"] + 0.30 * e["수"],
        "표현력": 0.60 * g["식상"] + 0.20 * e["화"] + 0.20 * e["목"],
        "논리력": 0.40 * e["금"] + 0.30 * e["수"] + 0.30 * s["정관"],
        "창의력": 0.45 * s["상관"] + 0.30 * s["편인"] + 0.25 * e["화"],
        "정밀성": 0.45 * s["정재"] + 0.35 * e["금"] + 0.20 * s["정관"],
        "몰입력": 0.50 * s["편인"] + 0.30 * e["토"] + 0.20 * g["인성"],
        "지구력": 0.40 * s["정관"] + 0.30 * e["토"] + 0.30 * s["정인"],
        "경쟁력": 0.60 * g["비겁"] + 0.40 * s["편관"],
        "실행력": 0.40 * s["편관"] + 0.30 * g["비겁"] + 0.30 * g["재성"],
        "소통력": 0.50 * s["식신"] + 0.30 * g["재성"] + 0.20 * s["정관"],
        "직관력": 0.50 * s["편인"] + 0.30 * e["수"] + 0.20 * e["화"],
    }
    return AxisScores(
        {k: round(max(0.0, min(100.0, v + bonus[k] + AXIS_OFFSET[k])), 1)
         for k, v in raw.items()}
    )


# --------------------------------------------------------------------------
# 궁위(宮位)
# --------------------------------------------------------------------------

@dataclass(frozen=True)
class Palace:
    """기둥 하나가 가리키는 인생의 자리."""

    label: str            # 연주·월주·일주·시주
    stands_for: str       # 조상/부모/배우자/자식
    age_range: str
    stem_god: str | None  # 천간의 십성 (일간은 '나'라 없음)
    branch_god: str       # 지지 정기의 십성
    stage: str            # 일간이 그 지지에서 갖는 십이운성
    is_void: bool         # 공망 여부

    def __str__(self) -> str:  # pragma: no cover - 표시용
        return f"{self.label}({self.stands_for})"


_PALACE_MEANING = {
    "연주": ("조상·초년", "0~15세"),
    "월주": ("부모·형제·사회", "16~30세"),
    "일주": ("나·배우자", "31~45세"),
    "시주": ("자식·말년", "46세~"),
}


@dataclass(frozen=True)
class YinYang:
    """음양(陰陽)의 균형.

    오행이 '무엇이' 있는가를 본다면, 음양은 그것이 '어떻게' 쓰이는가를 본다.
    양은 뻗고 드러내며, 음은 거두고 안으로 쌓는다. 한쪽으로 심하게 치우치면
    같은 오행을 가져도 쓰는 방식이 달라진다.
    """

    yang: float
    yin: float

    @property
    def total(self) -> float:
        return self.yang + self.yin or 1.0

    @property
    def yang_percent(self) -> float:
        return round(self.yang / self.total * 100, 1)

    @property
    def label(self) -> str:
        p = self.yang_percent
        if p >= 80:
            return "극양"
        if p >= 62:
            return "양 우세"
        if p > 38:
            return "음양 균형"
        if p > 20:
            return "음 우세"
        return "극음"

    @property
    def note(self) -> str:
        p = self.yang_percent
        if p >= 62:
            return ("드러내고 밀고 나가는 힘이 앞섭니다. 시작은 빠르나 "
                    "마무리와 축적에서 손해를 보기 쉽습니다.")
        if p > 38:
            return "뻗는 힘과 거두는 힘이 고르게 섞여 있습니다."
        return ("안으로 쌓고 버티는 힘이 앞섭니다. 깊이는 있으나 "
                "드러내고 기회를 잡는 데서 늦기 쉽습니다.")


@dataclass(frozen=True)
class StarInfo:
    """배우자성·자식성처럼 '그 영역을 대표하는 십성'에 대한 정보."""

    kind: str                  # 배우자성 / 자식성
    primary: str               # 정재·정관·식신 …
    secondary: str             # 편재·편관·상관 …
    score: float               # 그 십성 그룹의 세력 (%)
    positions: list[str]       # 원국에서 발견된 자리
    palace: str                # 그 영역의 궁 (일지 / 시지)

    @property
    def is_absent(self) -> bool:
        """원국에 드러나지 않았는지. 없으면 '인연을 스스로 만들어야 한다'고 본다."""
        return self.score < 8.0

    @property
    def is_excessive(self) -> bool:
        """지나치게 많은지. 많으면 오히려 복잡해진다고 본다."""
        return self.score > 35.0


# --------------------------------------------------------------------------
# 묶음
# --------------------------------------------------------------------------

@dataclass
class Features:
    """원국 하나에서 뽑은 공용 지표 전부."""

    saju: FourPillars
    elements: ElementProfile
    gods: TenGodProfile
    shinsal: list[ShinsalHit]
    relations: RelationSet
    palaces: dict[str, Palace]
    axes: AxisScores
    yinyang: YinYang
    spouse: StarInfo
    child: StarInfo
    void: tuple[str, str]

    # --- 영역 모듈이 자주 묻는 것들 ---

    def shinsal_in(self, category: str) -> list[ShinsalHit]:
        return [h for h in self.shinsal if h.in_category(category)]

    def has_shinsal(self, name: str) -> bool:
        return any(h.name == name for h in self.shinsal)

    def shinsal_prominent(self, name: str) -> bool:
        return any(h.name == name and h.is_prominent for h in self.shinsal)

    def group(self, name: str) -> float:
        """십성 그룹 비율(%)."""
        return self.gods.group_percent.get(name, 0.0)

    def god(self, name: str) -> float:
        """개별 십성 비율(%)."""
        total = sum(self.gods.scores.values()) or 1.0
        return round(self.gods.scores.get(name, 0.0) / total * 100, 2)

    @property
    def day_branch_clashed(self) -> bool:
        """배우자궁이 충을 맞았는지."""
        return any(r.involves_day_branch for r in self.relations.of_kind("충"))

    @property
    def day_branch_combined(self) -> bool:
        """배우자궁이 합을 이루었는지."""
        return any(r.involves_day_branch for r in self.relations.of_kind("합"))

    @property
    def day_branch_punished(self) -> bool:
        return any(r.involves_day_branch for r in self.relations.of_kind("형"))


def _star_for(saju: FourPillars, gods: TenGodProfile, kind: str) -> StarInfo:
    """배우자성·자식성을 성별에 맞춰 정한다.

    남자의 배우자는 재성(정재=본처), 여자의 배우자는 관성(정관=남편)으로 본다.
    자식은 남자가 관성, 여자가 식상이다. 전통 명리의 배정을 그대로 옮긴 것이고,
    오늘의 가족 형태를 설명하는 규칙은 아니다.
    """
    if kind == "배우자성":
        group = "재성" if saju.is_male else "관성"
        primary, secondary = ("정재", "편재") if saju.is_male else ("정관", "편관")
        palace = "일지"
    else:
        group = "관성" if saju.is_male else "식상"
        primary, secondary = ("정관", "편관") if saju.is_male else ("식신", "상관")
        palace = "시지"

    positions = sorted(
        set(gods.placements.get(primary, []) + gods.placements.get(secondary, []))
    )
    return StarInfo(
        kind=kind,
        primary=primary,
        secondary=secondary,
        score=gods.group_percent.get(group, 0.0),
        positions=positions,
        palace=palace,
    )


def build_features(saju: FourPillars, weights: Weights = DEFAULT_WEIGHTS) -> Features:
    """원국에서 공용 지표를 한 번에 뽑는다."""
    elements = element_profile(saju, weights)
    gods = ten_god_profile(saju, weights)
    shinsal = find_shinsal(saju)
    relations = find_relations(saju)
    void = void_branches(saju.day.sexagenary_index)
    dm = saju.day_master

    # 음양 — 천간은 글자 그대로, 지지는 지장간 비율로 센다
    yang = yin = 0.0
    for pillar in saju.pillars:
        if K.STEM_YANG[pillar.stem_index]:
            yang += 1.0
        else:
            yin += 1.0
        for hidden, ratio in K.HIDDEN_STEMS[pillar.branch]:
            if K.STEM_YANG[K.STEMS.index(hidden)]:
                yang += ratio
            else:
                yin += ratio

    palaces: dict[str, Palace] = {}
    for pillar in saju.pillars:
        stands_for, age_range = _PALACE_MEANING[pillar.label]
        main_hidden = max(K.HIDDEN_STEMS[pillar.branch], key=lambda hr: hr[1])[0]
        palaces[pillar.label] = Palace(
            label=pillar.label,
            stands_for=stands_for,
            age_range=age_range,
            stem_god=None if pillar.label == "일주" else ten_god_of(dm, pillar.stem),
            branch_god=ten_god_of(dm, main_hidden),
            stage=twelve_stage(dm, pillar.branch),
            is_void=pillar.branch in void,
        )

    return Features(
        saju=saju,
        elements=elements,
        gods=gods,
        shinsal=shinsal,
        relations=relations,
        palaces=palaces,
        axes=axis_scores(gods, elements, shinsal),
        yinyang=YinYang(yang=round(yang, 3), yin=round(yin, 3)),
        spouse=_star_for(saju, gods, "배우자성"),
        child=_star_for(saju, gods, "자식성"),
        void=void,
    )
