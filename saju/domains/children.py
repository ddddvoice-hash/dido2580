"""자식운(子息運) — 자식과의 인연, 그리고 말년의 자리.

전통 명리에서 자식은 두 갈래로 본다.

* **자식성(子息星)** — 남자는 관성(官星), 여자는 식상(食傷). 내가 낳아 기르는
  것이냐(여자: 식상), 나를 이어 세우는 것이냐(남자: 관성)의 차이다.
* **자식궁(子息宮)** — 시주(時柱). 자식 자리이자 말년의 자리이기도 하다.
  그래서 이 영역의 해석은 노년의 모습과 겹쳐 읽는다.

특히 보는 것이 **도식(倒食, 효신탈식)** 이다. 인성이 식상을 극하는 구조로,
여자 사주에서 자식 자리가 눌리는 대표적인 형태로 본다. 남자는 반대로 식상이
관성을 치는 상관견관이 자식 자리를 흔드는 구조가 된다.

출산 자체를 점치지 않는다. 자식의 수나 성별을 말하는 전통 해석이 있으나
근거가 희박하고 해를 끼칠 수 있어 싣지 않았다. 여기서 말하는 것은
'자식과 어떤 관계를 맺기 쉬운가'와 '말년의 자리가 어떤 모양인가' 둘뿐이다.
"""

from __future__ import annotations

from ..features import Features, Palace
from .base import DomainReading, Finding, blend, register, scale

_STAGE_NOTE = {
    "장생": ("자식 자리가 살아 있습니다. 자식 덕을 보고 말년이 밝은 구조입니다.", True),
    "목욕": ("자식과의 관계에 기복이 있습니다. 감정으로 부딪치기 쉽습니다.", False),
    "관대": ("자식이 일찍 제 주장을 세웁니다. 간섭하면 멀어지는 유형입니다.", None),
    "건록": ("자식이 제 앞가림을 하는 구조입니다. 말년이 든든합니다.", True),
    "제왕": ("자식의 기세가 셉니다. 부모가 눌러서 되지 않습니다.", None),
    "쇠": ("자식 자리가 한풀 꺾여 있습니다. 기대보다 돌보는 쪽이 됩니다.", None),
    "병": ("자식의 건강이나 진로에 손이 많이 가는 구조입니다.", False),
    "사": ("자식 자리가 비어 있는 편입니다. 정서적 거리가 생기기 쉽습니다.", False),
    "묘": ("자식 자리가 묻혀 있습니다. 늦자식이거나 멀리 두고 지내기 쉽습니다.", False),
    "절": ("끊어졌다 이어지는 자리입니다. 왕래가 뜸해졌다 다시 가까워지기 쉽습니다.", False),
    "태": ("새로 맺히는 자리입니다. 늦게 본 자식과 더 깊이 통하는 편입니다.", True),
    "양": ("기르고 품는 자리입니다. 끝까지 돌보는 쪽이 됩니다.", True),
}

# 자식성별 — 자식과 맺는 관계의 결
_STAR_NOTE = {
    "식신": "자식을 넉넉하게 품고 기릅니다. 먹이고 돌보는 일에서 보람을 느낍니다.",
    "상관": "자식에게 많이 쏟고 많이 기대합니다. 재능을 끌어내는 데는 강하나 "
            "요구가 앞서기 쉽습니다.",
    "정관": "자식을 반듯하게 세우려 합니다. 규칙과 도리를 먼저 가르치는 쪽입니다.",
    "편관": "자식에게 엄하고 강하게 대합니다. 든든한 울타리가 되지만 숨 쉴 틈을 "
            "함께 주어야 합니다.",
}


def _palace_label(f: Features, palace: Palace | None) -> str:
    """자식궁을 뭐라 적을지. 시주를 모르면 그렇다고 말한다.

    출생 시각을 모르면 시주가 없고, 자식궁은 곧 시주다. 없는 것을 있는 척
    적으면 그 아래 해석 전부가 근거를 잃는다.
    """
    if palace is None or not f.saju.has_hour:
        return "시주 미상 (해석 제한)"
    return palace.stage or f.saju.hour.branch


