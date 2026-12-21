"""직업운·관운(官運) — 조직에서 서는 자리와 출세의 결.

사용자가 "출세, 관운"이라고 물은 영역이다. 전통 명리에서 벼슬과 조직은
**관성(官星)** 이 맡는다. 다만 관성이 많다고 높이 올라가는 것이 아니라,
관성을 **감당할 수 있는가**가 관건이다. 재물운에서 재다신약을 보는 것과
같은 이치다.

* **관인상생(官印相生)** — 관성이 인성을 거쳐 나에게 온다. 제도권에서 순리대로
  올라가는 구조. 전통적으로 관운의 정도(正道)로 본다.
* **살인상생(殺印相生)** — 편관(칠살)이 인성을 거쳐 순화된다. 험한 자리를
  거쳐 올라가는 구조다.
* **식신제살(食神制殺)** — 식신이 편관을 누른다. 실력으로 압력을 제어하는
  구조로, 전문직·기술직에서 강하다.
* **상관견관(傷官見官)** — 상관이 정관을 친다. 윗사람·규율과 부딪치는 구조라
  조직 적응에서 가장 마찰이 큰 형태로 본다.
* **양인·괴강** — 칼과 권위의 별. 편관과 만나면 무관(武官)·집행의 자리로 본다.

출세의 '정도'는 말하지 않는다. 말할 수 있는 것은 '어떤 방식으로 올라가는
구조인가'와 '어디서 막히는가'다.
"""

from __future__ import annotations

from ..features import Features
from .base import DomainReading, Finding, blend, register, scale

# 관성의 성격별 — 조직에서 서는 자리
_OFFICER_STYLE = {
    "정관": ("정도(正道)형",
             "규칙과 절차를 지켜 올라가는 쪽입니다. 공조직, 대기업, 전문 자격처럼 "
             "제도가 보장하는 자리에서 힘을 받습니다."),
    "편관": ("돌파형",
             "압력이 큰 자리에서 오히려 실력을 냅니다. 위기 관리, 집행, 경쟁이 "
             "거친 현장에서 두각을 냅니다. 대신 늘 긴장 위에 서 있게 됩니다."),
}


