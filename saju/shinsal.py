"""신살(神殺) — 영역별로 나눠 판정한다.

신살은 수백 가지가 전해진다. 전부 담으면 어떤 사주든 길신과 흉살이 동시에
걸려 아무 말도 못 하게 되므로, 이 패키지는 쓰임이 분명한 것만 추려 **영역
태그**를 붙였다. 각 영역 모듈이 자기에게 필요한 것만 가져간다.

    find_shinsal(saju)                    # 전부
    find_shinsal(saju, {"애정", "결혼"})   # 관계 영역만

판정은 '무엇을 뜻하는가'가 아니라 '어떤 상황과 맞물리는가'로 풀어 썼고,
어느 자리(연지·월지·일지·시지)에서 걸렸는지까지 돌려준다. 자리마다 힘이
다르기 때문이다. 대체로 일지·월지에 있을 때 가장 뚜렷하다.
"""

from __future__ import annotations

from collections.abc import Iterable

from dataclasses import dataclass

from . import constants as K

__all__ = [
    "ShinsalHit",
    "ShinsalSpec",
    "SHINSAL",
    "STUDY_SHINSAL",
    "CATEGORIES",
    "find_shinsal",
    "void_branches",
    "MUNCHANG", "HAKDANG", "MUNGOK", "CHEONEUL", "YANGIN", "GWAEGANG", "CHEONMUN",
    "HONGYEOM", "GOSIN", "GWASUK", "GWIMUN", "BAEKHO", "GEUMYEO",
    "CHEONRA", "JIMANG",
]

CATEGORIES = ["공부", "진학", "직업", "재물", "애정", "결혼", "자식", "건강"]


# --------------------------------------------------------------------------
# 판정표
# --------------------------------------------------------------------------

# --- 학업 계열 ---
MUNCHANG = {"갑": "사", "을": "오", "병": "신", "정": "유", "무": "신",
            "기": "유", "경": "해", "신": "자", "임": "인", "계": "묘"}
HAKDANG = {dm: K.BRANCHES[b] for dm, b in K.CHANGSAENG_BRANCH.items()}
MUNGOK = {"갑": "해", "을": "자", "병": "인", "정": "묘", "무": "인",
          "기": "묘", "경": "사", "신": "오", "임": "신", "계": "유"}

# --- 귀인 계열 ---
CHEONEUL = {
    "갑": ("축", "미"), "무": ("축", "미"), "경": ("축", "미"),
    "을": ("자", "신"), "기": ("자", "신"),
    "병": ("해", "유"), "정": ("해", "유"),
    "신": ("인", "오"),
    "임": ("사", "묘"), "계": ("사", "묘"),
}
# 금여(金輿) — 배우자 복과 연결해 보는 길신
GEUMYEO = {"갑": "진", "을": "사", "병": "미", "정": "신", "무": "미",
           "기": "신", "경": "술", "신": "해", "임": "축", "계": "인"}

# --- 삼합국 기준 (연지·일지에서 본다) ---
_TRIAD_MARKS = {
    frozenset(("인", "오", "술")): {"화개": "술", "역마": "신", "도화": "묘"},
    frozenset(("사", "유", "축")): {"화개": "축", "역마": "해", "도화": "오"},
    frozenset(("신", "자", "진")): {"화개": "진", "역마": "인", "도화": "유"},
    frozenset(("해", "묘", "미")): {"화개": "미", "역마": "사", "도화": "자"},
}

# --- 관계 계열 ---
# 홍염살(紅艶殺) — 일간 기준. 끌림과 염문.
HONGYEOM = {"갑": "오", "을": "오", "병": "인", "정": "미", "무": "진",
            "기": "진", "경": "술", "신": "유", "임": "자", "계": "신"}
# 고신살(孤辰)·과숙살(寡宿) — 연지 기준. 외로움에 관한 살.
_GOSIN_GWASUK = {
    ("해", "자", "축"): ("인", "술"),
    ("인", "묘", "진"): ("사", "축"),
    ("사", "오", "미"): ("신", "진"),
    ("신", "유", "술"): ("해", "미"),
}
GOSIN = {b: v[0] for group, v in _GOSIN_GWASUK.items() for b in group}
GWASUK = {b: v[1] for group, v in _GOSIN_GWASUK.items() for b in group}

# 귀문관살(鬼門關殺) — 예민함과 집착.
GWIMUN = [frozenset(p) for p in
          (("자", "유"), ("축", "오"), ("인", "미"), ("묘", "신"), ("진", "해"), ("사", "술"))]

# --- 일주로 보는 것 ---
YANGIN = {"갑": "묘", "병": "오", "무": "오", "경": "유", "임": "자"}
GWAEGANG = {"경진", "경술", "임진", "무술"}
BAEKHO = {"갑진", "을미", "병술", "정축", "무진", "임술", "계축"}
CHEONMUN = {"술", "해"}
# 천라지망(天羅地網) — 술해가 천라, 진사가 지망. 발이 묶이는 살.
CHEONRA = frozenset(("술", "해"))
JIMANG = frozenset(("진", "사"))


