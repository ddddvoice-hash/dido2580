"""간지 사이의 관계 — 합(合)·충(沖)·형(刑)·해(害)·파(破)·원진(怨嗔).

공부 성향만 볼 때는 오행 세력과 십성만으로 충분했다. 그런데 애정·결혼·자식처럼
'관계'를 다루는 영역은 글자끼리 어떻게 끌어당기고 부딪치는지를 봐야 한다.
배우자궁(일지)이 합을 이루는지 충을 맞는지가 그 영역의 핵심 근거이기 때문이다.

이 모듈은 판정만 한다. 길흉을 매기지 않고, 어느 자리의 무슨 글자가 어떤 관계를
맺는지만 돌려준다. 해석은 각 영역 모듈이 가져가서 한다.

용어
----
합(合)   끌어당겨 묶인다. 묶이면 안정되기도 하고 묶여서 못 움직이기도 한다.
충(沖)   정면으로 부딪친다. 변동·이동·깨짐. 나쁘기만 한 것은 아니고 고인 것을 흔든다.
형(刑)   갈고 비튼다. 사고·수술·송사처럼 과정이 거친 일에 붙는다.
해(害)   서로 방해한다. 충보다 약하고 은근하다.
파(破)   깨뜨린다. 셋 중 가장 약하게 본다.
원진(怨嗔) 까닭 없이 미워한다. 관계 영역에서 특히 많이 쓴다.
"""

from __future__ import annotations

from collections.abc import Iterator

from dataclasses import dataclass
from itertools import combinations

from . import constants as K
from .korean import josa

__all__ = [
    "Relation",
    "RelationSet",
    "STEM_COMBO",
    "STEM_CLASH",
    "BRANCH_SIX_COMBO",
    "BRANCH_TRIAD",
    "TRIAD_CARDINAL",
    "BRANCH_DIRECTIONAL",
    "BRANCH_CLASH",
    "BRANCH_HARM",
    "BRANCH_BREAK",
    "BRANCH_RESENT",
    "THREE_PUNISH",
    "SELF_PUNISH",
    "MUTUAL_PUNISH",
    "judge_transformation",
    "find_relations",
    "relations_at",
]


# --------------------------------------------------------------------------
# 천간
# --------------------------------------------------------------------------

# 천간합(天干合) — 묶이면서 다른 오행으로 바뀌려는 성질을 갖는다
STEM_COMBO: dict[frozenset[str], str] = {
    frozenset(("갑", "기")): "토",
    frozenset(("을", "경")): "금",
    frozenset(("병", "신")): "수",
    frozenset(("정", "임")): "목",
    frozenset(("무", "계")): "화",
}

# 천간충(天干沖) — 일곱 번째 글자끼리 부딪친다. 무·기는 충이 없다.
STEM_CLASH: list[frozenset[str]] = [
    frozenset(("갑", "경")),
    frozenset(("을", "신")),
    frozenset(("병", "임")),
    frozenset(("정", "계")),
]


# --------------------------------------------------------------------------
# 지지
# --------------------------------------------------------------------------

# 지지육합(六合)
BRANCH_SIX_COMBO: dict[frozenset[str], str] = {
    frozenset(("자", "축")): "토",
    frozenset(("인", "해")): "목",
    frozenset(("묘", "술")): "화",
    frozenset(("진", "유")): "금",
    frozenset(("사", "신")): "수",
    frozenset(("오", "미")): "토",
}

# 삼합(三合) — 셋이 모이면 하나의 국(局)을 이룬다.
BRANCH_TRIAD: dict[frozenset[str], str] = {
    frozenset(("인", "오", "술")): "화",
    frozenset(("사", "유", "축")): "금",
    frozenset(("신", "자", "진")): "수",
    frozenset(("해", "묘", "미")): "목",
}

