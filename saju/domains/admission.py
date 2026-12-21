"""진학운(進學運) — 시험과 학교라는 제도를 통과하는 힘.

공부운과 다르다. 공부운은 '배우는 방식'을, 진학운은 '제도를 통과하는 힘'을 본다.
혼자 깊이 파는 데는 탁월한데 입시에서는 고전하는 사람이 있고 그 반대도 있어서,
전통 명리는 이 둘을 갈라 본다.

제도를 통과하는 데 쓰이는 것

* **인성(印星)** — 받아들이고 쌓는 힘. 학문의 별이자 합격의 별로 본다.
* **관성(官星)** — 규율과 제도. 시험 일정을 지키게 하는 힘이다.
* **관인상생(官印相生)** — 관성이 인성을 살리는 흐름. 전통적으로 시험 합격의
  가장 좋은 구조로 본다.
* **문창·학당·문곡** — 글과 시험의 신살.
* **재극인(財剋印)** — 재성이 인성을 깨는 구조. 관심이 흩어져 공부가 밀린다.
"""

from __future__ import annotations

from ..features import Features
from .base import DomainReading, Finding, blend, register, scale


@register("진학", "진학운", "인성·관성과 문창으로 본 시험·입시의 힘", order=12)
def read_admission(f: Features) -> DomainReading:
    findings: list[Finding] = []
    advice: list[str] = []

    seal = f.group("인성")
    officer = f.group("관성")
    wealth = f.group("재성")

    # ------------------------------------------------------------------
    # 1. 인성 — 받아들여 쌓는 힘
    # ------------------------------------------------------------------
    seal_score = scale(seal, 5, 40)
    if seal >= 32:
        findings.append(Finding(
            "인성 두터움",
            "받아들이고 쌓는 힘이 강합니다. 장기 수험에 필요한 기본 체력이 "
            "갖춰져 있습니다. 다만 자료만 모으다 시험장에 가는 쪽으로도 "
            "흐르기 쉽습니다.", "강", True))
        advice.append("입력을 줄이고 문제 풀이 비중을 올리십시오. "
                      "이 구조는 '덜 읽고 더 푸는' 쪽으로 바꿀 때 점수가 오릅니다.")
    elif seal <= 12:
        findings.append(Finding(
            "인성 부족",
            "쌓아 두는 힘이 약합니다. 읽은 것이 오래 남지 않아 같은 범위를 "
            "여러 번 돌려야 합니다.", "강", False))
        advice.append("회독 수를 늘리는 쪽이 이 구조에는 맞습니다. "
                      "한 번 깊이보다 여러 번 얕게가 효율이 높습니다.")

    # ------------------------------------------------------------------
    # 2. 관성 — 제도와 규율
    # ------------------------------------------------------------------
    officer_score = scale(officer, 5, 35)
    if officer <= 10:
        officer_score -= 10
        findings.append(Finding(
            "관성 부족",
            "밖에서 걸어 주는 규율이 약합니다. 스스로 세운 계획이 무너지기 쉬워 "
            "독학으로 긴 시험을 끌고 가기가 가장 어려운 유형입니다.", "강", False))
        advice.append("강제력이 있는 장치를 먼저 붙이십시오. 스터디, 학원 일정, "
                      "모의고사 예약처럼 어기면 손해가 나는 구조가 필요합니다.")
    elif officer >= 30:
        findings.append(Finding(
            "관성 강함",
            "제도와 규칙 안에서 움직이는 힘이 강합니다. 정해진 커리큘럼과 "
            "시험 일정이 오히려 편한 유형입니다.", "강", True))

    # ------------------------------------------------------------------
    # 3. 관인상생 — 시험 합격의 전통적 길상 구조
    # ------------------------------------------------------------------
    flow_score = 50.0
    if seal >= 20 and officer >= 20:
        flow_score += 22
        findings.append(Finding(
            "관인상생",
            "관성이 인성을 살리는 흐름입니다. 전통적으로 시험·자격·학위처럼 "
            "제도가 인정하는 관문을 통과하는 데 가장 좋은 구조로 봅니다.",
            "강", True))
    elif wealth >= 28 and seal <= 15:
        flow_score -= 22
        findings.append(Finding(
            "재극인",
            "재성이 인성을 깹니다. 현실의 관심사(돈, 사람, 일)가 공부를 밀어내기 "
            "쉬운 구조입니다. 머리가 나쁜 것이 아니라 공부가 뒤로 밀리는 "
            "것이라는 점이 중요합니다.", "강", False))
        advice.append("학습 시간을 먼저 떼어 놓고 나머지 일정을 그 뒤에 배치하십시오. "
                      "순서를 바꾸는 것만으로 이 구조의 손해가 크게 줄어듭니다.")

    # ------------------------------------------------------------------
    # 4. 문창·학당·문곡·천을 — 시험의 신살
    # ------------------------------------------------------------------
    star_score = 50.0
    for name, text in (
        ("문창귀인", "글과 시험의 별입니다. 필기·논술형에서 실제로 유리하게 작용합니다."),
        ("학당귀인", "배움의 자리에 앉는 별입니다. 학교·연구기관과 인연이 깊습니다."),
        ("문곡귀인", "문장과 학술의 별입니다. 쓰면서 정리하는 공부가 특히 잘 맞습니다."),
        ("천을귀인", "어려울 때 도와주는 별입니다. 결정적 순간에 사람의 도움을 받습니다."),
    ):
        if f.has_shinsal(name):
            star_score += 10 if f.shinsal_prominent(name) else 6
            findings.append(Finding(
                name, text, "강" if f.shinsal_prominent(name) else "중", True))

    if f.has_shinsal("역마") and f.shinsal_prominent("역마"):
        findings.append(Finding(
            "역마 뚜렷",
            "자리를 옮겨 배우는 구조입니다. 유학, 타지 진학, 편입처럼 환경을 "
            "바꾸는 선택이 이 사주에는 손해가 아니라 이득으로 작용합니다.",
            "강", True))

    if f.has_shinsal("화개") and f.shinsal_prominent("화개"):
        findings.append(Finding(
            "화개 뚜렷",
            "홀로 깊이 파는 힘이 강합니다. 경쟁형 입시보다 연구·전형·논문처럼 "
            "혼자 쌓은 것을 평가받는 길이 더 맞습니다.", "강", None))

    score = blend([
        (seal_score, 2.0),
        (officer_score, 1.5),
        (flow_score, 2.0),
        (star_score, 1.5),
        (f.axes["지구력"], 1.5),
        (f.axes["흡수력"], 1.0),
    ])

    if not advice:
        advice.append("진학을 가로막는 구조는 두드러지지 않습니다. "
                      "아래 시기 항목에서 진학 신호가 강한 해를 참고하십시오.")

    return DomainReading(
        domain="진학운",
        headline=f"인성 {seal:.0f}% · 관성 {officer:.0f}%"
                 + (" · 관인상생" if seal >= 20 and officer >= 20 else ""),
        score=score,
        findings=findings,
        advice=advice,
        timing_events=["진학"],
    )