def void_branches(day_sexagenary_index: int) -> tuple[str, str]:
    """공망(空亡) — 일주가 속한 순(旬)에서 비어 있는 두 지지.

    60갑자는 천간 10개와 지지 12개로 짝을 짓는다. 그래서 열 개씩 끊은 한 순
    안에서 지지 두 개는 짝지을 천간이 없어 빈자리로 남는다. 그 자리를 공망이라
    하고, 공망에 놓인 궁(宮)은 '있어도 비어 있다'고 본다. 배우자궁(일지)이나
    자식궁(시지)이 공망이면 결혼운·자식운에서 중요한 근거가 된다.
    """
    sun = day_sexagenary_index // 10          # 0=갑자순, 1=갑술순 …
    first = (10 - 2 * sun) % 12
    return K.BRANCHES[first], K.BRANCHES[(first + 1) % 12]


# --------------------------------------------------------------------------
# 신살 정의
# --------------------------------------------------------------------------

@dataclass(frozen=True)
class ShinsalSpec:
    """신살 한 가지의 뜻과, 어느 영역에서 쓰이는지."""

    name: str
    categories: tuple[str, ...]
    meaning: str


SHINSAL: dict[str, ShinsalSpec] = {
    s.name: s for s in [
        # 학업·진학
        ShinsalSpec("문창귀인", ("공부", "진학"),
                    "글·시험에 강한 별. 읽고 쓰는 학습이 잘 붙고 서술형·논술에서 힘을 낸다"),
        ShinsalSpec("학당귀인", ("공부", "진학"),
                    "배움이 몸에 붙는 별. 정규 교육과정과 궁합이 좋고 스승 복이 있다"),
        ShinsalSpec("문곡귀인", ("공부", "진학"),
                    "궁리하는 별. 외우기보다 파고들어 이해하는 쪽이 맞는다"),
        # 두루 쓰이는 길신
        ShinsalSpec("천을귀인", ("공부", "진학", "직업", "재물", "결혼"),
                    "귀인의 별. 결정적인 국면에서 도와주는 사람이 나타난다"),
        ShinsalSpec("금여", ("결혼", "재물"),
                    "수레를 얻는 별. 배우자 덕과 생활의 안정을 함께 본다"),
        # 성향
        ShinsalSpec("화개", ("공부", "진학", "애정"),
                    "홀로 깊이 파는 별. 연구·철학·예술과 맞고, 관계에서는 고독을 탄다"),
        ShinsalSpec("역마", ("공부", "진학", "직업", "재물", "결혼"),
                    "움직이는 별. 유학·출장·이주가 잦고 멀리서 인연이 온다"),
        ShinsalSpec("양인", ("공부", "직업", "건강"),
                    "날 선 집중력. 몰아치기와 승부처에 강하지만 번아웃을 조심해야 한다"),
        ShinsalSpec("괴강", ("공부", "직업"),
                    "극단적 총명. 한번 잡으면 끝을 보지만 중간이 없다"),
        ShinsalSpec("천문성", ("공부", "직업", "건강"),
                    "사람의 속을 들여다보는 별. 의료·심리·상담·역학과 인연이 깊다"),
        # 관계
        ShinsalSpec("도화", ("애정", "결혼"),
                    "끌어당기는 별. 인기와 매력이 있고 이성 인연이 일찍·자주 온다"),
        ShinsalSpec("홍염", ("애정", "결혼"),
                    "은근히 끄는 별. 겉보다 분위기로 끌리고 염문이 따르기 쉽다"),
        ShinsalSpec("고신", ("애정", "결혼"),
                    "홀로 남는 별(남성 쪽에서 더 본다). 인연이 늦거나 떨어져 지내기 쉽다"),
        ShinsalSpec("과숙", ("애정", "결혼"),
                    "홀로 남는 별(여성 쪽에서 더 본다). 인연이 늦거나 떨어져 지내기 쉽다"),
        ShinsalSpec("귀문관살", ("애정", "결혼", "건강"),
                    "예민한 별. 직관이 날카로운 대신 집착과 신경과민으로 흐르기 쉽다"),
        ShinsalSpec("백호대살", ("결혼", "자식", "건강"),
                    "거친 별. 급작스러운 일에 놓이기 쉬워 안전과 건강을 챙겨야 한다"),
        ShinsalSpec("천라지망", ("직업", "결혼", "건강"),
                    "발이 묶이는 별. 뜻대로 안 풀리는 구간이 있고 활인업과는 오히려 맞는다"),
        # 궁의 공망
        ShinsalSpec("배우자궁 공망", ("애정", "결혼"),
                    "배우자 자리가 비어 있다. 인연이 늦거나, 있어도 거리감을 느끼기 쉽다"),
        ShinsalSpec("자식궁 공망", ("자식",),
                    "자식 자리가 비어 있다. 자녀와 인연이 늦거나 떨어져 지내기 쉽다"),
    ]
}

