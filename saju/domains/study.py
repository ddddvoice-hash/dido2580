"""공부운(工夫運) — 어떻게 배우는 사람인가.

이 영역은 이 패키지가 처음 만들어진 자리다. 학습 스타일 축과 조언은 능력
열한 축에서 바로 나오므로, 여기서 하는 일은 그 축을 **두 극 사이의 위치**로
바꾸어 읽기 쉽게 만드는 것이다. 점수가 높고 낮음보다 "어느 쪽으로 치우쳤는가"가
공부법을 정하는 데 실제로 쓸모가 있기 때문이다.

`Axis2` 는 그 양극 축이다. 흡수력 70·표현력 40 인 사람에게 "표현력이 낮다"고
말하는 것보다 "받아들이는 힘이 내보내는 힘보다 크니 백지 복원을 넣으라"고
말하는 쪽이 쓸 수 있는 조언이 된다.
"""

from __future__ import annotations

from dataclasses import dataclass

from ..features import (
    AXES,
    GOD_BASELINE,
    GROUP_BASELINE,
    AxisScores,
    Features,
    index_of,
)
from ..korean import josa
from ..shinsal import ShinsalHit
from ..tenstars import ElementProfile, TenGodProfile
from .base import DomainReading, Finding, register

__all__ = ["Axis2", "StudyProfile", "read_study"]


@dataclass
class Axis2:
    """두 극 사이 어디쯤인지 나타내는 축."""

    left: str
    right: str
    value: float          # -100(완전 왼쪽) ~ +100(완전 오른쪽)
    note: str

    @property
    def label(self) -> str:
        if abs(self.value) < 15:
            return f"{self.left} · {self.right} 균형"
        return self.right if self.value > 0 else self.left

    def bar(self, width: int = 21) -> str:
        mid = width // 2
        pos = max(0, min(width - 1, mid + round(self.value / 100 * mid)))
        cells = ["·"] * width
        cells[mid] = "│"
        cells[pos] = "●"
        return "".join(cells)


@dataclass
class StudyProfile:
    """공부와 관련된 성향 묶음."""

    axes: AxisScores
    style_axes: list[Axis2]
    strengths: list[str]
    cautions: list[str]
    method_tips: list[str]


def _style_axes(axes: AxisScores, gods: TenGodProfile) -> list[Axis2]:
    def spread(a: float, b: float) -> float:
        """두 점수의 차이를 -100~100 으로."""
        return round(max(-100.0, min(100.0, (b - a) * 2.0)), 1)

    total_god = sum(gods.scores.values()) or 1.0

    def godindex_of(name: str) -> float:
        """개별 십성의 지수(50이 평균)."""
        return index_of(gods.scores[name] / total_god * 100, GOD_BASELINE)

    def groupindex_of(name: str) -> float:
        """십성 그룹의 지수(50이 평균)."""
        return index_of(gods.group(name), GROUP_BASELINE)

    return [
        Axis2(
            "암기·흡수형", "이해·표현형",
            spread(axes["흡수력"], axes["표현력"]),
            "인성(받아들이는 힘)과 식상(내보내는 힘) 중 어느 쪽이 두터운가",
        ),
        Axis2(
            "제도권 시험형", "자기주도 연구형",
            spread(
                0.5 * groupindex_of("관성") + 0.5 * godindex_of("정인"),
                0.5 * groupindex_of("식상") + 0.5 * godindex_of("편인"),
            ),
            "정해진 커리큘럼·시험에 강한가, 스스로 주제를 파는 쪽에 강한가",
        ),
        Axis2(
            "꾸준한 누적형", "단기 몰입형",
            spread(axes["지구력"], axes["몰입력"]),
            "매일 조금씩 쌓는 쪽인가, 한번에 몰아쳐 끝내는 쪽인가",
        ),
        Axis2(
            "혼자 파는 쪽", "함께 겨루는 쪽",
            spread(axes["몰입력"], axes["경쟁력"]),
            "고립된 환경이 효율적인가, 경쟁과 자극이 있어야 오르는가",
        ),
        Axis2(
            "구조·논리 우선", "직관·감각 우선",
            spread(axes["논리력"], axes["직관력"]),
            "차근차근 쌓아 올리는가, 전체 그림을 먼저 잡는가",
        ),
    ]


