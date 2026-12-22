"""사주팔자 해석 패키지 — 여덟 영역과 만세력.

가장 짧은 사용법::

    from datetime import datetime
    from saju import read

    result = read(datetime(1990, 5, 15, 10, 30), is_male=True)
    print(result.report)              # 공부·두뇌직업 리포트
    print(result.full)                # 여덟 영역 전체 + 운세 + 방위

영역을 하나씩 꺼내 쓰려면::

    for reading in result.domains:
        print(reading.domain, reading.score, reading.headline)

    marriage = result.domain("결혼")
    print(marriage.extras["foreign_score"])     # 외국인 결혼 소지

사건의 시기만 보려면::

    from saju import event_timing
    for hit in event_timing(result.features, "결혼", 2026, 2046):
        print(hit.year, hit.grade, hit.reasons)

만세력은 사주와 무관하게 쓸 수 있다::

    from saju import month_table, day_ganzhi
    print(day_ganzhi(date(2026, 2, 19)))        # '갑자'
    print(month_table(2026, 2).render())

다루는 영역 — 공부, 진학, 두뇌직업, 직업운·관운, 재물운, 애정운,
결혼운(외국인 결혼·재혼 포함), 자식운. 여기에 운세(대운·세운·월운과 사건
시기), 음양오행, 합충형해파와 합화, 신살, 궁위, 용신, 방위까지 함께 본다.

**풍수에 관한 경계.** 풍수는 터를 보는 학문이라 생년월일시만으로는 집·땅의
길흉을 판단할 수 없다. 이 패키지가 내놓는 방위·색·지형은 용신에서 나온
'사람 쪽 친화성'이며, 터를 보려면 무엇이 더 필요한지는
`geomancy.site_limits()` 에 적어 두었다.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime

from .almanac import day_ganzhi, month_table, nayin, year_terms
from .analysis import AXES, CAREERS, Analysis, Career, CareerFit, analyze
from .compat import COUNTRIES, Country, CountryFit, PairCompat, country_fits, pair
from .domains import DomainReading, all_domains, read_all
from .features import Features, build_features
from .fortune import SIGNALS, TimingHit, event_timing, luck_periods
from .geomancy import GeomancyReading, read_geomancy, site_limits
from .lunar import LunarDate, from_lunar, to_lunar
from .narrative import (
    Affinities,
    Affinity,
    EraReading,
    Verdict,
    YearReading,
    affinities,
    new_year,
    overall,
    read_eras,
)
from .pillars import FourPillars, Pillar, build_saju
from .relations import find_relations
from .report import as_dict, full_dict, full_report, text_report
from .shinsal import find_shinsal
from .solar_terms import BACKEND, all_terms, solar_term_at
from .tenstars import Weights, element_profile, ten_god_of, ten_god_profile
from .timeutil import PLACES, Place, TimeBasis
from .tojeong import Hexa, tojeong
from .yongsin import determine_yongsin

__version__ = "2.1.0"

__all__ = [
    "AXES",
    "Affinities",
    "Affinity",
    "Analysis",
    "BACKEND",
    "CAREERS",
    "COUNTRIES",
    "Career",
    "CareerFit",
    "Country",
    "CountryFit",
    "DomainReading",
    "EraReading",
    "Features",
    "FourPillars",
    "GeomancyReading",
    "Hexa",
    "LunarDate",
    "PLACES",
    "PairCompat",
    "Pillar",
    "Place",
    "Reading",
    "SIGNALS",
    "TimeBasis",
    "TimingHit",
    "Verdict",
    "Weights",
    "YearReading",
    "affinities",
    "all_domains",
    "all_terms",
    "analyze",
    "as_dict",
    "build_features",
    "build_saju",
    "country_fits",
    "day_ganzhi",
    "determine_yongsin",
    "element_profile",
    "event_timing",
    "find_relations",
    "find_shinsal",
    "from_lunar",
    "full_dict",
    "full_report",
    "luck_periods",
    "month_table",
    "nayin",
    "new_year",
    "overall",
    "pair",
    "read",
    "read_all",
    "read_eras",
    "read_geomancy",
    "site_limits",
    "solar_term_at",
    "ten_god_of",
    "ten_god_profile",
    "text_report",
    "to_lunar",
    "tojeong",
    "year_terms",
    "__version__",
]


@dataclass
class Reading:
    """사주 · 지표 · 영역별 해석 · 리포트를 한 번에 담은 결과.

    `analysis` 와 `report` 는 공부·두뇌직업에 한정된 기존 결과이고,
    `features` 와 `domains` 가 여덟 영역 전체의 입구다. 둘 다 들고 있는 이유는
    기존 코드를 깨지 않기 위해서다.
    """

    saju: FourPillars
    features: Features
    analysis: Analysis
    report: str
    _domains: list[DomainReading] | None = field(default=None, repr=False)

    @property
    def domains(self) -> list[DomainReading]:
        """여덟 영역의 해석. 호출할 때마다 다시 계산하지 않도록 한 번만 만든다."""
        if self._domains is None:
            self._domains = read_all(self.features)
        return self._domains

    def domain(self, key: str) -> DomainReading:
        """영역 하나를 이름으로 꺼낸다. 예: `reading.domain("결혼")`."""
        only = read_all(self.features, only=[key])
        return only[0]

    @property
    def full(self) -> str:
        """여덟 영역 전체 리포트."""
        return full_report(self.features)

    @property
    def geomancy(self) -> GeomancyReading:
        """용신 기준 방위 친화성. 터를 보는 풍수가 아니다."""
        return read_geomancy(self.features)

    def timing(self, event: str, from_year: int, to_year: int) -> list[TimingHit]:
        """사건 하나의 시기. 가능한 이름은 `SIGNALS` 에 있다."""
        if event not in SIGNALS:
            raise KeyError(
                f"모르는 사건입니다: {event!r}. "
                f"가능한 값: {', '.join(SIGNALS)}"
            )
        return event_timing(self.features, event, from_year, to_year)

    @property
    def verdict(self) -> Verdict:
        """총평 — 여덟 영역을 가로질러 한 번에 적은 것."""
        return overall(self.features, domains=self.domains)

    @property
    def eras(self) -> list[EraReading]:
        """지나온 대운을 한 칸씩. 풀이가 맞는지 과거로 검증하는 자리다."""
        return read_eras(self.features)

    def year(self, year: int) -> YearReading:
        """한 해의 운세. 열두 달까지 함께 나온다."""
        return new_year(self.features, year)

    @property
    def affinities(self) -> Affinities:
        """가까이할 것과 멀리할 것."""
        return affinities(self.features)

    def tojeong(self, year: int) -> Hexa:
        """그 해의 토정비결 괘. 사주와는 다른 책이고 음력 생일로 뽑는다."""
        wall = self.saju.time_info.wall
        return tojeong(wall.date(), year)

    @property
    def countries(self) -> list[CountryFit]:
        """나라별로 기운이 맞는 정도. 그 나라 사람의 사주를 본 것은 아니다."""
        return country_fits(self.features)

    def compat(self, other: "Reading | Features") -> PairCompat:
        """다른 사람과의 궁합. `Reading` 이나 `Features` 어느 쪽이든 받는다."""
        them = other.features if isinstance(other, Reading) else other
        return pair(self.features, them)

    def to_dict(self) -> dict:
        return as_dict(self.analysis)

    def to_full_dict(self) -> dict:
        return full_dict(self.features)


def read(
    birth: datetime,
    is_male: bool,
    place: Place | str = "서울",
    basis: TimeBasis = TimeBasis.LOCAL_MEAN,
    hour_known: bool = True,
    **kwargs,
) -> Reading:
    """생년월일시 하나로 사주 세우기부터 리포트까지 끝낸다.

    Args:
        birth: 출생 시각(시계 시각 그대로).
        is_male: 대운 방향 판정에 쓴다.
        place: 출생지. 경도 보정에 쓴다.
        basis: 시각 보정 수준.
        hour_known: 출생 시각을 모르면 False.
        **kwargs: `build_saju` 에 그대로 넘어간다.
    """
    chart = build_saju(
        birth, is_male=is_male, place=place, basis=basis,
        hour_known=hour_known, **kwargs,
    )
    features = build_features(chart)
    result = analyze(chart)
    return Reading(
        saju=chart,
        features=features,
        analysis=result,
        report=text_report(result),
    )
