"""두뇌 직업 — 능력 축에서 직업 적합도를 낸다.

스무 개 직업마다 요구하는 능력의 비중을 적어 두고, 원국에서 나온 능력 축과
가중 내적을 계산한다. 비중은 전통 명리에 없는 값이라 전적으로 이 패키지의
판단이며, 그래서 각 직업의 `weights` 를 그대로 드러내 두었다. 동의하지 않으면
숫자를 고치면 된다.

중요한 전제 하나. **이 점수는 어울림이지 재능의 상한이 아니다.** 적합도가
40인 직업을 택해 잘하는 사람은 얼마든지 있다. 그래서 상위 몇 개만 보여 주고
하위는 보여 주지 않는다. "당신은 이 일에 안 맞는다"는 말은 이 패키지가 할 수
있는 말이 아니다.
"""

from __future__ import annotations

from dataclasses import dataclass

from ..features import AxisScores, Features
from .base import DomainReading, Finding, register

__all__ = ["Career", "CAREERS", "CareerFit", "read_career"]


@dataclass(frozen=True)
class Career:
    """두뇌를 쓰는 직업 하나와 그 직업이 요구하는 능력 비중."""

    name: str
    field: str
    weights: dict[str, float]
    blurb: str
    advice: str


def _c(name, field, blurb, advice, **weights) -> Career:
    return Career(name, field, weights, blurb, advice)


CAREERS: list[Career] = [
    _c("기초과학 연구자", "연구",
       "물리·수학·생물처럼 답이 정해지지 않은 문제를 오래 붙들고 있는 일",
       "학부 때부터 한 연구실에 깊이 붙는 편이 유리합니다. 논문 읽기를 일상 루틴으로 만드세요.",
       몰입력=3.0, 논리력=2.5, 창의력=2.0, 지구력=1.5, 흡수력=1.5, 직관력=1.0),
    _c("공학 R&D", "연구",
       "제약 조건 안에서 실제로 동작하는 것을 만들어 내는 일",
       "이론과 구현을 같이 굴리세요. 손으로 만들어 본 경험이 곧 경쟁력이 됩니다.",
       논리력=2.5, 실행력=2.0, 정밀성=2.0, 몰입력=1.8, 창의력=1.5, 지구력=1.2),
    _c("소프트웨어 개발자", "기술",
       "추상적인 구조를 코드로 옮기고 끊임없이 고쳐 나가는 일",
       "만들고 싶은 것을 정해 끝까지 완성해 보는 경험이 자격증보다 낫습니다.",
       논리력=2.8, 몰입력=2.0, 정밀성=1.8, 창의력=1.5, 실행력=1.5, 흡수력=1.2),
    _c("데이터 사이언티스트·AI", "기술",
       "데이터에서 구조를 찾아내고 모델로 세우는 일",
       "수학 기초와 코드 중 하나라도 비면 금방 한계가 옵니다. 둘을 같이 끌고 가세요.",
       논리력=2.8, 정밀성=2.2, 흡수력=1.8, 창의력=1.5, 몰입력=1.5, 직관력=1.2),
    _c("의사·의료인", "의료",
       "방대한 지식을 외우고 사람의 몸 상태를 판단하는 일",
       "압도적인 암기량을 버티는 체력과 루틴이 먼저입니다. 장기전으로 설계하세요.",
       흡수력=2.5, 지구력=2.5, 정밀성=2.0, 직관력=1.5, 실행력=1.5, 소통력=1.2),
    _c("약사·바이오 연구", "의료",
       "물질과 생체의 상호작용을 다루는, 정확성이 곧 안전인 일",
       "화학·생물의 기본기를 반복해서 다지는 것이 가장 확실한 투자입니다.",
       정밀성=2.8, 흡수력=2.2, 논리력=1.8, 지구력=1.8, 몰입력=1.2),
    _c("법조인", "법·행정",
       "규칙 체계를 해석하고 사실에 적용해 결론을 내는 일",
       "장기 수험이 관문입니다. 리듬을 잃지 않는 생활 설계가 실력만큼 중요합니다.",
       논리력=2.5, 지구력=2.5, 흡수력=2.2, 표현력=1.8, 경쟁력=1.5, 정밀성=1.2),
    _c("행정·공공정책", "법·행정",
       "제도를 설계하고 운영하며 이해관계를 조율하는 일",
       "시험 통과가 끝이 아니라 시작입니다. 사람과 제도를 함께 보는 눈을 기르세요.",
       지구력=2.5, 흡수력=2.0, 소통력=2.0, 논리력=1.8, 실행력=1.5),
    _c("교수·학자", "교육",
       "스스로 질문을 만들고 연구하며 그것을 가르치는 일",
       "긴 무보상 구간을 견디는 일입니다. 연구 자체가 즐거운지 먼저 확인하세요.",
       몰입력=2.8, 흡수력=2.2, 표현력=2.0, 논리력=2.0, 창의력=1.8, 지구력=1.5),
    _c("교사·강사", "교육",
       "어려운 것을 알아듣게 바꿔 전달하는 일",
       "잘 아는 것과 잘 가르치는 것은 다릅니다. 설명을 연습 대상으로 삼으세요.",
       표현력=2.8, 소통력=2.5, 흡수력=1.8, 지구력=1.8, 창의력=1.2),
    _c("작가·저널리스트", "언어·콘텐츠",
       "취재하고 사유한 것을 글로 구조화해 내보내는 일",
       "매일 정해진 분량을 쓰는 습관이 재능보다 오래갑니다.",
       표현력=3.0, 창의력=2.2, 흡수력=1.8, 직관력=1.5, 몰입력=1.5),
    _c("통번역·언어전문가", "언어·콘텐츠",
       "두 언어 사이의 의미를 잃지 않고 옮기는 일",
       "어휘 암기와 실전 노출을 병행하세요. 한쪽만으로는 늘지 않습니다.",
       흡수력=2.8, 표현력=2.5, 정밀성=2.0, 소통력=1.5, 지구력=1.5),
    _c("심리상담·정신건강", "사람",
       "사람의 내면을 읽고 변화가 일어나도록 돕는 일",
       "이론 학습과 자기 분석을 같이 가야 합니다. 수련 기간을 길게 잡으세요.",
       직관력=2.8, 소통력=2.5, 흡수력=2.0, 몰입력=1.5, 표현력=1.5),
    _c("회계·세무·재무", "금융",
       "숫자로 실체를 드러내고 규정에 맞게 정리하는 일",
       "규정은 계속 바뀝니다. 최신 개정을 따라가는 루틴을 만들어 두세요.",
       정밀성=3.0, 지구력=2.2, 논리력=2.0, 흡수력=1.5),
    _c("금융 애널리스트·트레이더", "금융",
       "불확실한 정보 속에서 판단하고 그 결과를 책임지는 일",
       "분석력만큼 심리 관리가 성패를 가릅니다. 자기 원칙을 글로 정해 두세요.",
       논리력=2.2, 직관력=2.2, 실행력=2.0, 정밀성=2.0, 경쟁력=1.8),
    _c("경영전략·컨설팅", "비즈니스",
       "복잡한 상황을 구조로 정리해 의사결정을 끌어내는 일",
       "프레임워크보다 현장 이해가 먼저입니다. 숫자로 말하는 훈련을 하세요.",
       논리력=2.5, 표현력=2.2, 실행력=2.0, 소통력=2.0, 경쟁력=1.5, 흡수력=1.2),
    _c("기획·프로덕트 매니저", "비즈니스",
       "무엇을 만들지 정하고 여러 사람을 한 방향으로 모으는 일",
       "설득은 결국 근거입니다. 데이터와 사용자 관찰을 함께 들고 다니세요.",
       소통력=2.5, 창의력=2.2, 실행력=2.2, 논리력=1.8, 표현력=1.8),
    _c("건축·설계", "설계",
       "제약과 아름다움을 동시에 만족시키는 구조를 그리는 일",
       "공간 감각은 많이 보고 그려야 늡니다. 답사를 공부로 치세요.",
       창의력=2.5, 정밀성=2.2, 논리력=2.0, 몰입력=1.8, 표현력=1.5),
    _c("디자인·크리에이티브", "설계",
       "의도를 시각 언어로 번역해 사람을 움직이는 일",
       "취향을 쌓는 것도 훈련입니다. 좋은 것을 많이 보고 이유를 적어 두세요.",
       창의력=3.0, 직관력=2.2, 표현력=2.0, 몰입력=1.5, 소통력=1.2),
    _c("인문·역사 연구", "연구",
       "사료와 텍스트를 읽어 맥락을 복원하고 해석하는 일",
       "언어(고전어·외국어)가 곧 도구입니다. 일찍 시작할수록 유리합니다.",
       몰입력=2.8, 흡수력=2.5, 표현력=2.2, 논리력=1.8, 지구력=1.5),
]


