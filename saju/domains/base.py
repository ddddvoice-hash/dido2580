"""영역(領域) 공통 틀 — 모든 운세 영역이 따르는 모양.

영역을 플러그인으로 뺀 이유는 단순하다. 공부 하나만 볼 때는 모듈 하나로
충분했지만, 여덟 영역이 한 파일에 들어가면 수천 줄이 되고 어떤 근거가 어느
영역에 쓰이는지 아무도 추적하지 못한다.

그래서 각 영역은 `Domain` 하나를 내놓고, 그 안에서 `read(features)` 만 구현한다.
지표 계산은 이미 `features` 에서 끝나 있으므로 영역 모듈이 하는 일은 **해석뿐**이다.

영역 모듈이 지켜야 할 것

* 점수를 매길 때는 왜 그렇게 나왔는지 `Finding` 으로 남긴다. 근거 없는 숫자는
  내보내지 않는다.
* 단정하지 않는다. "~하기 쉽다", "~하는 편이다"로 쓴다. 전통 규칙을 옮긴
  것이지 일어날 일을 맞히는 것이 아니기 때문이다.
* 흉한 근거를 찾았으면 대응을 함께 적는다. 경고만 남기지 않는다.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Callable, Protocol

from ..features import Features

__all__ = ["Finding", "DomainReading", "Domain", "register", "REGISTRY", "get", "all_domains"]


@dataclass(frozen=True)
class Finding:
    """해석의 근거 한 조각."""

    label: str                 # 근거 이름 (예: "배우자궁 충")
    text: str                  # 무슨 뜻인지
    strength: str = "중"       # 강 / 중 / 약
    favourable: bool | None = None   # 유리(True) / 불리(False) / 중립(None)

    @property
    def mark(self) -> str:
        if self.favourable is True:
            return "+"
        if self.favourable is False:
            return "-"
        return "·"

    def __str__(self) -> str:  # pragma: no cover - 표시용
        return f"[{self.mark}{self.strength}] {self.label} — {self.text}"


@dataclass
class DomainReading:
    """한 영역의 해석 결과."""

    domain: str
    headline: str
    score: float | None
    findings: list[Finding] = field(default_factory=list)
    advice: list[str] = field(default_factory=list)
    timing_events: list[str] = field(default_factory=list)
    extras: dict[str, object] = field(default_factory=dict)

    @property
    def grade(self) -> str:
        if self.score is None:
            return "—"
        if self.score >= 70:
            return "매우 좋음"
        if self.score >= 60:
            return "좋음"
        if self.score >= 45:
            return "보통"
        if self.score >= 35:
            return "다소 약함"
        return "약함"

    def favourable(self) -> list[Finding]:
        return [f for f in self.findings if f.favourable is True]

    def unfavourable(self) -> list[Finding]:
        return [f for f in self.findings if f.favourable is False]

    def bar(self, width: int = 20) -> str:
        if self.score is None:
            return "·" * width
        filled = round(self.score / 100 * width)
        return "█" * filled + "·" * (width - filled)


class Reader(Protocol):
    def __call__(self, features: Features) -> DomainReading: ...


@dataclass(frozen=True)
class Domain:
    """영역 하나의 등록 정보."""

    key: str
    name: str
    summary: str
    reader: Reader
    order: int = 50

    def read(self, features: Features) -> DomainReading:
        return self.reader(features)


REGISTRY: dict[str, Domain] = {}


def register(key: str, name: str, summary: str, order: int = 50) -> Callable[[Reader], Reader]:
    """영역 해석 함수를 레지스트리에 등록하는 데코레이터."""

    def wrap(fn: Reader) -> Reader:
        if key in REGISTRY:
            raise ValueError(f"이미 등록된 영역입니다: {key}")
        REGISTRY[key] = Domain(key=key, name=name, summary=summary, reader=fn, order=order)
        return fn

    return wrap


def get(key: str) -> Domain:
    if key not in REGISTRY:
        raise KeyError(f"모르는 영역입니다: {key!r}. 등록된 것: {', '.join(sorted(REGISTRY))}")
    return REGISTRY[key]


def all_domains() -> list[Domain]:
    return sorted(REGISTRY.values(), key=lambda d: (d.order, d.key))


# --------------------------------------------------------------------------
# 영역 모듈이 함께 쓰는 작은 도구들
# --------------------------------------------------------------------------

def scale(value: float, low: float, high: float) -> float:
    """`value` 를 low~high 구간에서 0~100 으로 편다."""
    if high <= low:
        return 50.0
    return max(0.0, min(100.0, (value - low) / (high - low) * 100))


def blend(parts: list[tuple[float, float]]) -> float:
    """(점수, 가중치) 목록의 가중평균."""
    total = sum(w for _, w in parts) or 1.0
    return round(sum(v * w for v, w in parts) / total, 1)


# 재성·관성이 묻히는 고(庫) — 辰은 수의 고, 戌은 화의 고, 丑은 금의 고, 未는 목의 고
STORAGE_BRANCH = {"수": "진", "화": "술", "금": "축", "목": "미"}