# 삼합의 왕지(旺支) — 그 국의 기운이 가장 센 글자.
# 둘만 모인 반합(半合)은 이 왕지를 포함해야 성립한다. 인오술에서 인·술만 있으면
# 가운데가 비어 기운이 돌지 않으므로 반합으로 치지 않는다(공합·허합).
TRIAD_CARDINAL: dict[frozenset[str], str] = {
    frozenset(("인", "오", "술")): "오",
    frozenset(("사", "유", "축")): "유",
    frozenset(("신", "자", "진")): "자",
    frozenset(("해", "묘", "미")): "묘",
}

# 방합(方合) — 같은 계절·방위끼리 모인다
BRANCH_DIRECTIONAL: dict[frozenset[str], str] = {
    frozenset(("인", "묘", "진")): "목",
    frozenset(("사", "오", "미")): "화",
    frozenset(("신", "유", "술")): "금",
    frozenset(("해", "자", "축")): "수",
}

# 육충(六沖) — 정반대에 놓인 글자끼리
BRANCH_CLASH: list[frozenset[str]] = [
    frozenset(("자", "오")),
    frozenset(("축", "미")),
    frozenset(("인", "신")),
    frozenset(("묘", "유")),
    frozenset(("진", "술")),
    frozenset(("사", "해")),
]

# 육해(六害)
BRANCH_HARM: list[frozenset[str]] = [
    frozenset(("자", "미")),
    frozenset(("축", "오")),
    frozenset(("인", "사")),
    frozenset(("묘", "진")),
    frozenset(("신", "해")),
    frozenset(("유", "술")),
]

# 파(破)
BRANCH_BREAK: list[frozenset[str]] = [
    frozenset(("자", "유")),
    frozenset(("축", "진")),
    frozenset(("인", "해")),
    frozenset(("묘", "오")),
    frozenset(("사", "신")),
    frozenset(("미", "술")),
]

# 원진(怨嗔) — 관계 영역에서 특히 많이 본다
BRANCH_RESENT: list[frozenset[str]] = [
    frozenset(("자", "미")),
    frozenset(("축", "오")),
    frozenset(("인", "유")),
    frozenset(("묘", "신")),
    frozenset(("진", "해")),
    frozenset(("사", "술")),
]

# 삼형(三刑) — 셋이 다 모여야 온전히 성립한다
THREE_PUNISH: dict[frozenset[str], str] = {
    frozenset(("인", "사", "신")): "무은지형",   # 은혜를 모르는 형
    frozenset(("축", "술", "미")): "지세지형",   # 세력을 믿는 형
}

# 상형(相刑) — 둘이서 성립
MUTUAL_PUNISH: dict[frozenset[str], str] = {
    frozenset(("자", "묘")): "무례지형",
}

# 자형(自刑) — 같은 글자가 겹칠 때
SELF_PUNISH: set[str] = {"진", "오", "유", "해"}


# --------------------------------------------------------------------------
# 판정 결과
# --------------------------------------------------------------------------

@dataclass(frozen=True)
class Relation:
    """성립한 관계 하나."""

    kind: str                 # 합·충·형·해·파·원진
    detail: str               # 천간합, 지지육합, 삼합, 반합, 자형 …
    members: tuple[str, ...]  # 관계를 맺은 글자들
    positions: tuple[str, ...]  # 그 글자들이 있는 자리
    becomes: str | None = None  # 합이 이루어지면 향하는 오행 (합일 때만)
    transformed: bool | None = None  # 실제로 그 오행으로 바뀌었는가(합화)
    note: str = ""                   # 왜 바뀌었는지/안 바뀌었는지

    @property
    def involves_day_branch(self) -> bool:
        """배우자궁(일지)이 끼어 있는지 — 관계 영역의 핵심 판정."""
        return "일지" in self.positions

    @property
    def is_bound_only(self) -> bool:
        """합이불화(合而不化) — 묶이기는 했으나 기운이 바뀌지는 않은 상태."""
        return self.kind == "합" and self.transformed is False

    def __str__(self) -> str:  # pragma: no cover - 표시용
        core = f"{'·'.join(self.members)} {self.detail}"
        if self.becomes is None:
            return core
        if self.transformed is False:
            return f"{core} ⇥ {self.becomes}(불화)"
        return f"{core} → {self.becomes}"