@dataclass
class CareerFit:
    """직업 하나에 대한 적합도."""

    career: Career
    score: float
    matched: list[tuple[str, float]]     # 요구 축 중 높게 나온 것
    lacking: list[tuple[str, float]]     # 요구 축 중 낮게 나온 것

    @property
    def grade(self) -> str:
        if self.score >= 70:
            return "매우 높음"
        if self.score >= 60:
            return "높음"
        if self.score >= 50:
            return "보통"
        if self.score >= 40:
            return "낮음"
        return "매우 낮음"

    def reason(self) -> str:
        parts = []
        if self.matched:
            parts.append(
                "강점이 맞물림: " + ", ".join(f"{a} {v:.0f}" for a, v in self.matched)
            )
        if self.lacking:
            parts.append(
                "보완 필요: " + ", ".join(f"{a} {v:.0f}" for a, v in self.lacking)
            )
        return " / ".join(parts) if parts else "두드러진 편차 없음"


def _career_fits(axes: AxisScores) -> list[CareerFit]:
    fits: list[CareerFit] = []
    for career in CAREERS:
        total_w = sum(career.weights.values())
        score = sum(axes[a] * w for a, w in career.weights.items()) / total_w
        ranked = sorted(career.weights.items(), key=lambda kv: -kv[1])
        matched = [(a, axes[a]) for a, _ in ranked if axes[a] >= 62][:3]
        lacking = [(a, axes[a]) for a, w in ranked if axes[a] <= 40 and w >= 2.0][:2]
        fits.append(CareerFit(career, round(score, 1), matched, lacking))
    return sorted(fits, key=lambda f: -f.score)

@register("두뇌직업", "두뇌 직업 적합도", "스무 개 지식 직업과의 어울림", order=11)
def read_career(f: Features) -> DomainReading:
    fits = _career_fits(f.axes)
    best = fits[0]

    findings = [
        Finding(
            f"{fit.career.name} ({fit.career.field}) {fit.score:.1f}",
            fit.career.blurb + " — " + fit.reason(),
            "강" if fit.score >= 65 else ("중" if fit.score >= 55 else "약"),
            True if fit.score >= 60 else None,
        )
        for fit in fits[:5]
    ]

    return DomainReading(
        domain="두뇌 직업 적합도",
        headline=f"{best.career.name} {best.score:.1f}",
        score=best.score,
        findings=findings,
        advice=[fit.career.advice for fit in fits[:3]],
        timing_events=["출세"],
        extras={"fits": fits},
    )
