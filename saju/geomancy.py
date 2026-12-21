"""지리·풍수 — 사주가 말할 수 있는 것과 말할 수 없는 것.

**먼저 경계를 분명히 해야 한다.** 사용자가 "지리"와 "풍수"를 물었으므로 답하되,
사주팔자로 풍수를 볼 수 없는 부분이 어디까지인지 숨기지 않는다.

풍수(風水)는 본래 **터**를 보는 학문이다. 산세와 물길을 보는 형기론(形氣論),
방위와 시간을 따지는 이기론(理氣論), 집의 문·방·부엌 자리를 보는 양택삼요
(陽宅三要) — 이 중 어느 것도 생년월일시만으로는 계산되지 않는다. 터의 좌향,
주변 지형, 도로와 물의 흐름, 건물의 구조가 있어야 하고 그것은 사주가 아니라
현장에 있는 정보다. 그러니 "당신의 사주로 보니 이 집이 좋다"는 말은
성립하지 않는다.

그러면 사주로 무엇을 말할 수 있는가. **사람 쪽의 오행 친화성**이다.
명리에서 용신(用神)이 정해지면 그 오행에 대응하는 방위·색·숫자·지형이
따라 나온다. 이것은 풍수의 터 판단이 아니라 "이 사람이 어느 기운을 보태야
하는가"의 명리 결론을 공간 언어로 옮긴 것이다. 전통적으로 명리와 풍수가
만나는 지점이 바로 여기이고, 이 모듈이 다루는 범위도 딱 여기까지다.

그래서 이 모듈은 두 가지를 함께 내놓는다.

* `personal_affinity()` — 용신에서 나오는 방위·색·숫자·지형 친화성. 근거를
  모두 밝힌다.
* `site_limits()` — 터를 보려면 무엇이 더 필요한지, 왜 사주만으로는 안 되는지.
  이 목록을 빼면 위의 친화성이 풍수 감정처럼 읽히기 때문에 반드시 함께 낸다.
"""

from __future__ import annotations

from dataclasses import dataclass, field

from .features import Features
from .yongsin import COLOR, DIRECTION, NUMBERS, TERRAIN, YongsinResult, determine_yongsin

__all__ = [
    "DirectionAdvice",
    "GeomancyReading",
    "SITE_FACTORS",
    "personal_affinity",
    "site_limits",
    "read_geomancy",
]


# 방위마다 전통적으로 붙는 성격. 명리의 오행 배속을 따른다.
_DIRECTION_NOTE = {
    "동": "나아가고 시작하는 방위. 새로 벌이는 일과 성장에 기운을 보탠다.",
    "남": "드러내고 밝히는 방위. 이름을 알리고 사람을 모으는 일에 맞는다.",
    "서": "거두고 정리하는 방위. 결실을 맺고 판단을 내리는 일에 맞는다.",
    "북": "모으고 감추는 방위. 공부와 축적, 조용히 준비하는 일에 맞는다.",
    "중앙(남서·북동)": "품고 버티는 방위. 중개와 조정, 쌓아 두는 일에 맞는다.",
}


@dataclass(frozen=True)
class DirectionAdvice:
    """오행 하나에서 나온 공간 친화성."""

    element: str
    role: str            # 용신 / 희신 / 기신
    direction: str
    colors: str
    numbers: tuple[int, int]
    terrain: str
    note: str

    @property
    def favourable(self) -> bool:
        return self.role in ("용신", "희신")


@dataclass
class GeomancyReading:
    """지리·풍수 해석 한 벌."""

    yongsin: YongsinResult
    favourable: list[DirectionAdvice]
    avoid: list[DirectionAdvice]
    limits: list[str] = field(default_factory=list)

    @property
    def headline(self) -> str:
        best = self.favourable[0] if self.favourable else None
        if best is None:
            return "뚜렷한 방위 친화성 없음"
        return f"{best.direction}쪽 · {best.colors} · {best.element}의 기운"

    def summary(self) -> str:
        parts = [f"{a.direction}({a.element}, {a.role})" for a in self.favourable]
        return " / ".join(parts) if parts else "—"


def _advice_for(element: str, role: str) -> DirectionAdvice:
    direction = DIRECTION[element]
    return DirectionAdvice(
        element=element,
        role=role,
        direction=direction,
        colors=COLOR[element],
        numbers=NUMBERS[element],
        terrain=TERRAIN[element],
        note=_DIRECTION_NOTE[direction],
    )


def personal_affinity(features: Features) -> GeomancyReading:
    """용신에서 사람 쪽의 방위·색·숫자·지형 친화성을 낸다.

    터를 보는 것이 아니라 **사람이 보태야 할 기운**을 공간의 말로 옮기는 것이다.
    근거가 되는 용신 판단 과정은 `yongsin.reasons` 에 그대로 남아 있다.
    """
    y = determine_yongsin(features)

    favourable = [_advice_for(y.primary, "용신")]
    if y.secondary and y.secondary != y.primary:
        favourable.append(_advice_for(y.secondary, "희신"))

    avoid = [
        _advice_for(e, "기신") for e in y.avoid
        if e not in (y.primary, y.secondary)
    ]

    return GeomancyReading(
        yongsin=y,
        favourable=favourable,
        avoid=avoid,
        limits=site_limits(),
    )


# 터를 보려면 사주 밖에서 가져와야 하는 것들
SITE_FACTORS: tuple[tuple[str, str], ...] = (
    ("좌향(坐向)",
     "건물이 어느 쪽을 등지고 어느 쪽을 바라보는가. 나침반으로 실측해야 한다."),
    ("형기(形氣)",
     "주변 산세와 물길의 모양. 뒤를 받쳐 주는 산, 앞이 트인 정도, 물이 드는 "
     "방향 — 지도와 현장이 있어야 본다."),
    ("도로와 물",
     "도로의 방향과 경사, 하천·배수의 흐름. 현대 도시에서는 도로가 물의 "
     "역할을 대신한다고 본다."),
    ("양택삼요(陽宅三要)",
     "대문·안방·부엌의 상대 위치. 집의 평면도가 있어야 한다."),
    ("시간(이기론)",
     "언제 지었고 언제 들어가는가. 삼원구운(三元九運)처럼 연대를 따지는 "
     "체계가 따로 있다."),
)


def site_limits() -> list[str]:
    """사주만으로 풍수 감정이 되지 않는 이유를 그대로 적는다.

    이 목록을 생략하면 위의 방위 친화성이 '이 집이 좋다/나쁘다'는 감정으로
    읽힌다. 그건 이 패키지가 할 수 있는 말이 아니다.
    """
    lines = [
        "풍수는 사람이 아니라 터를 보는 학문입니다. 아래 다섯 가지는 "
        "생년월일시에 들어 있지 않으므로, 사주만으로는 특정 집·땅·사무실의 "
        "길흉을 판단할 수 없습니다.",
    ]
    lines += [f"{name} — {why}" for name, why in SITE_FACTORS]
    lines.append(
        "위에 적은 방위·색·지형은 '이 사람이 어느 기운을 보태면 좋은가'라는 "
        "명리의 결론이지, 터의 감정이 아닙니다. 둘을 합치려면 터 쪽 정보를 "
        "별도로 측정한 다음 함께 보아야 합니다."
    )
    return lines


def read_geomancy(features: Features) -> GeomancyReading:
    """`personal_affinity` 의 별칭. 보고서에서 부르는 이름."""
    return personal_affinity(features)
