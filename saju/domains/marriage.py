"""결혼운(結婚運) — 맺어짐, 그리고 외국인과의 결혼·재혼까지.

애정운이 '어떻게 끌리는가'라면 결혼운은 '맺어지고 유지되는가'를 본다.
전통 명리에서 이 영역은 세 가지를 함께 본다.

1. **배우자성(配偶者星)** — 남자는 재성, 여자는 관성. 있는가, 하나인가, 섞였는가.
2. **배우자궁(配偶者宮)** — 일지(日支). 합이 드는가, 충을 맞는가, 공망인가.
3. **방해하는 구조** — 남자는 비겁이 재성을 겁탈하고, 여자는 식상이 관성을 극한다.

여기에 사용자가 따로 물은 두 가지를 더 본다.

* **외국인과의 결혼** — 역마가 배우자궁에 붙고 배우자성이 편(偏)으로 기울며
  배우자성이 일지에서 멀리 떨어져 있을 때, 전통적으로 '원방(遠方) 인연'으로 본다.
  인·신·사·해는 본래 움직이는 자리라 그 자체가 역마의 축이다.
* **재혼** — 한 번 맺힌 자리가 풀리는 구조. 일지 충·형, 배우자궁 공망,
  관살혼잡/재성혼잡이 모이면 '한 번으로 끝나지 않는 구조'로 읽는다.

판단이 아니라 구조를 말한다는 점을 분명히 해 둔다. 아래 어떤 항목도 결혼의
성사나 파탄을 예측하지 않는다. 같은 구조를 두고도 사는 방식에 따라 결과가
전혀 달라지기 때문에, 각 항목마다 대응을 함께 적었다.
"""

from __future__ import annotations

from ..features import Features
from .base import DomainReading, Finding, blend, register, scale

# 인·신·사·해 — 사생지(四生地). 본래 움직이는 자리이자 역마의 축.
_MOVING = ("인", "신", "사", "해")
# 진·술·축·미 — 사고지(四庫地). 묻어 두고 지키는 자리.
_STORAGE = ("진", "술", "축", "미")
# 자·오·묘·유 — 사왕지(四旺地). 한자리에서 세게 버티는 자리.
_CARDINAL = ("자", "오", "묘", "유")

_DAY_BRANCH_TYPE = {
    **{b: ("움직이는 자리", "배우자와의 인연이 이동·변화와 함께 옵니다. 이사, 이직, "
                         "유학, 출장길에서 만나는 경우가 많습니다.") for b in _MOVING},
    **{b: ("지키는 자리", "한번 맺으면 지키려는 힘이 강합니다. 대신 쌓아 두고 "
                        "말하지 않는 쪽으로 흐르기 쉽습니다.") for b in _STORAGE},
    **{b: ("버티는 자리", "관계에서 자기 자리를 분명히 합니다. 서로 물러서지 않으면 "
                        "정면으로 부딪칩니다.") for b in _CARDINAL},
}

# 십이운성으로 본 배우자궁의 기운
_STAGE_NOTE = {
    "장생": ("배우자 자리가 살아 있습니다. 상대의 도움을 실제로 받는 구조입니다.", True),
    "목욕": ("배우자 자리에 기복이 있습니다. 감정의 진폭이 관계를 흔들기 쉽습니다.", False),
    "관대": ("자기 주장이 또렷합니다. 관계 초반에 주도권 다툼이 있기 쉽습니다.", None),
    "건록": ("배우자 자리가 든든합니다. 서로 독립적이면서 오래 가는 구조입니다.", True),
    "제왕": ("둘 다 세게 섭니다. 눌러서 되는 상대가 아니니 역할을 나누는 편이 낫습니다.", None),
    "쇠": ("배우자 자리가 한풀 꺾여 있습니다. 조용하고 담백한 관계가 맞습니다.", None),
    "병": ("배우자의 건강이나 기운을 챙겨야 하는 구조입니다.", False),
    "사": ("배우자 자리가 비어 있는 편입니다. 정서적 거리감이 생기기 쉽습니다.", False),
    "묘": ("배우자 자리가 묻혀 있습니다. 관계가 안으로만 향하기 쉽습니다.", False),
    "절": ("끊어졌다 이어지는 자리입니다. 인연의 단절과 재회가 반복되기 쉽습니다.", False),
    "태": ("새로 맺히는 자리입니다. 늦게 시작해도 잘 자리잡는 편입니다.", True),
    "양": ("품어 주는 자리입니다. 서로 돌보는 관계가 됩니다.", True),
}