@dataclass
class RelationSet:
    """원국 전체에서 성립한 관계 묶음."""

    items: list[Relation]

    def __iter__(self) -> Iterator[Relation]:
        """관계를 그대로 순회한다.

        `for r in relations.items` 라고 쓰게 두면 `items` 가 딕셔너리의
        `.items()` 와 헷갈린다. 묶음을 직접 도는 쪽이 자연스럽다.
        """
        return iter(self.items)

    def __len__(self) -> int:
        return len(self.items)

    def __bool__(self) -> bool:
        return bool(self.items)

    def of_kind(self, kind: str) -> list[Relation]:
        return [r for r in self.items if r.kind == kind]

    def at(self, position: str) -> list[Relation]:
        return [r for r in self.items if position in r.positions]

    def has(self, kind: str, position: str | None = None) -> bool:
        pool = self.at(position) if position else self.items
        return any(r.kind == kind for r in pool)

    @property
    def counts(self) -> dict[str, int]:
        out: dict[str, int] = {}
        for r in self.items:
            out[r.kind] = out.get(r.kind, 0) + 1
        return out


_POS_STEM = {"연주": "연간", "월주": "월간", "일주": "일간", "시주": "시간"}
_POS_BRANCH = {"연주": "연지", "월주": "월지", "일주": "일지", "시주": "시지"}


def find_relations(saju) -> RelationSet:
    """원국의 간지 사이에서 성립하는 모든 관계를 찾는다.

    천간끼리, 지지끼리만 본다. 천간과 지지 사이의 관계는 보지 않는다.
    """
    stems = [(_POS_STEM[p.label], p.stem) for p in saju.pillars]
    branches = [(_POS_BRANCH[p.label], p.branch) for p in saju.pillars]
    found: list[Relation] = []

    # --- 천간 ---
    for (pa, a), (pb, b) in combinations(stems, 2):
        pair = frozenset((a, b))
        if len(pair) == 2 and pair in STEM_COMBO:
            found.append(Relation("합", "천간합", (a, b), (pa, pb), STEM_COMBO[pair]))
        if len(pair) == 2 and pair in STEM_CLASH:
            found.append(Relation("충", "천간충", (a, b), (pa, pb)))

    # --- 지지: 셋이 모여야 하는 것부터 (삼합·방합·삼형) ---
    used_triads: set[frozenset[str]] = set()
    for triple in combinations(branches, 3):
        names = frozenset(b for _, b in triple)
        if len(names) != 3:
            continue
        pos = tuple(p for p, _ in triple)
        chars = tuple(b for _, b in triple)
        if names in BRANCH_TRIAD:
            found.append(Relation("합", "삼합", chars, pos, BRANCH_TRIAD[names]))
            used_triads.add(names)
        if names in BRANCH_DIRECTIONAL:
            found.append(Relation("합", "방합", chars, pos, BRANCH_DIRECTIONAL[names]))
            used_triads.add(names)
        if names in THREE_PUNISH:
            found.append(Relation("형", THREE_PUNISH[names], chars, pos))

    # --- 지지: 둘로 성립하는 것 ---
    for (pa, a), (pb, b) in combinations(branches, 2):
        pair = frozenset((a, b))

        if a == b and a in SELF_PUNISH:
            found.append(Relation("형", "자형", (a, b), (pa, pb)))
            continue
        if len(pair) != 2:
            continue

        if pair in BRANCH_SIX_COMBO:
            found.append(Relation("합", "육합", (a, b), (pa, pb), BRANCH_SIX_COMBO[pair]))
        if pair in MUTUAL_PUNISH:
            found.append(Relation("형", MUTUAL_PUNISH[pair], (a, b), (pa, pb)))
        if pair in BRANCH_CLASH:
            found.append(Relation("충", "육충", (a, b), (pa, pb)))
        if pair in BRANCH_HARM:
            found.append(Relation("해", "육해", (a, b), (pa, pb)))
        if pair in BRANCH_BREAK:
            found.append(Relation("파", "파", (a, b), (pa, pb)))
        if pair in BRANCH_RESENT:
            found.append(Relation("원진", "원진", (a, b), (pa, pb)))

        # 반합(半合) — 삼합 중 둘. 왕지가 있어야 성립하고, 온전한 삼합이
        # 이미 잡혔으면 중복으로 세지 않는다.
        for triad, element in BRANCH_TRIAD.items():
            if (
                pair < triad
                and TRIAD_CARDINAL[triad] in pair
                and not any(pair < t for t in used_triads)
            ):
                found.append(Relation("합", "반합", (a, b), (pa, pb), element))
                break

    # 합에 대해서만 화(化) 여부를 판정한다. 충을 맞은 자리의 합은 방해받은 것으로 본다.
    clashed = {pos for r in found if r.kind == "충" for pos in r.positions}
    resolved: list[Relation] = []
    for r in found:
        if r.kind != "합" or r.becomes is None:
            resolved.append(r)
            continue
        ok, note = judge_transformation(saju, r)
        if ok and set(r.positions) & clashed:
            ok, note = False, "합이불화 — 합을 맺은 자리가 충을 맞아 방해받음"
        resolved.append(
            Relation(r.kind, r.detail, r.members, r.positions, r.becomes, ok, note)
        )

    return RelationSet(resolved)


