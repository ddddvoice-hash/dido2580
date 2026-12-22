"""용신(用神) — 이 사주에 가장 필요한 오행.

용신은 명리에서 가장 쓸모가 많고, 동시에 **유파마다 가장 크게 갈리는** 개념이다.
같은 사주를 놓고 용신을 다르게 잡으면 그 뒤의 해석이 통째로 달라진다. 그래서
이 모듈은 어떤 근거로 골랐는지를 숨기지 않고 `reasons` 에 적어 돌려준다.

여기서 쓰는 방법은 둘을 섞는다.

**억부(抑扶)** — 일간이 강하면 빼주고, 약하면 돕는다.
  신강이면 식상·재성·관성 쪽이, 신약이면 인성·비겁 쪽이 용신이 된다.

**조후(調候)** — 계절의 치우침을 바로잡는다.
  한겨울(해자축)생은 얼어 있으니 불이 필요하고, 한여름(사오미)생은 말라 있으니
  물이 필요하다. 억부만 따지면 겨울생 신강 사주에 물을 더 쓰라는 결론이 나오는데,
  실제 통변에서는 조후를 우선하는 경우가 많다.

둘이 충돌하면 치우침이 심한 쪽을 따른다. 그 판단 기준도 `reasons` 에 남긴다.
"""

from __future__ import annotations

from dataclasses import dataclass, field

from . import constants as K
from .korean import josa
from .features import Features

__all__ = ["YongsinResult", "DIRECTION", "COLOR", "SEASON_NEED", "determine_yongsin"]


# 오행 → 방위·색·숫자·지형. 풍수와 개운법에서 쓰는 전통 배속이다.
DIRECTION = {"목": "동", "화": "남", "토": "중앙(남서·북동)", "금": "서", "수": "북"}
COLOR = {"목": "청록", "화": "적", "토": "황", "금": "백", "수": "흑·남색"}
NUMBERS = {"목": (3, 8), "화": (2, 7), "토": (5, 10), "금": (4, 9), "수": (1, 6)}
TERRAIN = {
    "목": "나무가 많고 길게 뻗은 지형, 공원·숲이 가까운 곳",
    "화": "볕이 잘 들고 높은 지형, 남향으로 트인 곳",
    "토": "평평하고 두터운 지형, 구릉과 너른 터",
    "금": "바위와 금속이 많은 단단한 지형, 반듯하게 각진 곳",
    "수": "물이 가깝고 낮은 지형, 강·호수·바다가 보이는 곳",
}

# 월지 → 조후상 필요한 오행. 한난조습(寒暖燥濕)을 바로잡는다.
SEASON_NEED: dict[str, str | None] = {
    "해": "화", "자": "화", "축": "화",      # 겨울 — 얼었으니 녹여야
    "인": None, "묘": None, "진": None,      # 봄 — 치우침이 적다
    "사": "수", "오": "수", "미": "수",      # 여름 — 말랐으니 적셔야
    "신": None, "유": None, "술": None,      # 가을 — 치우침이 적다
}


@dataclass
class YongsinResult:
    """용신 판정 결과와 그 근거."""

    primary: str                    # 용신
    secondary: str | None           # 희신(喜神) — 용신을 돕는 오행
    avoid: list[str]                # 기신(忌神) — 피하는 쪽
    method: str                     # 억부 / 조후 / 억부+조후
    reasons: list[str] = field(default_factory=list)

    @property
    def direction(self) -> str:
        return DIRECTION[self.primary]

    @property
    def color(self) -> str:
        return COLOR[self.primary]

    @property
    def numbers(self) -> tuple[int, int]:
        return NUMBERS[self.primary]

    @property
    def terrain(self) -> str:
        return TERRAIN[self.primary]

    def __str__(self) -> str:  # pragma: no cover - 표시용
        base = f"용신 {self.primary}({K.ELEMENTS_HANJA[self.primary]})"
        return base + (f" · 희신 {self.secondary}" if self.secondary else "")