def _mixed_spouse_star(f: Features) -> bool:
    """관살혼잡(여) / 재성혼잡(남) — 정(正)과 편(偏)이 둘 다 뚜렷한가."""
    a = f.god(f.spouse.primary)
    b = f.god(f.spouse.secondary)
    return a >= 8.0 and b >= 8.0


@register("결혼", "결혼운", "배우자성과 배우자궁으로 본 결혼의 구조", order=41)
def read_marriage(f: Features) -> DomainReading:
    findings: list[Finding] = []
    advice: list[str] = []

    day_branch = f.saju.day.branch
    star = f.spouse
    palace = f.palaces["일주"]

    # ------------------------------------------------------------------
    # 1. 배우자성
    # ------------------------------------------------------------------
    star_score = 50.0
    if star.is_absent:
        star_score -= 18
        findings.append(Finding(
            f"{star.primary} 무력",
            f"배우자성({star.primary}·{star.secondary})이 원국에 거의 드러나지 않습니다. "
            "인연이 늦게 오거나, 결혼이라는 틀 자체를 늦게 받아들이는 편입니다. "
            "없는 것이 나쁜 것은 아니고, 스스로 찾아 나서야 하는 구조입니다.", "강", False))
        advice.append("원국에 드러나지 않은 인연은 대운·세운이 끌어옵니다. "
                      "아래 시기 항목을 참고해 그 구간에 사람을 만나는 자리를 늘리십시오.")
    elif star.is_excessive:
        star_score -= 10
        findings.append(Finding(
            f"{star.primary} 과다",
            "배우자성이 지나치게 많습니다. 인연이 여럿 겹쳐 선택이 어렵고, "
            "결혼 후에도 관계가 단순해지지 않기 쉽습니다.", "강", False))
    else:
        star_score += 12
        findings.append(Finding(
            f"{star.primary} 적정",
            f"배우자성이 {star.palace or '원국'}에 적절히 자리잡았습니다. "
            "배우자상이 뚜렷하고 관계를 끌고 갈 힘이 있습니다.", "강", True))

    mixed = _mixed_spouse_star(f)
    if mixed:
        star_score -= 12
        label = "관살혼잡" if star.primary == "정관" else "재성혼잡"
        findings.append(Finding(
            label,
            "정(正)과 편(偏)이 모두 강합니다. 성향이 다른 인연이 번갈아 들어와 "
            "마음이 한 곳에 머물지 못하기 쉽습니다. 전통적으로 재혼 구조의 "
            "대표 신호로 보는 항목입니다.", "강", False))
        advice.append("혼잡은 '정리'로 푼다고 봅니다. 동시에 여러 관계를 열어 두는 쪽이 "
                      "가장 불리하니, 한 번에 하나만 두는 원칙을 세우는 편이 낫습니다.")

    # ------------------------------------------------------------------
    # 2. 배우자궁
    # ------------------------------------------------------------------
    palace_score = 50.0
    kind, text = _DAY_BRANCH_TYPE[day_branch]
    findings.append(Finding(f"배우자궁 {day_branch} — {kind}", text, "중", None))

    if palace.stage in _STAGE_NOTE:
        note, fav = _STAGE_NOTE[palace.stage]
        palace_score += 10 if fav is True else (-10 if fav is False else 0)
        findings.append(Finding(f"배우자궁 십이운성 {palace.stage}", note, "중", fav))

    if f.day_branch_combined:
        palace_score += 14
        findings.append(Finding(
            "배우자궁 합",
            "배우자 자리가 다른 자리와 합을 이룹니다. 인연이 잘 맺히고 오래 가는 "
            "구조입니다. 다만 묶여서 끊지 못하는 쪽으로도 작용합니다.", "강", True))
    if f.day_branch_clashed:
        palace_score -= 16
        findings.append(Finding(
            "배우자궁 충",
            "배우자 자리가 충을 맞습니다. 관계에 변동이 잦고, 떨어져 지내거나 "
            "크게 부딪친 뒤 정리되는 일이 생기기 쉽습니다.", "강", False))
        advice.append("충은 '거리'로 완화된다고 봅니다. 주말부부, 각자의 작업 공간처럼 "
                      "물리적 거리를 구조적으로 확보하면 오히려 안정되는 유형입니다.")
    if f.day_branch_punished:
        palace_score -= 10
        findings.append(Finding(
            "배우자궁 형",
            "배우자 자리에 형(刑)이 듭니다. 서로 간섭하고 따지는 쪽으로 관계가 "
            "소모되기 쉽습니다.", "중", False))

    if f.has_shinsal("배우자궁 공망"):
        palace_score -= 14
        findings.append(Finding(
            "배우자궁 공망",
            "배우자 자리가 비어 있습니다. 함께 있어도 채워지지 않는 느낌이 들거나, "
            "결혼 시기가 늦춰지기 쉽습니다.", "강", False))
        advice.append("공망은 '늦게 채우면 된다'고 봅니다. 서두른 결혼이 가장 불리하니 "
                      "충분히 겪어 보고 정하는 쪽이 낫습니다.")

    for name, good in (("금여", True), ("천을귀인", True), ("고신", False), ("과숙", False)):
        if f.has_shinsal(name):
            palace_score += 8 if good else -8
            if name == "금여":
                findings.append(Finding("금여", "배우자 덕이 있는 구조로 봅니다. "
                                              "결혼 후 생활이 안정되는 쪽입니다.", "중", True))
            elif name == "천을귀인":
                findings.append(Finding("천을귀인", "어려울 때 도와주는 사람이 붙습니다. "
                                                  "중매·소개로 좋은 인연이 오기 쉽습니다.", "중", True))
            else:
                findings.append(Finding(name, "인연이 늦거나 떨어져 지내는 구조가 "
                                              "함께 있습니다.", "중", False))

    # ------------------------------------------------------------------
    # 3. 방해 구조 — 남자는 비겁이 재성을, 여자는 식상이 관성을 친다
    # ------------------------------------------------------------------
    block_score = 50.0
    if f.saju.is_male:
        rival = f.group("비겁")
        if rival >= 35 and star.score <= 20:
            block_score -= 20
            findings.append(Finding(
                "비겁 과다·재성 약",
                "경쟁자는 많고 내 몫은 적은 구조입니다. 인연을 두고 겨루는 일이 "
                "생기거나, 관계에 쓸 시간과 돈이 다른 데로 새기 쉽습니다.", "강", False))
            advice.append("이 구조는 '내 것을 분명히 하기'로 풉니다. "
                          "관계에 쓰는 시간과 비용을 따로 떼어 두십시오.")
    else:
        hurt = f.group("식상")
        if hurt >= 35 and star.score <= 25:
            block_score -= 20
            findings.append(Finding(
                "식상 과다·관성 약",
                "표현하고 나서는 힘이 배우자성을 누릅니다. 전통적으로 '상관견관'이라 "
                "하여 배우자를 답답해하기 쉬운 구조로 봅니다.", "강", False))
            advice.append("말이 관계를 깎는 구조라 봅니다. 지적이 떠오를 때 하루만 "
                          "미뤄 보는 것이 이 유형에는 가장 효과가 큽니다.")

    if f.has_shinsal("백호대살"):
        block_score -= 8
        findings.append(Finding(
            "백호대살",
            "배우자나 가족의 건강·사고에 신경이 쓰이는 구조입니다. "
            "불길함이 아니라 '챙겨야 할 자리가 있다'는 표시로 읽습니다.", "중", False))

    # ------------------------------------------------------------------
    # 4. 외국인과의 결혼 — 원방(遠方) 인연
    # ------------------------------------------------------------------
    foreign = 0
    foreign_reasons: list[str] = []
    if day_branch in _MOVING:
        foreign += 2
        foreign_reasons.append(f"배우자궁이 {day_branch} — 사생지(움직이는 자리)")
    if f.has_shinsal("역마"):
        foreign += 2 if f.shinsal_prominent("역마") else 1
        foreign_reasons.append("역마살")
    if star.primary.startswith("편") or f.god(star.secondary) > f.god(star.primary):
        foreign += 1
        foreign_reasons.append(f"배우자성이 편({star.secondary}) 쪽으로 기움")
    if star.palace and star.palace not in ("일지", "일간"):
        foreign += 1
        foreign_reasons.append(f"배우자성의 중심이 {star.palace} — 일주에서 떨어짐")
    if f.day_branch_clashed and day_branch in _MOVING:
        foreign += 1
        foreign_reasons.append("역마축이 충을 맞아 움직임이 커짐")

    if foreign >= 4:
        findings.append(Finding(
            "원방 인연 (외국인·원거리 결혼)",
            "외국인이나 멀리 떨어진 지역의 사람과 맺어질 소지가 뚜렷합니다. "
            "근거: " + ", ".join(foreign_reasons) + ". 유학, 해외 근무, 이주처럼 "
            "생활권이 바뀌는 길에서 인연이 오기 쉽습니다.", "강", None))
    elif foreign >= 2:
        findings.append(Finding(
            "원방 인연 가능성",
            "외국인·원거리 인연의 소지가 일부 있습니다. 근거: "
            + ", ".join(foreign_reasons) + ".", "중", None))
    else:
        findings.append(Finding(
            "원방 인연 약함",
            "생활권 안에서 인연이 맺어지는 쪽에 가깝습니다. 외국인과의 결혼을 "
            "가로막는다는 뜻이 아니라, 원국이 그쪽으로 끌지는 않는다는 뜻입니다.",
            "약", None))

    # ------------------------------------------------------------------
    # 5. 재혼 구조
    # ------------------------------------------------------------------
    remarry = 0
    remarry_reasons: list[str] = []
    if f.day_branch_clashed:
        remarry += 2
        remarry_reasons.append("배우자궁 충")
    if f.day_branch_punished:
        remarry += 1
        remarry_reasons.append("배우자궁 형")
    if f.has_shinsal("배우자궁 공망"):
        remarry += 2
        remarry_reasons.append("배우자궁 공망")
    if mixed:
        remarry += 2
        remarry_reasons.append("관살혼잡" if star.primary == "정관" else "재성혼잡")
    if star.is_excessive:
        remarry += 1
        remarry_reasons.append("배우자성 과다")
    if palace.stage in ("절", "사", "묘"):
        remarry += 1
        remarry_reasons.append(f"배우자궁 {palace.stage}")

    if remarry >= 4:
        findings.append(Finding(
            "재혼 구조 뚜렷",
            "한 번으로 끝나지 않는 구조가 여러 겹 있습니다. 근거: "
            + ", ".join(remarry_reasons) + ". 다만 이것은 '반드시 그렇게 된다'가 "
            "아니라 '그런 압력이 있다'는 뜻입니다. 같은 구조를 가진 사람이 "
            "한 번의 결혼을 지켜 내는 경우도 흔합니다.", "강", None))
        advice.append("재혼 구조는 결혼을 늦추고 길게 겪어 보는 것으로 상당 부분 "
                      "상쇄된다고 봅니다. 아래 시기 항목에서 결혼 신호가 강한 해를 "
                      "고르되, 그 전에 충분히 함께 지내 보십시오.")
    elif remarry >= 2:
        findings.append(Finding(
            "재혼 소지 일부",
            "관계가 한 번 크게 정리될 소지가 있습니다. 근거: "
            + ", ".join(remarry_reasons) + ".", "중", None))

    score = blend([
        (star_score, 2.0),
        (palace_score, 2.0),
        (block_score, 1.5),
        (scale(100 - remarry * 12, 0, 100), 1.0),
    ])

    if not advice:
        advice.append("결혼을 가로막는 구조는 두드러지지 않습니다. "
                      "시기 항목에서 신호가 강한 해를 참고하십시오.")

    headline_bits = [f"배우자성 {star.primary}", f"배우자궁 {day_branch}"]
    if foreign >= 4:
        headline_bits.append("원방 인연")
    if remarry >= 4:
        headline_bits.append("재혼 구조")

    return DomainReading(
        domain="결혼운",
        headline=" · ".join(headline_bits),
        score=score,
        findings=findings,
        advice=advice,
        timing_events=["결혼", "이혼", "재혼"],
        extras={"foreign_score": foreign, "remarry_score": remarry, "mixed_star": mixed},
    )
