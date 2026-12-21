"""재물운(財物運) — 버는 힘, 지키는 힘, 새는 자리.

재물을 볼 때 초보가 가장 흔히 저지르는 오독이 "재성이 많으면 부자"다.
전통 명리의 판단은 그 반대에 가깝다. 핵심은 **신강신약과의 균형**이다.

* **신왕재왕(身旺財旺)** — 내가 강하고 재성도 강하면 큰 재물을 감당한다.
* **재다신약(財多身弱)** — 재성만 많고 내가 약하면 돈이 짐이 된다. 전통적으로
  "재물에 깔린다"고 표현하는 구조다.
* **식상생재(食傷生財)** — 식상이 재성을 낳는 흐름. 내가 만들어 파는 구조이고,
  재물운에서 가장 건강한 형태로 본다.
* **비겁탈재(比劫奪財)** — 비겁이 재성을 겁탈한다. 동업, 보증, 형제·동료와의
  금전 문제로 나타나는 구조다.
* **재고(財庫)** — 재성 오행이 묻히는 고(庫). 열리면 목돈이 되고 닫혀 있으면
  묶인 돈이 된다.

여기서도 액수를 말하지 않는다. 말할 수 있는 것은 '어떤 방식으로 벌고 어디서
새는가'까지다.
"""

from __future__ import annotations

from .. import constants as K
from ..features import Features
from .base import STORAGE_BRANCH, DomainReading, Finding, blend, register, scale