def judge_transformation(saju, relation: Relation) -> tuple[bool, str]:
    """합이 실제로 기운을 바꾸는가(合化)를 판정한다.

    합은 성립해도 늘 바뀌지는 않는다. 전통적으로 아래를 모두 만족해야 화(化)한다고
    본다. 하나라도 어긋나면 '묶이기만 하고 바뀌지는 않는다'(합이불화)고 읽는다.

    1. **월령을 얻을 것** — 태어난 달이 화신(化神)의 오행이거나 그것을 생해 줄 것.
       한여름에 '수로 바뀐다'는 합은 성립하기 어렵다.
    2. **화신이 뿌리를 가질 것** — 바뀌려는 오행이 원국에 실제로 있을 것.
       갈 곳이 없으면 바뀔 수 없다.
    3. **방해가 없을 것** — 합을 맺은 글자가 따로 충을 맞고 있지 않을 것.
       (쟁합·투합처럼 한 글자를 둘이 다투는 경우도 여기서 걸러진다.)

    Returns:
        (바뀌었는가, 그 까닭)
    """
    target = relation.becomes
    if target is None:
        return False, ""

    reasons: list[str] = []
    month = saju.month_branch
    ruling = K.MONTH_BRANCH_SEASON[month]

    # 1. 월령
    got_month = target == ruling or target == K.sheng_of(ruling)
    if not got_month:
        reasons.append(f"{month}월이라 {target}의 기운을 얻지 못함")

    # 2. 뿌리 — 지장간까지 훑어 화신 오행이 실재하는지 본다
    rooted = False
    for pillar in saju.pillars:
        if K.STEM_ELEMENT[pillar.stem_index] == target:
            rooted = True
            break
        for hidden, ratio in K.HIDDEN_STEMS[pillar.branch]:
            if K.STEM_ELEMENT[K.STEMS.index(hidden)] == target and ratio >= 0.3:
                rooted = True
                break
        if rooted:
            break
    if not rooted:
        reasons.append(f"{josa(target, '이')} 원국에 뿌리내리지 못함")

    # 3. 방해 — 합을 맺은 자리가 충을 맞고 있는가
    return (got_month and rooted,
            "월령과 뿌리를 모두 얻어 화(化)함" if (got_month and rooted)
            else "합이불화 — " + ", ".join(reasons))


def relations_at(saju, position: str) -> list[Relation]:
    """특정 자리에 걸린 관계만 추려 본다 (예: '일지')."""
    return find_relations(saju).at(position)