# 기존 공부 영역 API 호환용 — 학업과 관련된 것만 추린 이름→뜻 사전
STUDY_SHINSAL: dict[str, str] = {
    name: spec.meaning for name, spec in SHINSAL.items() if "공부" in spec.categories
}

_POS_NAME = {"연주": "연지", "월주": "월지", "일주": "일지", "시주": "시지"}
_POS_ORDER = ["연지", "월지", "일지", "시지"]


@dataclass(frozen=True)
class ShinsalHit:
    """걸린 신살 하나."""

    name: str
    positions: list[str]
    meaning: str
    categories: tuple[str, ...] = ()

    @property
    def is_prominent(self) -> bool:
        """월지·일지에 있으면 작용이 뚜렷하다."""
        return any(p in ("월지", "일지") for p in self.positions)

    def in_category(self, category: str) -> bool:
        return category in self.categories

    def __str__(self) -> str:  # pragma: no cover - 표시용
        return f"{self.name}({'·'.join(self.positions)})"


def _branch_positions(saju, target: str | tuple[str, ...] | frozenset) -> list[str]:
    targets = (target,) if isinstance(target, str) else tuple(target)
    return [_POS_NAME[p.label] for p in saju.pillars if p.branch in targets]


def find_shinsal(
    saju, categories: Iterable[str] | None = None
) -> list[ShinsalHit]:
    """원국의 신살을 찾는다.

    Args:
        saju: `FourPillars`.
        categories: 이 영역에 해당하는 신살만 추린다. None 이면 전부.
            집합·리스트·튜플 아무거나 받는다 — 부르는 쪽에서 리스트를 넘기는
            경우가 많아 집합으로 한정하면 조용히 깨진다.
    """
    dm = saju.day_master
    hits: list[ShinsalHit] = []

    def add(name: str, positions: list[str]) -> None:
        if not positions:
            return
        spec = SHINSAL[name]
        ordered = sorted(set(positions), key=lambda p: _POS_ORDER.index(p)
                         if p in _POS_ORDER else 99)
        hits.append(ShinsalHit(name, ordered, spec.meaning, spec.categories))

    # --- 일간 기준 ---
    add("문창귀인", _branch_positions(saju, MUNCHANG[dm]))
    add("학당귀인", _branch_positions(saju, HAKDANG[dm]))
    add("문곡귀인", _branch_positions(saju, MUNGOK[dm]))
    add("천을귀인", _branch_positions(saju, CHEONEUL[dm]))
    add("금여", _branch_positions(saju, GEUMYEO[dm]))
    add("홍염", _branch_positions(saju, HONGYEOM[dm]))
    if dm in YANGIN:
        add("양인", _branch_positions(saju, YANGIN[dm]))

    # --- 삼합국 기준 (연지·일지를 기준으로 본다) ---
    marks: dict[str, set[str]] = {"화개": set(), "역마": set(), "도화": set()}
    for base in (saju.year.branch, saju.day.branch):
        for triad, found in _TRIAD_MARKS.items():
            if base in triad:
                for key, branch in found.items():
                    marks[key].update(_branch_positions(saju, branch))
    for key in ("화개", "역마", "도화"):
        add(key, sorted(marks[key]))

    # --- 연지 기준 ---
    add("고신", _branch_positions(saju, GOSIN[saju.year.branch]))
    add("과숙", _branch_positions(saju, GWASUK[saju.year.branch]))

    # --- 지지 조합 ---
    present = {p.branch for p in saju.pillars}
    for pair in GWIMUN:
        if pair <= present:
            add("귀문관살", _branch_positions(saju, pair))
            break
    if CHEONRA <= present or JIMANG <= present:
        target = CHEONRA if CHEONRA <= present else JIMANG
        add("천라지망", _branch_positions(saju, target))

    # --- 일주 기준 ---
    if saju.day.ganzhi in GWAEGANG:
        hits.append(ShinsalHit("괴강", ["일주"], SHINSAL["괴강"].meaning,
                               SHINSAL["괴강"].categories))
    if saju.day.ganzhi in BAEKHO:
        hits.append(ShinsalHit("백호대살", ["일주"], SHINSAL["백호대살"].meaning,
                               SHINSAL["백호대살"].categories))
    add("천문성", [_POS_NAME[p.label] for p in saju.pillars
                   if p.branch in CHEONMUN and p.label in ("일주", "시주")])

    # --- 궁의 공망 ---
    void = void_branches(saju.day.sexagenary_index)
    if saju.day.branch in void:
        add("배우자궁 공망", ["일지"])
    if saju.hour is not None and saju.hour.branch in void:
        add("자식궁 공망", ["시지"])

    if categories is not None:
        wanted = set(categories)
        unknown = wanted - set(CATEGORIES)
        if unknown:
            raise ValueError(
                f"모르는 영역: {', '.join(sorted(unknown))}. "
                f"가능한 값: {', '.join(CATEGORIES)}"
            )
        hits = [h for h in hits if wanted & set(h.categories)]
    return hits
