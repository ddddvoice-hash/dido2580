"""애정운(愛情運) — 끌림과 인연의 결.

결혼운이 '맺어지는가'를 본다면 애정운은 '어떻게 끌리고 어떻게 사랑하는가'를
본다. 그래서 같은 원국이라도 애정운이 화려한데 결혼운은 담백할 수 있고 그
반대도 있다. 둘을 한 영역으로 묶지 않은 이유다.

주로 보는 것

* 도화·홍염 — 끌어당기는 힘
* 일지(배우자궁)의 십성 — 어떤 사람에게 끌리고 어떤 관계를 편하게 느끼는가
* 재성·관성 — 이성을 바라보는 방식
* 식상 — 마음을 표현하는 힘
* 고신·과숙·화개 — 혼자를 택하게 하는 힘
* 귀문관살 — 몰입이 집착으로 기우는 지점
"""

from __future__ import annotations

from ..features import Features
from .base import DomainReading, Finding, blend, register, scale

# 일지 십성별 — 배우자궁이 말해 주는 '편하게 느끼는 관계의 결'
_DAY_BRANCH_GOD = {
    "비견": "대등하게 겨루며 함께 가는 관계를 편하게 느낍니다. 친구 같은 연인이 맞습니다.",
    "겁재": "끌리는 힘이 셉니다. 다만 주도권을 두고 부딪치기 쉬우니 경계를 정해 두는 편이 낫습니다.",
    "식신": "편안하고 따뜻한 관계를 좋아합니다. 함께 먹고 쉬는 시간이 애정의 중심이 됩니다.",
    "상관": "재미있고 자극이 있는 상대에게 끌립니다. 다만 말이 앞서 상처를 주기 쉽습니다.",
    "편재": "넓게 만나고 분위기로 끌립니다. 한 사람에게 정착하기까지 시간이 걸립니다.",
    "정재": "성실하고 현실적인 관계를 택합니다. 조건과 계획을 함께 보는 편입니다.",
    "편관": "강하게 끌리고 깊이 빠집니다. 긴장감이 있는 관계를 사랑으로 느끼기 쉽습니다.",
    "정관": "반듯하고 책임 있는 관계를 원합니다. 결혼을 전제로 만나는 쪽이 편합니다.",
    "편인": "정신적으로 통하는 상대를 찾습니다. 혼자만의 영역을 지켜 주는 사람이어야 합니다.",
    "정인": "품어 주고 돌봐 주는 관계를 편하게 느낍니다. 기대는 쪽이든 받아 주는 쪽이든 그렇습니다.",
}


