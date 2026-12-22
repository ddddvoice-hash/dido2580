"""총평·지나온 대운·신년운세·가까이할 것 — 계산을 말로 옮기는 층.

앞의 모듈들은 수치를 낸다. 오행 세력, 십성 비중, 축 점수, 용신, 사건 신호.
그 수치를 사람이 읽는 문장으로 바꾸는 일이 여기 모여 있다.

왜 따로 떼었나
--------------
영역 모듈(`domains/`)은 **한 영역 안의** 해석을 맡는다. 결혼운은 결혼만 본다.
그런데 "총평", "지나온 십 년", "내년 운세", "가까이할 것"은 영역을 가로지른다.
결혼운 모듈이 총평을 쓸 수는 없다. 그래서 영역 위에 한 층을 더 두었다.

이 층이 지키는 것
-----------------
* **단정하지 않는다.** 점수는 '치우침의 크기'이지 길흉의 확정이 아니다.
  등급도 "좋다"가 아니라 "순조로운 결"처럼 적는다.
* **근거를 함께 적는다.** 왜 그 문장이 나왔는지 말할 수 없으면 적지 않는다.
* **지나온 일로 검증하게 한다.** 사주 풀이가 맞는지 확인하는 가장 정직한
  방법은 이미 답이 나온 과거와 맞대어 보는 것이다. `read_eras` 가 지나온
  대운을 한 칸씩 적는 이유다.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date

from . import constants as K
from .domains import DomainReading, read_all
from .domains.base import Finding
from .features import AXES, Features
from .fortune import (
    SIGNALS,
    Period,
    annual_periods,
    event_timing,
    luck_periods,
    monthly_periods,
)
from .korean import josa
from .lunar import KST as KST_TZ
from .yongsin import COLOR, DIRECTION, NUMBERS, TERRAIN, YongsinResult, determine_yongsin

__all__ = [
    "fortune_score",
    "fortune_grade",
    "EraReading",
    "read_eras",
    "Verdict",
    "overall",
    "MonthLuck",
    "YearReading",
    "new_year",
    "Affinity",
    "Affinities",
    "affinities",
]


# --------------------------------------------------------------------------
# 일반 운 점수 — 사건이 아니라 '그 구간이 순조로운가'
# --------------------------------------------------------------------------

def fortune_score(features: Features, period: Period, yongsin: YongsinResult) -> float:
    """한 구간이 이 사주에 순한지 거친지를 0~100으로.

    `fortune.period_score` 는 **사건별** 신호표를 쓴다. 결혼에 좋은 구간과
    재물에 좋은 구간은 다르기 때문이다. 반면 여기는 사건을 가리지 않는
    일반 운이다. 기준은 하나 — **용신을 받치는가, 기신을 보태는가.**

    천간과 지지를 55:45로 본다. 드러난 일은 천간에서 먼저 오지만 실제
    바탕은 지지에 있어, 둘 다 무겁게 본다.
    """
    raw = 0.0
    for element, weight in ((period.pillar.stem_element, 0.55),
                            (period.pillar.branch_element, 0.45)):
        if element == yongsin.primary:
            raw += 1.0 * weight
        elif element == yongsin.secondary:
            raw += 0.6 * weight
        elif element in yongsin.avoid:
            raw -= 0.9 * weight

    rel = period.day_branch_relation
    if rel == "충":
        raw -= 0.35
    elif rel == "합":
        raw += 0.25
    elif rel == "형":
        raw -= 0.25
    elif rel in ("해", "원진"):
        raw -= 0.15

    if period.month_branch_relation == "충":
        raw -= 0.20
    elif period.month_branch_relation == "합":
        raw += 0.10

    if period.pillar.branch in features.void:
        raw -= 0.20          # 운의 지지가 공망이면 결과가 늦게 맺힌다

    return round(max(0.0, min(100.0, 50 + raw * 28)), 1)


def fortune_grade(score: float) -> str:
    """일반 운 점수를 말로. 길흉이 아니라 '결'로 적는다."""
    if score >= 68:
        return "순조로운 결"
    if score >= 58:
        return "받쳐 주는 결"
    if score >= 44:
        return "그저 그런 결"
    if score >= 34:
        return "더딘 결"
    return "고단한 결"


def _wind_tag(period: Period, yongsin: YongsinResult) -> str:
    """순풍 / 반반 / 역풍 — 용신 대 기신의 수로만 가른다."""
    elements = (period.pillar.stem_element, period.pillar.branch_element)
    good = sum(1 for e in elements if e in (yongsin.primary, yongsin.secondary))
    bad = sum(1 for e in elements if e in yongsin.avoid)
    if good > bad:
        return "순풍"
    if bad > good:
        return "역풍"
    return "반반"


# --------------------------------------------------------------------------
# 지나온 대운
# --------------------------------------------------------------------------

# 사건마다 의미가 생기는 나이. 여덟 살 아이에게 결혼·이혼 신호를 띄우는 것은
# 셈이 아니라 잡음이다. 시기 엔진은 나이를 모르므로 여기서 잘라 준다.
EVENT_FROM_AGE: dict[str, int] = {
    "결혼": 18, "이혼": 20, "재혼": 25, "연애": 15,
    "자식": 18, "진학": 8, "재물": 18, "출세": 20,
}

_DAY_REL_NOTE = {
    "충": "사는 곳이나 곁의 사람이 바뀌기 쉬운",
    "합": "사람이 붙고 관계가 묶이는",
    "형": "가까운 사이를 자꾸 따지게 되는",
    "해": "가까운 관계가 은근히 깎이는",
    "원진": "까닭 없이 곁이 불편해지는",
    "파": "맺었던 것이 한 번 틀어지는",
}
_MONTH_REL_NOTE = {
    "충": "터전과 소속이 한 번 뒤집히기 쉬운",
    "합": "소속이 단단해지는 대신 발이 묶이기도 하는",
    "형": "몸담은 자리에서 시비가 붙기 쉬운",
    "해": "몸담은 자리가 껄끄러워지기 쉬운",
    "원진": "조직과 까닭 없이 어긋나기 쉬운",
    "파": "자리가 한 번 깨지는",
}


@dataclass(frozen=True)
class EraReading:
    """대운 한 칸의 풀이."""

    period: Period
    when: str                    # 지나옴 / 지금 / 아직
    start_age: float
    from_year: int
    to_year: int
    tag: str                     # 순풍 / 반반 / 역풍
    score: float
    text: str
    marks: list[str] = field(default_factory=list)
    hits: list[tuple[str, int, str]] = field(default_factory=list)

    @property
    def grade(self) -> str:
        return fortune_grade(self.score)

    def __str__(self) -> str:  # pragma: no cover - 표시용
        return (f"{self.start_age:.0f}~{self.start_age + 10:.0f}세 "
                f"{self.period.ganzhi} [{self.tag}] {self.text}")


def _tense(when: str, past: str, now: str, ahead: str) -> str:
    return past if when == "지나옴" else (now if when == "지금" else ahead)


def _era_text(features: Features, era_when: str, period: Period,
              yongsin: YongsinResult) -> str:
    t = lambda p, n, a: _tense(era_when, p, n, a)  # noqa: E731
    parts = [
        f"천간은 {period.stem_god}, 지지는 {period.branch_god}. "
        f"{K.TEN_GOD_LIFE[period.stem_god]} 쪽 일이 앞"
        + t("섰던 십 년입니다.", "서는 십 년입니다.", "설 십 년입니다.")
    ]

    elements = (period.pillar.stem_element, period.pillar.branch_element)
    good = [e for e in elements if e in (yongsin.primary, yongsin.secondary)]
    bad = [e for e in elements if e in yongsin.avoid]
    if len(good) > len(bad):
        parts.append(
            f"용신 {josa(yongsin.primary, '을')} 받치는 오행이 들어 있어, "
            "애써 돌리지 않아도 일이 굴러가"
            + t("던 자리입니다.", "는 자리입니다.", "는 자리입니다.")
        )
    elif len(bad) > len(good):
        parts.append(
            f"피해야 할 {'·'.join(dict.fromkeys(bad))} 기운이 들어, "
            "같은 노력에 결과가 덜 붙"
            + t("던 자리입니다. 그때 크게 벌렸다면 그쪽에서 샜을 것입니다.",
                "는 자리입니다. 벌리기보다 지키는 쪽이 낫습니다.",
                "을 자리입니다. 벌리기보다 지키는 쪽이 낫습니다.")
        )
    else:
        parts.append("용신과 기신이 한 칸에 섞여 들어, 좋고 나쁨이 번갈아 오"
                     + t("던 십 년입니다.", "는 십 년입니다.", "는 십 년입니다."))

    if period.day_branch_relation:
        note = _DAY_REL_NOTE.get(period.day_branch_relation, "가까운 관계가 움직이는")
        parts.append(f"일지(나와 배우자의 자리)를 {period.day_branch_relation}하니, "
                     f"{note} 십 년" + t("이었습니다.", "입니다.", "입니다."))
    if period.month_branch_relation:
        note = _MONTH_REL_NOTE.get(period.month_branch_relation, "몸담은 자리가 움직이는")
        parts.append(f"월지(부모·직장의 자리)를 {period.month_branch_relation}하니, "
                     f"{note} 결" + t("이었습니다.", "입니다.", "입니다."))
    if period.pillar.branch in features.void:
        parts.append("운의 지지가 공망이라, 벌어진 일이 바로 결과로 맺히지 않고 "
                     "한 박자 늦게 드러나" + t("던 십 년입니다.", "는 십 년입니다.", "는 십 년입니다."))

    return " ".join(parts)


def read_eras(
    features: Features,
    yongsin: YongsinResult | None = None,
    today_year: int | None = None,
    ahead: int = 2,
) -> list[EraReading]:
    """지나온 대운을 한 칸씩 풀고, 아직 오지 않은 몇 칸을 덧붙인다.

    Args:
        yongsin: 미리 구해 둔 용신. 없으면 여기서 구한다.
        today_year: 기준 연도. 없으면 오늘.
        ahead: 아직 오지 않은 대운을 몇 칸까지 함께 적을지.
    """
    yongsin = yongsin or determine_yongsin(features)
    today_year = today_year or date.today().year
    birth_year = features.saju.time_info.wall.year
    age = today_year - birth_year

    # 지나간 해의 사건 신호 — 나이 하한을 두고 센다
    past_hits: dict[str, list] = {}
    for event in SIGNALS:
        y0 = birth_year + EVENT_FROM_AGE.get(event, 15)
        past_hits[event] = (
            event_timing(features, event, y0, today_year - 1, top=6)
            if y0 <= today_year - 1 else []
        )

    out: list[EraReading] = []
    for period in luck_periods(features):
        start = period.start_age
        if start is None:                     # pragma: no cover - 대운은 항상 나이를 갖는다
            continue
        if start <= age < start + 10:
            when = "지금"
        elif start + 10 <= age:
            when = "지나옴"
        else:
            when = "아직"
            if len([e for e in out if e.when == "아직"]) >= ahead:
                break

        y0 = birth_year + round(start)
        y1 = y0 + 10

        hits: list[tuple[str, int, str]] = []
        if when != "아직":
            for event, found in past_hits.items():
                inside = [h for h in found if y0 <= h.year < y1]
                if inside:
                    best = max(inside, key=lambda h: h.score)
                    hits.append((event, best.year, best.grade))
            hits.sort(key=lambda t: -next(
                h.score for h in past_hits[t[0]] if h.year == t[1]))
            hits = hits[:6]

        marks: list[str] = []
        if period.is_dohwa:
            marks.append("도화가 동함 — 사람이 모이고 눈에 띄는 결")
        if period.is_yeokma:
            marks.append("역마가 동함 — 옮기고 떠나는 결")

        out.append(EraReading(
            period=period, when=when, start_age=start, from_year=y0, to_year=y1,
            tag=_wind_tag(period, yongsin),
            score=fortune_score(features, period, yongsin),
            text=_era_text(features, when, period, yongsin),
            marks=marks, hits=hits,
        ))
    return out


# --------------------------------------------------------------------------
# 총평
# --------------------------------------------------------------------------

_STRENGTH_NOTE = {
    "신강": "나를 돕는 기운이 넉넉해, 벌이고 겨루는 쪽에서 살아납니다. "
            "받쳐 주기를 기다리기보다 먼저 쓰는 쪽이 맞습니다.",
    "중화신강": "돕는 쪽이 조금 더 센 균형입니다. 무리하지 않는 선에서 "
                "먼저 움직이는 쪽이 결과가 붙습니다.",
    "중화": "돕는 기운과 빼는 기운이 비슷합니다. 한쪽으로 쏠린 사주보다 "
            "상황을 가리지 않고 두루 적응하는 편입니다.",
    "중화신약": "빼는 쪽이 조금 더 셉니다. 혼자 다 떠안기보다 받쳐 줄 사람과 "
                "구조를 먼저 만드는 쪽이 낫습니다.",
    "신약": "나를 빼 가는 기운이 셉니다. 약한 것이 아니라 **받쳐 줄 것이 먼저 "
            "필요한 구조**입니다. 혼자 밀어붙이면 결과보다 소모가 큽니다.",
}


@dataclass(frozen=True)
class Verdict:
    """총평 — 여덟 영역을 가로질러 한 사람을 한 번에 적은 것."""

    headline: str
    summary: str
    nature: list[str] = field(default_factory=list)
    strengths: list[Finding] = field(default_factory=list)
    cautions: list[Finding] = field(default_factory=list)
    arc: str = ""
    closing: str = ""

    def __str__(self) -> str:  # pragma: no cover - 표시용
        return f"{self.headline}\n{self.summary}"


def overall(
    features: Features,
    yongsin: YongsinResult | None = None,
    domains: list[DomainReading] | None = None,
    today_year: int | None = None,
) -> Verdict:
    """총평. 영역별 점수와 지표를 한 사람의 이야기로 모은다."""
    yongsin = yongsin or determine_yongsin(features)
    domains = domains if domains is not None else read_all(features)
    today_year = today_year or date.today().year

    saju, el, gods = features.saju, features.elements, features.gods
    scored = [d for d in domains if d.score is not None]
    thick = max(scored, key=lambda d: d.score) if scored else None
    thin = min(scored, key=lambda d: d.score) if scored else None
    top_axes = features.axes.top(3)
    low_axes = features.axes.bottom(2)
    group = gods.dominant_group

    headline = (
        f"{saju.day_master}({el.day_master_element}) 일간, {el.strength_label}. "
        f"{group}이 두텁고 용신은 {yongsin.primary}입니다."
    )

    summary = (
        f"{el.day_master_element} 기운으로 태어나 {saju.month.branch}월에 났고, "
        f"{el.dominant} 기운이 가장 두텁습니다. "
        f"{_STRENGTH_NOTE.get(el.strength_label, '')} "
        f"{group}이 {gods.group_percent[group]:.0f}%로 가장 두터우니 "
        f"{K.GROUP_MEANING[group]} 쪽으로 삶이 기웁니다. "
        f"필요한 기운은 {yongsin.primary}이고 {josa(yongsin.method, '으로')} 잡았습니다."
    )
    if thick and thin:
        summary += (f" 여덟 영역 중에서는 {josa(thick.domain, '이')} {thick.score:.0f}점으로 "
                    f"가장 두껍고, {josa(thin.domain, '이')} {thin.score:.0f}점으로 가장 얇습니다.")

    nature = [
        f"오행 — {josa(el.dominant, '이')} {el.percent[el.dominant]:.0f}%로 가장 두텁습니다."
        + (f" {josa('·'.join(el.missing), '이')} 거의 없어 그쪽 일은 애써 채워야 합니다."
           if el.missing else " 다섯 기운이 모두 들어 빠진 쪽이 없습니다."),
        f"십성 — {josa(group, '이')} 앞서고 {josa(gods.weakest_group, '이')} 가장 얇습니다. "
        f"{K.GROUP_MEANING[group]} 쪽이 평생의 주제가 되기 쉽습니다.",
        f"음양 — {features.yinyang.label}. {features.yinyang.note}",
        "타고난 결 — " + ", ".join(f"{name}({score:.0f})" for name, score in top_axes)
        + f"이 앞서고, {josa(', '.join(name for name, _ in low_axes), '은')} 뒤에 섭니다.",
    ]
    if features.relations.items:
        kinds = sorted({x.kind for x in features.relations.items})
        nature.append(f"관계 — 원국 안에 {josa('·'.join(kinds), '이')} 들어 글자끼리 서로 건드립니다. "
                      "한자리에 가만히 두기보다 움직임이 잦은 구조입니다.")
    else:
        nature.append("관계 — 글자끼리 맺거나 부딪치는 것이 없습니다. "
                      "네 기둥이 서로 간섭하지 않아 기복이 적은 대신 변화도 더딥니다.")

    strengths: list[Finding] = []
    for name, score in top_axes:
        strengths.append(Finding(
            label=name, text=f"{AXES.get(name, name)} ({score:.0f}점)",
            strength="강" if score >= 70 else "중", favourable=True))
    if thick:
        strengths.append(Finding(
            label=f"{thick.domain} 영역", text=thick.headline,
            strength="중", favourable=True))

    cautions: list[Finding] = []
    for name, score in low_axes:
        cautions.append(Finding(
            label=f"{name} 부족",
            text=f"{AXES.get(name, name)} 쪽이 {score:.0f}점으로 얇습니다. "
                 "타고나 메우기보다 방법과 습관으로 대신하는 편이 빠릅니다.",
            strength="중", favourable=False))
    for element in el.missing:
        cautions.append(Finding(
            label=f"{element} 거의 없음 ({el.percent[element]:.1f}%)",
            text=f"{element} 기운이 거의 없어 {TERRAIN[element]} 쪽 일과 "
                 f"{DIRECTION[element]} 방위가 낯설게 느껴지기 쉽습니다. "
                 "없다고 못 쓰는 것은 아니고, 저절로 되지 않으니 일부러 들여야 한다는 뜻입니다.",
            strength="약", favourable=False))
    # 영역마다 가장 센 것 하나씩만 가져온다. 다 담으면 첫 영역(공부운)이
    # 여섯 자리를 혼자 차지해, 총평이 한 영역의 상세로 쪼그라든다.
    for d in domains:
        strong = [f for f in d.unfavourable() if f.strength == "강"]
        if strong:
            f = strong[0]
            cautions.append(Finding(label=f"{d.domain} — {f.label}",
                                    text=f.text, strength="강", favourable=False))
    cautions = cautions[:6]

    eras = read_eras(features, yongsin=yongsin, today_year=today_year, ahead=3)
    fair = [e for e in eras if e.tag == "순풍"]
    rough = [e for e in eras if e.tag == "역풍"]
    arc_parts = []
    if fair:
        arc_parts.append("순한 십 년은 "
                         + ", ".join(f"{e.start_age:.0f}세" for e in fair) + " 무렵에 섭니다")
    if rough:
        arc_parts.append("버티는 십 년은 "
                         + ", ".join(f"{e.start_age:.0f}세" for e in rough) + " 무렵입니다")
    now = next((e for e in eras if e.when == "지금"), None)
    if now:
        arc_parts.append(f"지금은 {now.start_age:.0f}~{now.start_age + 10:.0f}세 "
                         f"{now.period.ganzhi} 대운 안에 있고 {now.tag}입니다")
    arc = ". ".join(arc_parts) + ("." if arc_parts else "")

    closing = (
        f"요약하면 — {josa(yongsin.primary, '을')} 늘리고 "
        f"{josa('·'.join(yongsin.avoid), '을')} 줄이는 것이 이 사주의 한 줄 처방입니다. "
        f"방위는 {yongsin.direction}, 색은 {yongsin.color}, 숫자는 "
        f"{'·'.join(map(str, yongsin.numbers))}입니다. "
        "다만 이 모든 것은 성향과 압력을 읽은 것이지 일어날 일을 정한 것이 아닙니다."
    )
    return Verdict(headline=headline, summary=summary, nature=nature,
                   strengths=strengths, cautions=cautions, arc=arc, closing=closing)


# --------------------------------------------------------------------------
# 신년운세
# --------------------------------------------------------------------------

_YEAR_GOD_DO = {
    "비견": "같이 할 사람을 찾는 해입니다. 혼자 끌기보다 몫을 나눠 맡기는 쪽이 멀리 갑니다.",
    "겁재": "겨루는 자리에서 올라가는 해입니다. 다만 몫을 미리 글로 적어 두십시오.",
    "식신": "만들어 내놓기에 좋은 해입니다. 미뤄 둔 것을 형태로 꺼내십시오.",
    "상관": "말과 글이 멀리 가는 해입니다. 하고 싶은 말을 할 자리를 만드십시오.",
    "편재": "크게 움직이는 돈과 기회가 드는 해입니다. 넓게 보되 한 번에 다 걸지 마십시오.",
    "정재": "또박또박 쌓는 해입니다. 큰 한 방보다 작은 반복이 결과를 냅니다.",
    "편관": "압박이 들어오는 해입니다. 피하기보다 일정과 체력으로 막아 내십시오.",
    "정관": "자리와 자격이 들어오는 해입니다. 시험·승진·계약처럼 공식적인 것을 올리십시오.",
    "편인": "남다른 쪽을 파기 좋은 해입니다. 남들이 안 보는 자료에 길이 있습니다.",
    "정인": "배우고 받쳐지는 해입니다. 자격·학위·스승을 들이기에 좋습니다.",
}
_YEAR_GOD_DONT = {
    "비견": "동업과 보증, 빌려주는 돈. 같은 편이 내 몫을 가져가기 쉬운 해입니다.",
    "겁재": "동업·보증·공동명의. 말로만 한 약속이 가장 크게 샙니다.",
    "식신": "벌여 놓고 마무리를 미루는 것. 시작은 쉽고 끝이 어려운 해입니다.",
    "상관": "윗사람과의 정면 논쟁과 구설. 옳은 말이 미운털이 되기 쉽습니다.",
    "편재": "한 번에 거는 큰 투자와 보증. 들어온 만큼 빠르게 나갑니다.",
    "정재": "욕심내 범위를 넓히는 것. 지금 쥔 것을 지키는 해입니다.",
    "편관": "무리한 일정과 밤샘. 사고와 건강 쪽을 먼저 챙기십시오.",
    "정관": "규정을 가볍게 넘기는 것. 절차와 기록을 남기지 않으면 뒤에 걸립니다.",
    "편인": "자료만 모으고 결과를 내지 않는 것. 완벽하게 하려다 아무것도 못 냅니다.",
    "정인": "받는 데 익숙해져 미루는 것. 편한 자리가 길어지면 다음이 늦습니다.",
}


@dataclass(frozen=True)
class MonthLuck:
    """세운 안의 한 달. 달력 달이 아니라 절기 달이다."""

    order: int               # 0 = 인월
    branch: str
    ganzhi: str
    start: date
    end: date
    score: float
    stem_god: str
    branch_god: str
    note: str

    @property
    def grade(self) -> str:
        return fortune_grade(self.score)

    @property
    def label(self) -> str:
        return (f"{self.branch}월 "
                f"({self.start.month}/{self.start.day}~{self.end.month}/{self.end.day})")

    def __str__(self) -> str:  # pragma: no cover - 표시용
        return f"{self.label} {self.ganzhi} {self.grade}"


@dataclass(frozen=True)
class YearReading:
    """한 해의 운세."""

    year: int
    ganzhi: str
    zodiac: str
    stem_god: str
    branch_god: str
    score: float          # 대운과 세운을 반씩 본 그 해의 점수
    annual_score: float   # 세운 하나만 본 점수
    luck_score: float     # 그 해가 걸쳐 있는 대운의 점수
    luck_ganzhi: str      # 그 대운의 간지
    headline: str
    body: str
    months: list[MonthLuck] = field(default_factory=list)
    events: list[tuple[str, int, str, list[str]]] = field(default_factory=list)
    do: list[str] = field(default_factory=list)
    dont: list[str] = field(default_factory=list)

    @property
    def grade(self) -> str:
        return fortune_grade(self.score)

    @property
    def best_months(self) -> list[MonthLuck]:
        return sorted(self.months, key=lambda m: -m.score)[:3]

    @property
    def hard_months(self) -> list[MonthLuck]:
        return sorted(self.months, key=lambda m: m.score)[:2]

    def __str__(self) -> str:  # pragma: no cover - 표시용
        return f"{self.year}년 {self.ganzhi} — {self.grade}"


def _month_spans(year: int) -> list[tuple[date, date]]:
    """절기 달 열둘의 시작과 끝. 인월은 입춘에, 축월은 다음 해 소한에 시작한다."""
    from .solar_terms import solar_term_at

    starts = [solar_term_at(year, i).moment_in(KST_TZ).date()
              for i in range(11)]
    starts.append(solar_term_at(year + 1, 11).moment_in(KST_TZ).date())
    ends = starts[1:] + [solar_term_at(year + 1, 0).moment_in(KST_TZ).date()]
    return list(zip(starts, ends))


def new_year(
    features: Features,
    year: int,
    yongsin: YongsinResult | None = None,
) -> YearReading:
    """한 해의 운세 — 세운 하나를 열두 달까지 풀어 적는다.

    점수는 세운만 보지 않는다. 그 해는 대운 위에서 지나가므로, 「시기」가
    대운과 세운을 반씩 보는 것과 같은 잣대로 둘을 반씩 본다. 세운만 보면
    대운이 순풍인 해가 통째로 역풍으로 뒤집혀 읽힌다.
    """
    yongsin = yongsin or determine_yongsin(features)
    annual = annual_periods(features, year, 1)[0]
    annual_score = fortune_score(features, annual, yongsin)

    # 어느 대운에 걸친 해인지는 「시기」의 luck_for 와 똑같이 센다. 다른 잣대를
    # 쓰면 같은 절 안에서 점수는 을유, 신호의 근거는 갑신이라고 적히게 된다.
    birth_year = features.saju.time_info.wall.year
    age_in_year = year - birth_year
    luck = None
    for period in luck_periods(features):
        if period.start_age is not None and period.start_age <= age_in_year < period.start_age + 10:
            luck = period
            break
    luck_score = fortune_score(features, luck, yongsin) if luck else annual_score
    luck_ganzhi = luck.ganzhi if luck else ""
    score = (luck_score + annual_score) / 2

    headline = (
        f"{year}년 {annual.ganzhi}년 — 천간 {annual.stem_god}, "
        f"지지 {annual.branch_god}. {fortune_grade(score)}입니다."
    )

    body_parts = [
        f"{josa(annual.ganzhi, '이')} 들어오는 해입니다. "
        f"천간의 {annual.stem_god}은 {K.TEN_GOD_LIFE[annual.stem_god]} 쪽이고, "
        f"지지의 {annual.branch_god}은 {K.TEN_GOD_LIFE[annual.branch_god]} 쪽입니다."
    ]
    elements = (annual.pillar.stem_element, annual.pillar.branch_element)
    good = [e for e in elements if e in (yongsin.primary, yongsin.secondary)]
    bad = [e for e in elements if e in yongsin.avoid]
    if len(good) > len(bad):
        body_parts.append(f"용신 {josa(yongsin.primary, '을')} 받치는 "
                          f"{'·'.join(dict.fromkeys(good))} 기운이 들어, "
                          "벌여 둔 일이 제 속도를 내기 쉬운 해입니다.")
    elif len(bad) > len(good):
        body_parts.append(f"피해야 할 {'·'.join(dict.fromkeys(bad))} 기운이 들어, "
                          "같은 힘을 써도 결과가 덜 붙습니다. 새로 벌이기보다 "
                          "쥔 것을 다듬는 해로 쓰는 편이 낫습니다.")
    else:
        body_parts.append("용신과 기신이 함께 들어, 되는 일과 막히는 일이 "
                          "뚜렷이 갈리는 해입니다.")

    if annual.day_branch_relation:
        body_parts.append(
            f"세운이 일지를 {annual.day_branch_relation}합니다 — "
            f"{_DAY_REL_NOTE.get(annual.day_branch_relation, '가까운 관계가 움직이는')} 해입니다.")
    if annual.month_branch_relation:
        body_parts.append(
            f"세운이 월지를 {annual.month_branch_relation}합니다 — "
            f"{_MONTH_REL_NOTE.get(annual.month_branch_relation, '몸담은 자리가 움직이는')} 해입니다.")
    if annual.pillar.branch in features.void:
        body_parts.append("세운의 지지가 공망이라, 벌어진 일이 그 해 안에 결과로 "
                          "맺히지 않고 이듬해로 넘어가기 쉽습니다.")
    if annual.is_dohwa:
        body_parts.append("도화가 동해 사람이 모이고 눈에 띄는 해입니다.")
    if annual.is_yeokma:
        body_parts.append("역마가 동해 옮기고 떠나는 일이 잦은 해입니다.")

    months: list[MonthLuck] = []
    for order, (period, (start, end)) in enumerate(
            zip(monthly_periods(features, year), _month_spans(year))):
        m_score = fortune_score(features, period, yongsin)
        note = f"{period.stem_god}/{period.branch_god}"
        if period.day_branch_relation:
            note += f" · 일지 {period.day_branch_relation}"
        if period.month_branch_relation:
            note += f" · 월지 {period.month_branch_relation}"
        months.append(MonthLuck(
            order=order,                       # 0 = 인월(寅月), 입춘에 시작한다
            branch=period.pillar.branch, ganzhi=period.ganzhi,
            start=start, end=end, score=m_score,
            stem_god=period.stem_god, branch_god=period.branch_god, note=note,
        ))

    events: list[tuple[str, int, str, list[str]]] = []
    birth_year = features.saju.time_info.wall.year
    for event in SIGNALS:
        if year - birth_year < EVENT_FROM_AGE.get(event, 15):
            continue
        for hit in event_timing(features, event, year, year, top=1, min_score=55.0):
            events.append((event, hit.year, hit.grade, hit.reasons))

    do = [_YEAR_GOD_DO[annual.stem_god]]
    if annual.branch_god != annual.stem_god:
        do.append(_YEAR_GOD_DO[annual.branch_god])
    dont = [_YEAR_GOD_DONT[annual.stem_god]]
    if annual.branch_god != annual.stem_god:
        dont.append(_YEAR_GOD_DONT[annual.branch_god])
    best = sorted(months, key=lambda m: -m.score)[:3]
    do.append("달로 보면 " + ", ".join(m.label for m in best) + "이 가장 순합니다.")
    hard = sorted(months, key=lambda m: m.score)[:2]
    dont.append("반대로 " + ", ".join(m.label for m in hard)
                + "은 벌이기보다 지키는 달로 쓰십시오.")

    return YearReading(
        year=year, ganzhi=annual.ganzhi,
        zodiac=K.ZODIAC[K.BRANCHES.index(annual.pillar.branch)],
        stem_god=annual.stem_god, branch_god=annual.branch_god,
        score=score, annual_score=annual_score,
        luck_score=luck_score, luck_ganzhi=luck_ganzhi,
        headline=headline, body=" ".join(body_parts),
        months=months, events=events, do=do, dont=dont,
    )


# --------------------------------------------------------------------------
# 가까이할 것과 멀리할 것
# --------------------------------------------------------------------------

_SEASON_TIME = {
    "목": "봄, 그리고 새벽 3시~아침 7시",
    "화": "여름, 그리고 오전 9시~오후 1시",
    "토": "환절기(각 계절의 끝 18일), 그리고 오후 1시~3시",
    "금": "가을, 그리고 오후 3시~7시",
    "수": "겨울, 그리고 밤 9시~새벽 1시",
}
_FOOD = {
    "목": "신맛 — 푸른 잎채소, 보리·밀, 매실·식초",
    "화": "쓴맛 — 수수, 쑥갓·도라지, 커피·녹차, 붉은 것",
    "토": "단맛 — 기장·고구마, 호박·대추, 노란 것",
    "금": "매운맛 — 쌀, 무·양파·마늘, 배·도라지, 흰 것",
    "수": "짠맛 — 콩·검은깨, 미역·다시마, 젓갈, 검은 것",
}
_WORK = {
    "목": "교육·출판·기획·디자인·목재·섬유·원예 — 자라게 하고 펼치는 일",
    "화": "전기·전자·방송·조명·요식·예술·홍보 — 드러내고 비추는 일",
    "토": "부동산·건축·토목·농업·중개·행정 — 땅에 붙어 쌓는 일",
    "금": "금융·기계·법률·의료·귀금속·정밀가공 — 자르고 가리고 다듬는 일",
    "수": "유통·물류·수산·음료·연구·정보·외국 — 흐르고 스며드는 일",
}
_PEOPLE = {
    "목": "갑·을 일간(목)인 사람 — 띠로는 범·토끼",
    "화": "병·정 일간(화)인 사람 — 띠로는 뱀·말",
    "토": "무·기 일간(토)인 사람 — 띠로는 용·개·소·양",
    "금": "경·신 일간(금)인 사람 — 띠로는 원숭이·닭",
    "수": "임·계 일간(수)인 사람 — 띠로는 쥐·돼지",
}


@dataclass(frozen=True)
class Affinity:
    """가까이하거나 멀리할 것 하나."""

    kind: str       # 방위 / 색 / 숫자 / 때 / 일 / 터 / 음식 / 사람 / 습관
    item: str
    why: str

    def __str__(self) -> str:  # pragma: no cover - 표시용
        return f"[{self.kind}] {self.item} — {self.why}"


@dataclass(frozen=True)
class Affinities:
    """가까이할 것과 멀리할 것."""

    near: list[Affinity] = field(default_factory=list)
    far: list[Affinity] = field(default_factory=list)
    note: str = ""


def affinities(
    features: Features,
    yongsin: YongsinResult | None = None,
) -> Affinities:
    """용신과 원국의 구조에서 '무엇을 들이고 무엇을 덜까'를 뽑는다.

    방위·색·숫자는 용신에서 바로 나오고, 사람·일·습관은 원국의 구조에서
    나온다. 비겁이 두터운데 재성이 얇으면 동업이 샐 자리이고, 편인이 식신을
    누르면 자료만 모으다 끝나기 쉽다 — 그런 것들이다.
    """
    yongsin = yongsin or determine_yongsin(features)
    el = features.elements
    primary, second, avoid = yongsin.primary, yongsin.secondary, yongsin.avoid

    near = [
        Affinity("방위", DIRECTION[primary],
                 f"용신 {primary}의 방위입니다. 사는 곳·일터·책상이 향하는 쪽으로 씁니다."),
        Affinity("색", COLOR[primary], f"용신 {primary}의 색입니다. 옷·소품·화면처럼 자주 보는 것에 둡니다."),
        Affinity("숫자", "·".join(map(str, NUMBERS[primary])), f"{primary}의 수입니다. 고를 일이 있을 때 기웁니다."),
        Affinity("때", _SEASON_TIME[primary], f"{primary} 기운이 선 시기와 시간대입니다. 중요한 일을 이때로 미십시오."),
        Affinity("터", TERRAIN[primary], f"{primary}에 맞는 지형입니다."),
        Affinity("일", _WORK[primary], f"용신 {primary}의 성질에 맞는 분야입니다."),
        Affinity("음식", _FOOD[primary], f"{josa(primary, '을')} 북돋우는 맛입니다. 약이 아니라 기울기를 맞추는 정도로 봅니다."),
        Affinity("사람", _PEOPLE[primary], f"내게 없는 {primary} 기운을 끌고 오는 사람입니다."),
    ]
    if second:
        near.append(Affinity("방위", DIRECTION[second],
                             f"희신 {second}의 방위입니다. 용신 방위가 어려우면 이쪽으로 대신합니다."))
        near.append(Affinity("사람", _PEOPLE[second], f"희신 {second} 쪽 사람도 받쳐 줍니다."))

    far = []
    for element in avoid:
        far.append(Affinity("방위", DIRECTION[element],
                            f"기신 {element}의 방위입니다. 이미 넘치는 쪽이라 더 보태면 기울어집니다."))
        far.append(Affinity("색", COLOR[element], f"{element}의 색입니다. 주된 색으로 쓰지 않는 편이 낫습니다."))
    if avoid:
        far.append(Affinity("일", _WORK[avoid[0]],
                            f"기신 {avoid[0]} 쪽 분야입니다. 못 할 일은 아니지만 같은 노력에 결과가 덜 붙습니다."))
        far.append(Affinity("음식", _FOOD[avoid[0]], f"{avoid[0]}를 더 보태는 맛입니다. 치우치지 않을 정도로만."))

    # 구조에서 나오는 것들
    bigeop, jaeseong = features.group("비겁"), features.group("재성")
    if bigeop >= 28 and jaeseong <= 18:
        far.append(Affinity("습관", "동업·보증·돈 빌려주기",
                            f"비겁이 {bigeop:.0f}%인데 재성이 {jaeseong:.0f}%뿐입니다. "
                            "같은 편이 내 몫을 가져가는 비겁탈재(比劫奪財) 구조라, "
                            "말로만 한 약속이 가장 크게 샙니다. 글로 적어 두십시오."))
    if features.god("편인") >= 14 and features.god("식신") >= 7:
        far.append(Affinity("습관", "자료만 모으고 내놓지 않기",
                            "편인이 식신을 누르는 도식(倒食) 구조입니다. "
                            "완벽하게 하려다 아무것도 못 내기 쉬우니, 덜 된 채로 한 번 꺼내 보십시오."))
    if features.god("상관") >= 12 and features.group("관성") >= 20:
        far.append(Affinity("습관", "윗사람과의 정면 논쟁",
                            "상관견관(傷官見官) 구조입니다. 내용이 옳아도 전하는 방식에서 걸립니다. "
                            "말을 글로 바꾸고, 자리를 가려서 꺼내십시오."))
    if not el.is_strong and jaeseong >= 30:
        far.append(Affinity("습관", "혼자 다 떠안기",
                            f"재다신약(財多身弱) 쪽입니다. 재성이 {jaeseong:.0f}%로 두터운데 "
                            "내가 받치지 못하니, 기회가 짐이 됩니다. 사람을 쓰고 범위를 줄이십시오."))
        near.append(Affinity("사람", "일을 나눠 맡아 줄 사람",
                             "혼자 쥐는 것보다 몫을 나누는 쪽이 결과가 큽니다."))
    if features.god("정관") >= 8 and features.god("편관") >= 8:
        far.append(Affinity("습관", "여러 갈래를 한꺼번에 벌이기",
                            "관살혼잡(官殺混雜) 구조입니다. 성질이 다른 책임이 겹쳐 들면 "
                            "마음이 한 곳에 머물지 못합니다. 하나를 끝내고 다음을 잡으십시오."))
    if not el.is_strong:
        far.append(Affinity("습관", "밤샘과 과로",
                            f"{el.strength_label}입니다. 체력이 결과보다 먼저 바닥납니다. "
                            "일정을 길게 잡는 쪽이 오히려 빠릅니다."))
        near.append(Affinity("습관", "받쳐 줄 구조 먼저 만들기",
                             "인성(공부·자격·사람)을 먼저 들이면 같은 일이 덜 무겁습니다."))
    else:
        near.append(Affinity("습관", "먼저 벌이고 겨루기",
                             f"{el.strength_label}입니다. 기다리기보다 먼저 쓰는 쪽에서 살아납니다."))
        far.append(Affinity("습관", "편한 자리에 오래 머물기",
                            "받쳐 주는 기운이 이미 넉넉해, 더 받으면 늘어집니다."))

    if features.has_shinsal("역마"):
        near.append(Affinity("습관", "옮기고 떠나기",
                             "역마가 있습니다. 한곳에 오래 묶이면 오히려 탈이 납니다."))
    if features.has_shinsal("화개"):
        near.append(Affinity("때", "혼자 파고드는 시간",
                             "화개가 있습니다. 혼자 깊이 들어가는 시간이 실제 성과를 만듭니다."))
    if features.has_shinsal("도화") or features.has_shinsal("홍염"):
        near.append(Affinity("터", "사람이 모이는 자리",
                             "도화·홍염이 있습니다. 눈에 띄는 자리에서 기회가 옵니다."))
    if features.has_shinsal("천라지망"):
        far.append(Affinity("습관", "절차 없이 처리하기",
                            "천라지망이 있습니다. 규제·송사에 묶이기 쉬우니 "
                            "기록과 절차를 남겨 두십시오."))
    for element in el.missing:
        near.append(Affinity("일", _WORK[element],
                             f"{element} 기운이 거의 없습니다. 저절로 되지 않으니 "
                             "일부러 들이면 비어 있던 쪽이 채워집니다."))

    note = ("방위·색·숫자는 용신에서 바로 나온 것이고, 습관 쪽은 원국의 구조에서 "
            "나온 것입니다. 어느 것도 금기가 아니라 기울기입니다 — 기신 쪽 일을 "
            "하면 안 된다는 뜻이 아니라, 같은 노력에 결과가 덜 붙으니 그만큼 더 "
            "쳐야 한다는 뜻입니다.")
    return Affinities(near=near, far=far, note=note)
