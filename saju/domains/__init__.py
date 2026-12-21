"""운세 영역 플러그인 — 여덟 영역을 등록해 한자리에 모은다.

이 패키지를 import 하는 것만으로 모든 영역이 레지스트리에 올라간다.
영역을 추가하려면 모듈을 하나 만들어 `@register` 를 붙이고 아래 목록에
이름을 더하면 된다. 다른 곳은 손대지 않아도 된다.

영역의 순서(`order`)는 읽는 순서다. 공부·진학처럼 기초가 되는 것을 앞에,
직업·재물을 가운데, 관계와 자식을 뒤에 둔다.
"""

from __future__ import annotations

from ..features import Features
from .base import (
    REGISTRY,
    Domain,
    DomainReading,
    Finding,
    all_domains,
    get,
    register,
)

# import 자체가 등록이다. 각 모듈이 스스로 order 를 들고 있으므로
# 여기 적는 순서는 결과에 영향을 주지 않는다.
from . import (
    admission,
    career,
    children,
    love,
    marriage,
    occupation,
    study,
    wealth,
)

MODULES = (
    study, career, admission, occupation, wealth, love, marriage, children,
)
"""등록된 영역 모듈 — import 가 실제로 쓰였음을 분명히 해 두고, 영역을
하나씩 직접 부르고 싶을 때의 진입점이 된다."""

__all__ = [
    "MODULES",
    "REGISTRY",
    "Domain",
    "DomainReading",
    "Finding",
    "all_domains",
    "get",
    "register",
    "read_all",
]


def read_all(features: Features, only: list[str] | None = None) -> list[DomainReading]:
    """등록된 영역을 순서대로 읽는다.

    `only` 를 주면 그 영역만 읽는다. 영역 이름은 `all_domains()` 의 `key`.
    """
    domains = all_domains()
    if only:
        wanted = set(only)
        unknown = wanted - {d.key for d in domains}
        if unknown:
            raise KeyError(f"모르는 영역: {', '.join(sorted(unknown))}")
        domains = [d for d in domains if d.key in wanted]
    return [d.read(features) for d in domains]