def _pick_secondary(
    primary: str, dm_el: str, is_strong: bool, avoid: list[str]
) -> str | None:
    """희신(喜神) — 용신을 거드는 오행.

    기본은 용신을 생(生)하는 오행이다. 그런데 신강 사주에서 그 오행이 일간
    자신인 경우가 있다. 일간 토가 신강해서 용신을 금으로 잡으면 토생금이라
    희신이 토가 되는데, 토는 바로 덜어내야 할 기신이다. 그대로 두면 같은
    오행이 희신이면서 기신인 자기모순이 생긴다 — 실제로 150개 표본에서
    이 경우가 잡혀 고친 자리다.

    그래서 두 단계로 고른다.

    1. 용신을 생하는 오행. 단 기신이 아니고, 신강일 때 일간 자신이 아니어야 한다.
    2. 그게 안 되면 용신이 생하는 오행. 설기의 흐름을 한 칸 더 이어 주는 쪽이다.
    3. 둘 다 안 되면 희신을 적지 않는다. 억지로 하나 적는 것보다 낫다.
    """
    blocked = set(avoid) | {primary}
    if is_strong:
        blocked.add(dm_el)

    for candidate in (K.sheng_from(primary), K.sheng_of(primary)):
        if candidate not in blocked:
            return candidate
    return None

def determine_yongsin(features: Features) -> YongsinResult:
    """억부와 조후를 함께 보아 용신을 정한다."""
    ep = features.elements
    dm_el = ep.day_master_element
    month_branch = features.saju.month_branch
    reasons: list[str] = []

    # --- 억부 ---
    # 신강하면 일간을 빼주는 오행(식상·재성·관성), 신약하면 돕는 오행(인성·비겁).
    drains = [K.sheng_of(dm_el), K.ke_of(dm_el), K.ke_from(dm_el)]
    supports = [K.sheng_from(dm_el), dm_el]

    if ep.is_strong:
        # 빼주는 셋 중 이미 힘이 있는 쪽을 쓴다. 너무 약한 글자는 용신이 못 된다.
        pool = sorted(drains, key=lambda e: -ep.percent[e])
        eokbu = pool[0]
        reasons.append(
            f"일간 {josa(dm_el, '이')} {ep.strength_label}({ep.strength_ratio:.0%})이라 "
            f"기운을 빼주는 쪽이 필요합니다. 설기·극제하는 "
            f"{'·'.join(drains)} 중 세력이 남아 있는 {josa(eokbu, '을')} 억부용신으로 봅니다."
        )
        eokbu_avoid = supports[:]
    else:
        pool = sorted(supports, key=lambda e: -ep.percent[e])
        eokbu = pool[0]
        reasons.append(
            f"일간 {josa(dm_el, '이')} {ep.strength_label}({ep.strength_ratio:.0%})이라 "
            f"받쳐 주는 쪽이 필요합니다. 생조하는 "
            f"{'·'.join(supports)} 중 {josa(eokbu, '을')} 억부용신으로 봅니다."
        )
        eokbu_avoid = drains[:]

    # --- 조후 ---
    johu = SEASON_NEED[month_branch]
    if johu:
        season = "겨울" if month_branch in ("해", "자", "축") else "여름"
        reasons.append(
            f"{month_branch}월({season}) 생이라 조후로는 {josa(johu, '이')} 필요합니다."
        )

    # --- 둘을 조정 ---
    if johu is None:
        primary, method = eokbu, "억부"
    elif johu == eokbu:
        primary, method = eokbu, "억부+조후"
        reasons.append("억부와 조후가 같은 오행을 가리켜 용신이 뚜렷합니다.")
    else:
        # 충돌. 계절의 치우침이 심하면(해당 오행이 거의 없으면) 조후를 앞세운다.
        if ep.percent[johu] < 12.0:
            primary, method = johu, "조후"
            reasons.append(
                f"억부는 {josa(eokbu, '을')} 가리키지만 조후에 필요한 {josa(johu, '이')} "
                f"{ep.percent[johu]:.1f}%로 거의 없어, 조후를 앞세워 {josa(johu, '을')} "
                "용신으로 잡았습니다. 유파에 따라 결론이 갈리는 지점입니다."
            )
        else:
            primary, method = eokbu, "억부"
            reasons.append(
                f"조후로는 {josa(johu, '이')} 필요하나 이미 {ep.percent[johu]:.1f}% 있어, "
                f"억부를 따라 {josa(eokbu, '을')} 용신으로 잡았습니다."
            )

    avoid = [e for e in (eokbu_avoid if method != "조후" else [K.ke_from(primary)])
             if e != primary]

    secondary = _pick_secondary(primary, dm_el, ep.is_strong, avoid)

    return YongsinResult(
        primary=primary,
        secondary=secondary,
        avoid=sorted(set(avoid)),
        method=method,
        reasons=reasons,
    )