@register("직업", "직업운·관운", "관성으로 본 조직에서의 자리와 출세의 구조", order=20)
def read_occupation(f: Features) -> DomainReading:
    findings: list[Finding] = []
    advice: list[str] = []

    officer = f.group("관성")
    seal = f.group("인성")
    output = f.group("식상")
    wealth = f.group("재성")
    jeonggwan = f.god("정관")
    pyeongwan = f.god("편관")
    siksin = f.god("식신")
    sanggwan = f.god("상관")
    strong = f.elements.is_strong

    # ------------------------------------------------------------------
    # 1. 관성의 성격
    # ------------------------------------------------------------------
    lead = "정관" if jeonggwan >= pyeongwan else "편관"
    if officer >= 8:
        label, text = _OFFICER_STYLE[lead]
        findings.append(Finding(f"관성 중심 {lead} — {label}", text, "강", None))

    # ------------------------------------------------------------------
    # 2. 관성을 감당하는가
    # ------------------------------------------------------------------
    capacity = 50.0
    if officer >= 30 and not strong:
        capacity -= 24
        findings.append(Finding(
            "관살 과다·신약",
            "감당할 수 있는 것보다 많은 압력이 걸립니다. 책임이 늘수록 소모되는 "
            "구조라, 직급보다 역할의 폭을 좁히는 쪽이 오래 갑니다.", "강", False))
        advice.append("승진 자체보다 '맡는 범위를 좁히는 승진'을 고르십시오. "
                      "이 구조는 권한이 넓어질 때 가장 빨리 소진됩니다.")
    elif officer >= 22 and strong:
        capacity += 24
        findings.append(Finding(
            "신왕관왕",
            "나도 강하고 관성도 두텁습니다. 큰 조직의 큰 자리를 감당할 수 있는 "
            "구조로, 관운에서 가장 좋은 형태로 봅니다.", "강", True))
    elif officer <= 8:
        capacity -= 12
        findings.append(Finding(
            "관성 부족",
            "조직이 걸어 주는 자리와 규율이 약합니다. 승진 사다리를 타고 올라가는 "
            "방식보다 내 실력이 직접 값이 되는 길(전문직, 기술, 자기 사업)이 "
            "맞습니다.", "강", False))
        advice.append("조직 안의 직급을 목표로 두면 보람이 잘 안 생기는 구조입니다. "
                      "자격·기술·작품처럼 내 이름으로 남는 것을 축으로 삼으십시오.")

    # ------------------------------------------------------------------
    # 3. 올라가는 통로 — 상생 구조
    # ------------------------------------------------------------------
    flow = 50.0
    if officer >= 18 and seal >= 18:
        flow += 24
        name = "살인상생" if lead == "편관" else "관인상생"
        findings.append(Finding(
            name,
            ("편관의 험한 기운이 인성을 거쳐 순화됩니다. 거친 자리를 겪고 나서 "
             "자리를 얻는 구조입니다." if lead == "편관" else
             "관성이 인성을 거쳐 나에게 옵니다. 제도권에서 순리대로 올라가는 "
             "관운의 정도입니다."), "강", True))
        advice.append("자격·학위·공인된 경력이 이 구조에서는 실제로 가장 크게 "
                      "작용합니다. 실무 경험만으로는 통로가 열리지 않습니다.")
    if wealth >= 20 and officer >= 18:
        flow += 12
        findings.append(Finding(
            "재생관",
            "재물이 관성을 살립니다. 성과와 실적이 곧 자리로 이어지는 구조로, "
            "숫자로 증명되는 분야에서 특히 빠르게 올라갑니다.", "중", True))

    # ------------------------------------------------------------------
    # 4. 막히는 자리
    # ------------------------------------------------------------------
    friction = 50.0
    if sanggwan >= 12 and jeonggwan >= 10:
        friction -= 24
        findings.append(Finding(
            "상관견관",
            "상관이 정관을 칩니다. 조직의 규율과 윗사람의 방식에 납득이 안 되면 "
            "그냥 넘기지 못하는 구조입니다. 실력이 있어도 마찰로 손해를 보기 "
            "쉬운, 관운에서 가장 어려운 형태로 봅니다.", "강", False))
        advice.append("옳은 말을 하는 것이 손해가 되는 구조입니다. 지적을 문서로 "
                      "남기고 자리에서는 삼키는 쪽이, 이 사주에서는 실제로 "
                      "가장 이득이 큽니다.")
        advice.append("규율이 느슨하고 결과로 평가하는 조직을 고르십시오. "
                      "위계가 센 곳에 갈수록 같은 실력으로 더 적게 인정받습니다.")
    if siksin >= 12 and pyeongwan >= 12:
        friction += 20
        findings.append(Finding(
            "식신제살",
            "식신이 편관을 눌러 다스립니다. 압력을 실력으로 제어하는 구조로, "
            "전문직·기술직·현장 지휘에서 강합니다.", "강", True))

    if f.has_shinsal("양인") and pyeongwan >= 10:
        friction += 10
        findings.append(Finding(
            "양인 + 편관",
            "칼과 권위가 함께 섭니다. 전통적으로 무관(武官)의 구조로 보며, "
            "군·경·법·의료·감사처럼 집행하고 자르는 일에서 힘을 받습니다.",
            "강", True))
    if f.has_shinsal("괴강"):
        findings.append(Finding(
            "괴강",
            "극단으로 가는 별입니다. 크게 서거나 크게 꺾이는 쪽이라, 평범한 "
            "자리에서는 오히려 답답함을 느낍니다.", "중", None))
    if f.has_shinsal("천라지망"):
        friction -= 8
        findings.append(Finding(
            "천라지망",
            "그물에 걸리는 구조입니다. 송사·징계·규제처럼 제도에 묶이는 일이 "
            "생기기 쉬우니, 절차를 남기는 습관이 이 사주에는 보험이 됩니다.",
            "중", False))
    if f.has_shinsal("역마") and officer >= 15:
        findings.append(Finding(
            "역마 + 관성",
            "자리를 옮기며 올라가는 구조입니다. 전근, 해외 발령, 이직이 손해가 "
            "아니라 승진의 계기가 되기 쉽습니다.", "중", True))

    score = blend([
        (capacity, 2.5),
        (flow, 2.0),
        (friction, 2.0),
        (scale(officer, 5, 35), 1.0),
        (f.axes["실행력"], 1.0),
        (f.axes["경쟁력"], 0.5),
    ])

    if not advice:
        advice.append("조직에서 크게 막히는 구조는 두드러지지 않습니다. "
                      "아래 시기 항목에서 출세 신호가 강한 해를 참고하십시오.")

    bits = [f"관성 {officer:.0f}%"]
    if officer >= 8:
        bits.append(_OFFICER_STYLE[lead][0])
    if sanggwan >= 12 and jeonggwan >= 10:
        bits.append("상관견관")
    elif officer >= 18 and seal >= 18:
        bits.append("살인상생" if lead == "편관" else "관인상생")

    return DomainReading(
        domain="직업운·관운",
        headline=" · ".join(bits),
        score=score,
        findings=findings,
        advice=advice,
        timing_events=["출세"],
        extras={"officer_lead": lead, "output": output},
    )