@register("자식", "자식운", "자식성과 시주로 본 자식 인연과 말년의 자리", order=42)
def read_children(f: Features) -> DomainReading:
    findings: list[Finding] = []
    advice: list[str] = []

    star = f.child
    palace = f.palaces.get("시주")

    # ------------------------------------------------------------------
    # 1. 자식성
    # ------------------------------------------------------------------
    star_score = 50.0
    note = _STAR_NOTE.get(star.primary)
    if note:
        findings.append(Finding(f"자식성 {star.primary}", note, "강", None))

    if star.is_absent:
        star_score -= 16
        findings.append(Finding(
            f"{star.primary} 무력",
            f"자식성({star.primary}·{star.secondary})이 원국에 거의 드러나지 "
            "않습니다. 자식과의 인연이 늦게 오거나, 자식보다 다른 일에 마음이 "
            "먼저 가는 시기가 깁니다.", "강", False))
        advice.append("자식성이 약한 사주는 '늦게, 하나에 깊게'가 맞습니다. "
                      "서두르는 쪽이 오히려 불리합니다.")
    elif star.is_excessive:
        star_score -= 8
        findings.append(Finding(
            f"{star.primary} 과다",
            "자식 자리에 기운이 지나칩니다. 자식에게 쏟는 에너지가 너무 커서 "
            "내 몫이 비는 쪽으로 흐르기 쉽습니다.", "중", False))
        advice.append("자식에게 쏟는 몫과 내 몫을 처음부터 나눠 두십시오. "
                      "이 구조는 다 주고 허전해지는 쪽으로 가기 쉽습니다.")
    else:
        star_score += 12
        findings.append(Finding(
            f"{star.primary} 적정",
            "자식 자리의 기운이 적절합니다. 자식과 거리를 잘 잡는 편입니다.",
            "강", True))

    # ------------------------------------------------------------------
    # 2. 도식(倒食) / 상관견관 — 자식 자리를 누르는 구조
    # ------------------------------------------------------------------
    block_score = 50.0
    if not f.saju.is_male:
        # 여자: 식상이 자식. 인성이 식상을 극하면 도식(효신탈식).
        seal = f.group("인성")
        output = f.group("식상")
        if seal >= 30 and output <= 15:
            block_score -= 22
            findings.append(Finding(
                "도식 (효신탈식)",
                "인성이 식상을 누르는 구조입니다. 전통적으로 자식 자리가 막히는 "
                "대표 형태로 보며, 실제로는 '내가 낳아 기르는 것'(자식·작품·사업)이 "
                "생각 단계에서 멈추기 쉬운 성향으로 나타납니다.", "강", False))
            advice.append("도식은 '내보내기'로 풉니다. 생각을 더 쌓지 말고 작게라도 "
                          "밖으로 내는 습관이 이 구조에는 가장 직접적인 해법입니다.")
    else:
        # 남자: 관성이 자식. 식상이 관성을 치면 상관견관.
        output = f.group("식상")
        if output >= 32 and star.score <= 20:
            block_score -= 20
            findings.append(Finding(
                "상관견관",
                "식상이 관성을 칩니다. 자식 자리가 흔들리거나, 자식과 권위를 두고 "
                "부딪치기 쉬운 구조입니다.", "강", False))
            advice.append("자식에게 지시로 접근하면 가장 크게 부딪치는 유형입니다. "
                          "설명하고 선택하게 하는 쪽이 훨씬 잘 통합니다.")

    # ------------------------------------------------------------------
    # 3. 자식궁 (시주) — 자식 자리이자 말년의 자리
    # ------------------------------------------------------------------
    palace_score = 50.0
    if palace is None:
        # 출생 시각을 모르면 시주가 없고, 시주가 곧 자식궁이다. 없는 자리를
        # 있는 것처럼 해석하면 아래 결론이 전부 근거를 잃으므로 그만둔다.
        findings.append(Finding(
            "자식궁 없음",
            "출생 시각을 모르면 시주가 서지 않습니다. 시주가 곧 자식궁이므로 "
            "자식 자리에 대한 해석은 여기서 할 수 없습니다. 아래 점수는 "
            "자식성(십성)만으로 낸 것이라 참고치로만 보십시오.", "강", None))
        advice.append("출생 시각을 확인할 수 있다면 이 영역이 가장 크게 달라집니다. "
                      "자식운은 네 기둥 중 시주에 거의 전부가 걸려 있습니다.")
    elif palace.stage in _STAGE_NOTE:
        text, fav = _STAGE_NOTE[palace.stage]
        palace_score += 10 if fav is True else (-10 if fav is False else 0)
        findings.append(Finding(f"자식궁 십이운성 {palace.stage}", text, "중", fav))

    if palace is not None and f.has_shinsal("자식궁 공망"):
        palace_score -= 14
        findings.append(Finding(
            "자식궁 공망",
            "자식 자리가 비어 있습니다. 자식과 떨어져 지내거나, 자식에게 기대기보다 "
            "스스로 말년을 꾸리는 쪽이 됩니다.", "강", False))
        advice.append("공망은 '내가 채운다'로 봅니다. 말년의 일과 관계를 자식과 "
                      "별개로 미리 만들어 두는 것이 이 구조의 핵심 대비입니다.")

    if f.has_shinsal("백호대살"):
        palace_score -= 8
        findings.append(Finding(
            "백호대살",
            "자식이나 가족의 건강에 신경이 쓰이는 구조입니다. 정기 검진처럼 "
            "미리 챙기는 쪽으로 풉니다.", "중", False))

    if palace is not None and any(
        "시지" in r.positions for r in f.relations.of_kind("충")
    ):
        palace_score -= 10
        findings.append(Finding(
            "자식궁 충",
            "자식 자리가 충을 맞습니다. 자식의 진로나 거주가 자주 바뀌거나, "
            "말년에 자리를 옮기는 일이 생기기 쉽습니다.", "중", False))

    # 시주에 자식성이 앉아 있으면 자식 자리가 제 역할을 한다
    if palace is not None and star.palace in ("시지", "시간") and not star.is_absent:
        palace_score += 12
        findings.append(Finding(
            "자식성이 자식궁에 자리함",
            "자식성이 시주에 앉았습니다. 자식 자리가 제 모양을 갖춘 구조로, "
            "자식과의 관계가 인생 후반의 중심이 되기 쉽습니다.", "강", True))

    score = blend([
        (star_score, 2.0),
        (block_score, 1.5),
        (palace_score, 2.0),
        (scale(f.axes["지구력"], 20, 80), 0.5),
    ])

    if not advice:
        advice.append("자식 자리를 막는 구조는 두드러지지 않습니다. "
                      "아래 시기 항목에서 자식 신호가 강한 구간을 참고하십시오.")

    return DomainReading(
        domain="자식운",
        headline=f"자식성 {star.primary} · 자식궁 {_palace_label(f, palace)}",
        score=score,
        findings=findings,
        advice=advice,
        timing_events=["자식"],
    )