def _study_notes(
    axes: AxisScores, gods: TenGodProfile, elements: ElementProfile,
    shinsal: list[ShinsalHit],
) -> tuple[list[str], list[str], list[str]]:
    """강점·주의점·학습법 조언을 글로 뽑는다."""
    strengths: list[str] = []
    cautions: list[str] = []
    tips: list[str] = []

    hi = {name for name, v in axes.scores.items() if v >= 65}
    lo = {name for name, v in axes.scores.items() if v <= 35}

    detail = {
        "흡수력": (
            "개념을 받아들이는 속도가 빠릅니다. 새 과목의 진입장벽이 낮은 편입니다.",
            "읽고 들은 것이 오래 남지 않는 편입니다. 입력량보다 정리가 관건입니다.",
        ),
        "표현력": (
            "이해한 것을 밖으로 꺼내는 힘이 좋습니다. 서술형·발표·논술에서 유리합니다.",
            "아는 것을 설명하려면 막히는 편입니다. 시험에서 손해를 보기 쉽습니다.",
        ),
        "논리력": (
            "구조를 세우고 끝까지 따지는 힘이 있습니다. 수리·법리·코드에 맞습니다.",
            "논리적 전개가 느슨해지기 쉽습니다. 근거를 적어 가며 푸는 습관이 필요합니다.",
        ),
        "창의력": (
            "정해진 답 밖을 보는 눈이 있습니다. 연구 주제를 스스로 잡는 데 강합니다.",
            "기존 틀 안에서 안정적으로 움직입니다. 정답이 있는 분야가 편합니다.",
        ),
        "정밀성": (
            "숫자와 디테일에서 실수가 적습니다. 계산·검증 과목에서 점수를 지킵니다.",
            "실수로 잃는 점수가 많을 수 있습니다. 검산 절차를 습관으로 만드세요.",
        ),
        "몰입력": (
            "한 주제에 오래 잠기는 힘이 강합니다. 연구와 장기 프로젝트에 맞습니다.",
            "오래 앉아 있기가 힘든 편입니다. 짧게 끊어 가는 구성이 유리합니다.",
        ),
        "지구력": (
            "매일 같은 분량을 끌고 가는 힘이 있습니다. 장기 수험에서 강합니다.",
            "일정이 흐트러지기 쉽습니다. 외부 장치(스터디·학원)로 리듬을 고정하세요.",
        ),
        "경쟁력": (
            "겨루는 상황에서 오히려 실력이 올라갑니다. 모의고사형 환경이 맞습니다.",
            "경쟁이 압박으로만 작용하기 쉽습니다. 자기 기록을 상대로 두세요.",
        ),
        "실행력": (
            "마감이 걸리면 결과를 냅니다. 압박을 동력으로 씁니다.",
            "시작이 늦어지기 쉽습니다. 마감을 인위적으로 만들어 두세요.",
        ),
        "소통력": (
            "사람을 통해 배우고 가르치며 정리하는 데 능합니다.",
            "혼자 하는 편이 효율적입니다. 그룹 스터디는 오히려 손해일 수 있습니다.",
        ),
        "직관력": (
            "전체 그림을 먼저 잡는 감이 있습니다. 새 분야 적응이 빠릅니다.",
            "감보다 절차가 안전합니다. 단계를 밟아 확인하는 쪽이 맞습니다.",
        ),
    }

    for axis in AXES:
        if axis in hi:
            strengths.append(f"[{axis} {axes[axis]:.0f}] {detail[axis][0]}")
        elif axis in lo:
            cautions.append(f"[{axis} {axes[axis]:.0f}] {detail[axis][1]}")

    # 구조적 조합에서 나오는 조언
    if axes["흡수력"] - axes["표현력"] >= 20:
        tips.append(
            "받아들이는 힘이 내보내는 힘보다 큽니다. 읽은 다음 반드시 백지에 "
            "복원하거나 남에게 설명하는 단계를 넣어야 점수로 바뀝니다."
        )
    if axes["표현력"] - axes["흡수력"] >= 20:
        tips.append(
            "내보내는 힘이 앞섭니다. 아는 것처럼 느껴지는 착각을 조심하고, "
            "기본서를 처음부터 한 번 통독하는 시간을 따로 확보하세요."
        )
    if axes["몰입력"] >= 60 and axes["지구력"] <= 45:
        tips.append(
            "몰아치기형입니다. 짧고 굵은 집중 구간을 여러 번 배치하고, "
            "쉬는 날을 계획에 미리 넣어 번아웃을 관리하세요."
        )
    if axes["지구력"] >= 60 and axes["몰입력"] <= 45:
        tips.append(
            "누적형입니다. 하루 분량을 작게 고정해 오래 끌고 가는 방식이 맞고, "
            "벼락치기 전략으로 바꾸면 오히려 손해입니다."
        )
    if gods.group("재성") >= 28 and gods.group("인성") <= 15:
        tips.append(
            "재성이 인성을 누르는 구조입니다(재극인). 관심사가 넓게 흩어져 "
            "공부가 뒤로 밀리기 쉬우니, 학습 시간을 먼저 떼어 놓고 나머지를 "
            "배치하는 순서로 바꾸세요."
        )
    if gods.group("인성") >= 35:
        tips.append(
            "인성이 매우 두텁습니다. 자료를 모으고 계획을 다듬는 데 시간을 "
            "다 쓰기 쉽습니다. 입력을 줄이고 문제 풀이 비중을 올리세요."
        )
    if gods.group("관성") <= 10:
        cautions.append(
            "[관성 부족] 외부에서 걸어 주는 규율이 약합니다. 스스로 정한 "
            "계획은 무너지기 쉬우니 시험 일정·스터디처럼 강제력이 있는 "
            "장치를 붙이는 편이 안전합니다."
        )
    if elements.missing:
        lacking = "·".join(elements.missing)
        tips.append(
            f"오행 중 {josa(lacking, '이')} 거의 없습니다. "
            "해당 성향의 과목이나 활동을 의도적으로 섞으면 균형이 잡힙니다."
        )

    for hit in shinsal:
        if hit.is_prominent:
            tips.append(
                f"{josa(hit.name, '이')} {'·'.join(hit.positions)}에 있어 작용이 "
                f"뚜렷합니다. {hit.meaning}."
            )

    return strengths, cautions, tips