@register("재물", "재물운", "재성과 신강신약으로 본 버는 힘과 새는 자리", order=21)
def read_wealth(f: Features) -> DomainReading:
    findings: list[Finding] = []
    advice: list[str] = []

    wealth = f.group("재성")
    output = f.group("식상")
    rival = f.group("비겁")
    strong = f.elements.is_strong
    day_element = f.elements.day_master_element
    wealth_element = K.ke_of(day_element)      # 내가 극하는 것 = 재성의 오행

    # ------------------------------------------------------------------
    # 1. 신강신약 × 재성 — 재물운의 중심 판단
    # ------------------------------------------------------------------
    balance = 50.0
    if strong and wealth >= 22:
        balance += 25
        findings.append(Finding(
            "신왕재왕",
            "내가 강하고 재성도 두텁습니다. 큰 돈을 감당할 수 있는 구조로, "
            "전통 명리에서 재물운의 가장 좋은 형태로 봅니다. 벌이의 규모를 "
            "키우는 쪽이 맞습니다.", "강", True))
    elif strong and wealth <= 12:
        balance -= 8
        findings.append(Finding(
            "신강재약",
            "내 힘은 강한데 쓸 재성이 적습니다. 능력에 비해 벌이가 따라오지 "
            "않는다는 느낌을 받기 쉽습니다. 실력보다 '파는 구조'가 빠진 "
            "경우입니다.", "강", False))
        advice.append("식상(만들어 내보내는 일)을 거쳐 재물로 가는 길을 만드십시오. "
                      "이 구조는 월급보다 결과물을 파는 쪽에서 재물이 붙습니다.")
    elif not strong and wealth >= 28:
        balance -= 25
        findings.append(Finding(
            "재다신약",
            "재성은 많은데 내가 약합니다. 돈이 기회가 아니라 짐이 되기 쉬운 "
            "구조입니다. 큰 거래, 과도한 레버리지, 감당 못 할 규모의 투자에서 "
            "가장 크게 다칩니다.", "강", False))
        advice.append("규모를 줄이는 것이 이 구조의 핵심 대응입니다. "
                      "빚을 내어 키우는 방식은 같은 수익률에서도 유독 손해가 큽니다.")
        advice.append("비겁(동료·동업자)과 인성(배움·자격)으로 나를 먼저 키운 다음 "
                      "재물을 키우는 순서가 맞습니다.")
    elif not strong and wealth <= 15:
        balance -= 5
        findings.append(Finding(
            "신약재약",
            "나도 재성도 두텁지 않습니다. 큰 변동 없이 흘러가는 구조로, "
            "안정된 급여와 고정 지출 관리가 가장 잘 맞습니다.", "중", None))

    # ------------------------------------------------------------------
    # 2. 식상생재 — 만들어 파는 흐름
    # ------------------------------------------------------------------
    flow = 50.0
    if output >= 20 and wealth >= 18:
        flow += 24
        findings.append(Finding(
            "식상생재",
            "만들어 내보내는 힘이 재물로 이어지는 흐름이 있습니다. 재물운에서 "
            "가장 건강한 구조로, 내 손에서 나온 것을 파는 방식이 잘 맞습니다.",
            "강", True))
    elif output <= 10 and wealth >= 22:
        flow -= 12
        findings.append(Finding(
            "식상 없는 재성",
            "재성은 있으나 그것을 낳아 주는 식상이 비었습니다. 들어오는 돈이 "
            "내 생산이 아니라 바깥 사정에 달리기 쉽습니다.", "중", False))
        advice.append("재물의 원천을 하나라도 '내가 만드는 것'으로 바꾸십시오. "
                      "그것이 이 구조에서 수입을 안정시키는 가장 직접적인 방법입니다.")

    # ------------------------------------------------------------------
    # 3. 비겁탈재 — 새는 자리
    # ------------------------------------------------------------------
    leak = 50.0
    if rival >= 32 and wealth <= 18:
        leak -= 24
        findings.append(Finding(
            "비겁탈재",
            "비겁이 재성을 겁탈하는 구조입니다. 동업, 보증, 돈을 빌려주는 일, "
            "형제·동료와의 금전 거래에서 손실이 나기 쉽습니다.", "강", False))
        advice.append("돈이 오가는 관계는 반드시 문서로 남기십시오. "
                      "이 구조에서 구두 약속은 거의 예외 없이 손해로 끝납니다.")
    elif rival >= 28:
        leak -= 10
        findings.append(Finding(
            "비겁 강함",
            "함께 나누는 힘이 강합니다. 사람은 모이지만 내 몫이 줄어드는 쪽으로 "
            "작용하기 쉽습니다.", "중", False))

    if f.has_shinsal("역마") and wealth >= 18:
        leak += 8
        findings.append(Finding(
            "역마 + 재성",
            "움직여서 버는 구조입니다. 한자리에 머무는 일보다 이동·유통·해외가 "
            "걸린 일에서 재물이 붙습니다.", "중", True))

    # ------------------------------------------------------------------
    # 4. 재고(財庫) — 묻힌 재물
    # ------------------------------------------------------------------
    store_branch = STORAGE_BRANCH.get(wealth_element)
    # 시주를 모르는 사주는 세 기둥만 들어 있다. `pillars` 가 그걸 걸러 준다.
    branches = [p.branch for p in f.saju.pillars]
    if store_branch and store_branch in branches:
        opened = any(store_branch in r.members for r in f.relations.of_kind("충"))
        if opened:
            leak += 12
            findings.append(Finding(
                f"재고({store_branch}) 열림",
                f"재성({wealth_element})이 묻히는 고(庫)가 원국에 있고 충으로 "
                "열려 있습니다. 묶여 있던 돈이 목돈으로 움직이는 구조입니다.",
                "강", True))
        else:
            findings.append(Finding(
                f"재고({store_branch}) 닫힘",
                f"재성({wealth_element})의 고(庫)가 있으나 닫혀 있습니다. 모으는 "
                "힘은 있는데 쓰거나 굴리지 못하고 묶어 두기 쉽습니다. 고를 여는 "
                "것은 충(沖)이라, 전통적으로 그 글자가 오는 해에 목돈이 움직인다고 "
                "봅니다.", "중", None))

    if f.has_shinsal("금여"):
        findings.append(Finding(
            "금여",
            "타고난 복록의 별로 봅니다. 생활이 급격히 무너지지 않는 쪽입니다.",
            "중", True))

    score = blend([
        (balance, 2.5),
        (flow, 2.0),
        (leak, 2.0),
        (scale(wealth, 5, 35), 1.0),
        (f.axes["실행력"], 1.0),
    ])

    if not advice:
        advice.append("재물을 크게 새게 하는 구조는 두드러지지 않습니다. "
                      "아래 시기 항목에서 재물 신호가 강한 해를 참고하십시오.")

    return DomainReading(
        domain="재물운",
        headline=f"재성 {wealth:.0f}% · {f.elements.strength_label}"
                 + (" · 식상생재" if output >= 20 and wealth >= 18 else ""),
        score=score,
        findings=findings,
        advice=advice,
        timing_events=["재물"],
    )
