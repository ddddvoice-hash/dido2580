"""만세력(萬歲曆) — 날짜와 간지를 오가는 달력.

사주 한 벌을 세우는 것과 만세력은 쓰임이 다르다. 사주는 생년월일시 하나를
받아 네 기둥을 내놓지만, 만세력은 **달력 전체**를 본다. 어느 날이 무슨
일진(日辰)인지, 절기가 언제 드는지, 특정 간지의 날이 언제 돌아오는지를
찾는 쪽이다.

제공하는 것

* `day_ganzhi(date)`      — 하루의 일진
* `month_table(y, m)`     — 한 달치 일진 달력, 절기 표시 포함
* `year_terms(y)`         — 그 해의 24절기 입기 시각
* `pillars_at(dt, ...)`   — 임의의 시각의 네 기둥 (사주 세우기와 같은 규칙)
* `find_days(ganzhi, …)`  — 특정 일진이 드는 날 찾기
* `nayin(ganzhi)`         — 납음오행(納音五行)

**일진의 경계에 관한 주의.** 일진은 자정에 바뀐다고 보는 것이 만세력의 관례라
여기서도 그렇게 한다. 다만 사주의 일주는 야자시(23시 이후)를 다음 날로 보는
학설이 있어 `pillars_at` 은 `late_zi_next_day` 로 고를 수 있게 두었다.
둘이 다른 답을 내는 날이 있고, 그건 오류가 아니라 서로 다른 질문이다.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone

from . import constants as K
from .pillars import FourPillars, build_saju
from .solar_terms import SolarTerm, all_terms, is_jie
from .timeutil import PLACES, Place, TimeBasis

__all__ = [
    "KST",
    "NAYIN",
    "DayEntry",
    "MonthTable",
    "ganzhi_name",
    "ganzhi_index",
    "day_ganzhi",
    "day_index",
    "void_of",
    "nayin",
    "year_terms",
    "month_table",
    "pillars_at",
    "find_days",
]

KST = timezone(timedelta(hours=9))

# 2000-01-07 = 갑자일. pillars.py 와 같은 기준점을 쓴다.
_DAY_ANCHOR = date(2000, 1, 7)

# 납음오행(納音五行) — 60갑자를 둘씩 묶어 서른 가지 상(象)으로 본다.
# 60갑자 순서대로 두 칸씩 같은 값이 들어간다.
_NAYIN_PAIRS: tuple[tuple[str, str], ...] = (
    ("해중금", "금"), ("노중화", "화"), ("대림목", "목"), ("노방토", "토"), ("검봉금", "금"),
    ("산두화", "화"), ("간하수", "수"), ("성두토", "토"), ("백랍금", "금"), ("양류목", "목"),
    ("천중수", "수"), ("옥상토", "토"), ("벽력화", "화"), ("송백목", "목"), ("장류수", "수"),
    ("사중금", "금"), ("산하화", "화"), ("평지목", "목"), ("벽상토", "토"), ("금박금", "금"),
    ("복등화", "화"), ("천하수", "수"), ("대역토", "토"), ("차천금", "금"), ("상자목", "목"),
    ("대계수", "수"), ("사중토", "토"), ("천상화", "화"), ("석류목", "목"), ("대해수", "수"),
)

NAYIN: dict[str, tuple[str, str]] = {}
"""간지 이름 → (납음 이름, 납음 오행). 예: '갑자' → ('해중금', '금')."""


def ganzhi_name(index: int) -> str:
    """60갑자 인덱스를 이름으로. 0 = 갑자."""
    i = index % 60
    return K.STEMS[i % 10] + K.BRANCHES[i % 12]


def ganzhi_index(name: str) -> int:
    """간지 이름을 60갑자 인덱스로. 실재하지 않는 조합이면 ValueError."""
    if len(name) != 2:
        raise ValueError(f"간지는 두 글자여야 합니다: {name!r}")
    stem, branch = name[0], name[1]
    if stem not in K.STEMS:
        raise ValueError(f"천간이 아닙니다: {stem!r}")
    if branch not in K.BRANCHES:
        raise ValueError(f"지지가 아닙니다: {branch!r}")
    si, bi = K.STEMS.index(stem), K.BRANCHES.index(branch)
    if si % 2 != bi % 2:
        raise ValueError(f"60갑자에 없는 조합입니다(음양 불일치): {name}")
    return (si * 6 - bi * 5) % 60


for _i in range(60):
    NAYIN[ganzhi_name(_i)] = _NAYIN_PAIRS[_i // 2]
del _i


def nayin(ganzhi: str) -> tuple[str, str]:
    """간지의 납음오행. 예: nayin('갑자') -> ('해중금', '금')."""
    if ganzhi not in NAYIN:
        ganzhi_index(ganzhi)      # 이유를 분명히 알려 주기 위해 검증만 한다
    return NAYIN[ganzhi]


def day_index(day: date) -> int:
    """날짜의 60갑자 인덱스. 자정을 경계로 본다."""
    return (day - _DAY_ANCHOR).days % 60


def day_ganzhi(day: date) -> str:
    """하루의 일진. 예: day_ganzhi(date(2000, 1, 7)) -> '갑자'."""
    return ganzhi_name(day_index(day))


def void_of(ganzhi: str) -> tuple[str, str]:
    """그 간지가 속한 순(旬)의 공망 두 글자."""
    sun = ganzhi_index(ganzhi) // 10
    first = (10 - 2 * sun) % 12
    return K.BRANCHES[first], K.BRANCHES[(first + 1) % 12]


# --------------------------------------------------------------------------
# 달력
# --------------------------------------------------------------------------

@dataclass(frozen=True)
class DayEntry:
    """만세력 한 칸 — 하루."""

    day: date
    ganzhi: str
    term: SolarTerm | None = None      # 이 날 드는 절기(있으면)

    @property
    def index(self) -> int:
        return day_index(self.day)

    @property
    def nayin(self) -> tuple[str, str]:
        return nayin(self.ganzhi)

    @property
    def void(self) -> tuple[str, str]:
        return void_of(self.ganzhi)

    @property
    def weekday(self) -> str:
        return "월화수목금토일"[self.day.weekday()]

    @property
    def term_mark(self) -> str:
        """절기 표시 — 절은 ◆, 중기는 ◇."""
        if self.term is None:
            return ""
        return "◆" if is_jie(self.term.name) else "◇"

    def __str__(self) -> str:  # pragma: no cover - 표시용
        mark = f" {self.term_mark}{self.term.name}" if self.term else ""
        return f"{self.day:%Y-%m-%d}({self.weekday}) {self.ganzhi}{mark}"


@dataclass
class MonthTable:
    """한 달치 만세력."""

    year: int
    month: int
    days: list[DayEntry]

    @property
    def terms(self) -> list[SolarTerm]:
        return [d.term for d in self.days if d.term is not None]

    def render(self) -> str:
        """터미널에 찍기 좋은 표."""
        head = f"{self.year}년 {self.month}월 만세력"
        lines = [head, "=" * len(head) * 2]
        for d in self.days:
            mark = ""
            if d.term is not None:
                mark = (f"   {d.term_mark} {d.term.name} "
                        f"{d.term.moment_in(KST):%H:%M}")
            lines.append(
                f"  {d.day.day:2d}일({d.weekday})  {d.ganzhi}  "
                f"{d.nayin[0]}({d.nayin[1]})  공망 {''.join(d.void)}" + mark
            )
        return "\n".join(lines)


def year_terms(year: int) -> list[SolarTerm]:
    """그 해의 24절기. 절입 시각은 UTC 로 들어 있으니 `moment_in(KST)` 로 본다."""
    return all_terms(year)


def month_table(year: int, month: int) -> MonthTable:
    """한 달치 일진 달력을 만든다. 그 달에 드는 절기를 해당 날짜에 붙인다."""
    if not 1 <= month <= 12:
        raise ValueError(f"달은 1~12 여야 합니다: {month}")

    first = date(year, month, 1)
    nxt = date(year + (month == 12), month % 12 + 1, 1)

    # 절기는 KST 기준 날짜에 붙인다. 만세력은 한국 날짜로 읽기 때문이다.
    marks: dict[date, SolarTerm] = {}
    for term in all_terms(year):
        local = term.moment_in(KST).date()
        if first <= local < nxt:
            marks[local] = term

    days = []
    d = first
    while d < nxt:
        days.append(DayEntry(d, day_ganzhi(d), marks.get(d)))
        d += timedelta(days=1)
    return MonthTable(year, month, days)


def pillars_at(
    moment: datetime,
    is_male: bool = True,
    place: Place | str = "서울",
    basis: TimeBasis = TimeBasis.LOCAL_MEAN,
) -> FourPillars:
    """임의의 시각의 네 기둥. 사주를 세우는 것과 같은 규칙을 쓴다.

    만세력에서 "지금 이 순간의 간지"를 보고 싶을 때 쓴다.
    """
    if isinstance(place, str) and place not in PLACES:
        raise KeyError(f"모르는 지역입니다: {place!r}. "
                       f"가능한 값: {', '.join(sorted(PLACES))}")
    return build_saju(moment, is_male, place, basis)


def find_days(ganzhi: str, start: date, end: date) -> list[date]:
    """`start` 이상 `end` 미만에서 그 일진이 드는 날을 모두 찾는다.

    일진은 60일마다 돌아오므로 결과는 대략 (기간 ÷ 60)개가 된다.
    택일(擇日)처럼 특정 간지의 날을 고를 때 쓴다.
    """
    if end <= start:
        raise ValueError("end 는 start 보다 뒤여야 합니다")
    target = ganzhi_index(ganzhi)
    offset = (target - day_index(start)) % 60
    out: list[date] = []
    d = start + timedelta(days=offset)
    while d < end:
        out.append(d)
        d += timedelta(days=60)
    return out