@register("공부", "공부운", "학습 스타일과 공부법", order=10)
def read_study(f: Features) -> DomainReading:
    """능력 축에서 공부 영역의 해석을 만든다."""
    style = _style_axes(f.axes, f.gods)
    strengths, cautions, tips = _study_notes(
        f.axes, f.gods, f.elements, f.shinsal_in("공부")
    )

    findings: list[Finding] = []
    for axis in style:
        findings.append(Finding(
            f"{axis.left} ↔ {axis.right}",
            f"{axis.label} — {axis.note}",
            "강" if abs(axis.value) >= 40 else ("중" if abs(axis.value) >= 15 else "약"),
            None,
        ))
    for text in strengths:
        label, _, body = text.partition("] ")
        findings.append(Finding(label.lstrip("["), body, "강", True))
    for text in cautions:
        label, _, body = text.partition("] ")
        findings.append(Finding(label.lstrip("["), body, "강", False))

    # 공부 영역의 점수는 학습에 직접 쓰이는 다섯 축의 평균으로 둔다.
    core = ("흡수력", "논리력", "몰입력", "지구력", "정밀성")
    score = round(sum(f.axes[a] for a in core) / len(core), 1)

    if not tips:
        # 구조적 조합이 하나도 안 걸리는 사주가 있다. 그렇다고 대응을 비워
        # 내보내면 "읽을 것은 있는데 할 것이 없는" 해석이 된다. 가장 높은
        # 축과 가장 낮은 축을 짚어 주는 것으로 최소한의 쓸모를 남긴다.
        best = max(AXES, key=lambda a: f.axes[a])
        worst = min(AXES, key=lambda a: f.axes[a])
        tips.append(
            f"뚜렷하게 치우친 구조가 없습니다. {josa(best, '이')} 가장 높고 "
            f"{josa(worst, '이')} 가장 낮으니, 공부법을 고를 때 "
            f"{josa(best, '을')} 쓰는 방식을 먼저 시도하고 {worst}에 기대는 "
            "방식은 뒤로 미루십시오."
        )
        tips.append(
            "치우침이 없다는 것은 어느 공부법이든 적당히 통한다는 뜻이기도 "
            "합니다. 방법을 고르는 데 시간을 쓰기보다 하나를 정해 분량을 "
            "채우는 쪽이 이 유형에는 효율이 높습니다."
        )

    top = max(AXES, key=lambda a: f.axes[a])
    return DomainReading(
        domain="공부운",
        headline=f"{style[0].label} · 최고 능력축 {top} {f.axes[top]:.0f}",
        score=score,
        findings=findings,
        advice=tips,
        timing_events=["진학"],
        extras={"style_axes": style, "strengths": strengths, "cautions": cautions},
    )