@register("애정", "애정운", "끌림의 방식과 관계에서 드러나는 결", order=40)
def read_love(f: Features) -> DomainReading:
    findings: list[Finding] = []
    advice: list[str] = []

    dohwa = f.has_shinsal("도화")
    hongyeom = f.has_shinsal("홍염")
    gosin = f.has_shinsal("고신")
    gwasuk = f.has_shinsal("과숙")
    gwimun = f.has_shinsal("귀문관살")
    hwagae = f.shinsal_prominent("화개")

    # --- 끌어당기는 힘 ---
    attract = 50.0
    if dohwa:
        attract += 18 if f.shinsal_prominent("도화") else 10
        findings.append(Finding(
            "도화", "인기와 매력이 또렷합니다. 이성 인연이 비교적 일찍, 자주 옵니다.",
            "강" if f.shinsal_prominent("도화") else "중", True))
    if hongyeom:
        attract += 10
        findings.append(Finding(
            "홍염", "겉모습보다 분위기로 끄는 힘이 있습니다. 은근한 끌림이 오래 갑니다.",
            "중", True))
    if not dohwa and not hongyeom:
        findings.append(Finding(
            "도화·홍염 없음",
            "먼저 눈에 띄어 끌어당기는 유형은 아닙니다. 오래 알고 지내다 마음이 "
            "열리는 쪽에 가깝습니다.", "중", None))

    # --- 표현하는 힘 ---
    express = f.axes["표현력"]
    if express <= 35:
        findings.append(Finding(
            "표현력 부족",
            "마음이 있어도 전달이 늦습니다. 상대가 먼저 다가오기를 기다리다 "
            "인연을 놓치기 쉽습니다.", "강", False))
        advice.append("마음을 말로 옮기는 연습이 가장 효율이 높습니다. "
                      "감정을 설명하려 들기보다 사실 하나만 전하면 충분합니다.")

    # --- 혼자를 택하게 하는 힘 ---
    solitude = 0.0
    for name, hit in (("고신", gosin), ("과숙", gwasuk)):
        if hit:
            solitude += 12
            findings.append(Finding(
                name, "인연이 늦거나 떨어져 지내는 시기가 있기 쉽습니다. "
                      "혼자 있는 시간을 편하게 느끼는 성향과 겹칩니다.", "중", False))
    if hwagae:
        solitude += 10
        findings.append(Finding(
            "화개", "정신적인 충족을 관계보다 앞에 두는 성향이 있습니다. "
                    "연애가 늦어도 결핍으로 느끼지 않는 편입니다.", "중", None))

    # --- 집착으로 기우는 지점 ---
    if gwimun:
        findings.append(Finding(
            "귀문관살", "상대의 기분을 지나치게 읽어 냅니다. 직관이 날카로운 대신 "
                        "확인하고 또 확인하는 쪽으로 흐르기 쉽습니다.", "중", False))
        advice.append("관계가 불안할 때 상대를 관찰해 답을 찾으려 하면 더 멀어집니다. "
                      "직접 물어 확인하는 편이 빠릅니다.")

    # --- 배우자궁이 말해 주는 관계의 결 ---
    day_god = f.palaces["일주"].branch_god
    findings.append(Finding(
        f"배우자궁 {day_god}", _DAY_BRANCH_GOD[day_god], "강", None))

    # --- 일지의 합·충 ---
    if f.day_branch_combined:
        findings.append(Finding(
            "배우자궁 합", "인연이 잘 맺히는 구조입니다. 한번 맺으면 오래 가는 편이나, "
                           "묶여서 끊지 못하는 쪽으로도 작용합니다.", "강", True))
    if f.day_branch_clashed:
        findings.append(Finding(
            "배우자궁 충", "관계에 변동이 잦습니다. 만나고 헤어짐이 분명한 편이고, "
                           "거리를 두었다 다시 가까워지기를 반복하기 쉽습니다.", "강", False))

    # --- 이성을 보는 방식 ---
    star = f.spouse
    if star.is_absent:
        findings.append(Finding(
            f"{star.primary} 부족",
            "이성에 대한 상이 뚜렷하지 않습니다. 끌리는 유형이 그때그때 달라지거나, "
            "관계 자체에 관심이 늦게 붙는 편입니다.", "강", False))
        advice.append("인연을 기다리기보다 사람이 모이는 자리에 꾸준히 나가는 쪽이 "
                      "실제로 효과가 큽니다. 원국에 드러나지 않은 것은 환경으로 채웁니다.")
    elif star.is_excessive:
        findings.append(Finding(
            f"{star.primary}·{star.secondary} 과다",
            "이성 인연이 여럿 겹칩니다. 선택지가 많은 만큼 관계가 복잡해지기 쉽고, "
            "한 사람에게 정착하는 데 시간이 걸립니다.", "강", False))

    score = blend([
        (attract, 2.0),
        (express, 1.5),
        (scale(100 - solitude * 2, 0, 100), 1.0),
        (50 + (18 if f.day_branch_combined else 0) - (14 if f.day_branch_clashed else 0), 1.5),
        (scale(star.score, 5, 30) if star.is_absent else 60.0, 1.0),
    ])

    if not advice:
        advice.append("관계에서 특별히 발목을 잡는 구조는 보이지 않습니다. "
                      "만나는 빈도를 늘리는 것이 가장 단순하고 확실한 방법입니다.")

    return DomainReading(
        domain="애정운",
        headline=f"배우자궁 {day_god} · " + ("끌림이 또렷한 편" if attract >= 62 else
                                            "천천히 스며드는 편"),
        score=score,
        findings=findings,
        advice=advice,
        timing_events=["연애"],
    )
