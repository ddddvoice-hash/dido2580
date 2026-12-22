"""궁합(宮合) — 두 사람, 그리고 국가별 외국 인연.

궁합의 본체는 두 사람의 명식이다. 서로의 일간이 어떤 관계를 맺는지, 일지가
합을 이루는지 충을 맞는지, 한쪽의 용신을 다른 쪽이 들고 있는지. `pair` 가
그것을 본다.

국가별은 그 다음이다. 명리에 '나라 표'는 없다. 있는 것은 **방위**뿐이고,
방위에는 오행이 붙는다. 그래서 여기 국가 표는 두 가지를 손으로 적어 만들었다.

1. **서울에서 본 방위** — 전통이 쓰는 것은 이쪽이다.
2. **풍토** — 덥고 습하면 화·수, 춥고 큰물이면 수, 내륙 건조하면 토·금.

둘을 합쳐 나라마다 오행을 한둘 붙이고, 그것이 그 사람의 용신을 받치는지
기신을 보태는지로 점수를 낸다. **그 나라 사람의 사주를 본 것이 아니다.**
어느 나라 사람이든 명식은 제각각이고, 실제 궁합은 그 사람 하나하나로 갈린다.
국가별은 "어느 쪽 땅과 사람이 내 기운을 덜 거스르는가"를 가늠하는 눈금이지
사람을 가리는 체가 아니다.

미국처럼 유파가 갈리는 나라는 표에 그대로 적어 두었다. 태평양 건너 **동쪽**
으로 보는 쪽과, 서양이니 **금(金)**으로 보는 쪽이 있다.
"""

from __future__ import annotations

from dataclasses import dataclass, field

from . import constants as K
from .domains.base import Finding
from .features import Features
from .fortune import branch_relation
from .korean import josa
from .relations import STEM_COMBO
from .yongsin import DIRECTION, YongsinResult, determine_yongsin

__all__ = ["Country", "COUNTRIES", "CountryFit", "country_fits", "PairCompat", "pair"]


@dataclass(frozen=True)
class Country:
    """나라 하나 — 서울에서 본 방위와 거기 붙는 오행."""

    name: str
    direction: str                 # 서울에서 본 방위
    elements: tuple[str, ...]      # 앞엣것을 더 무겁게 본다
    why: str
    split: str = ""                # 유파가 갈리는 경우 그 사정


COUNTRIES: list[Country] = [
    Country("일본", "동", ("목", "화"), "해 뜨는 쪽이고 화산과 온천의 불이 함께 있다"),
    Country("중국 북부·베이징", "서", ("토", "금"), "대륙 내륙의 두터운 땅"),
    Country("중국 남부·홍콩", "남서", ("화", "수"), "덥고 습하며 바다가 가깝다"),
    Country("대만", "남", ("화", "수"), "아열대의 섬"),
    Country("베트남", "남", ("화", "목"), "열대의 더위에 긴 강과 숲"),
    Country("태국", "남서", ("화", "토"), "열대의 볕과 너른 평야"),
    Country("필리핀", "남동", ("화", "수"), "적도 가까운 섬과 바다"),
    Country("인도네시아", "남", ("화", "수"), "적도의 바다와 화산"),
    Country("말레이시아·싱가포르", "남", ("화", "수"), "적도의 항구"),
    Country("인도·네팔", "서남", ("토", "화"), "아대륙의 두터운 땅과 더위"),
    Country("몽골", "북서", ("토", "금"), "초원과 사막, 마른 바람"),
    Country("러시아", "북", ("수",), "춥고 큰물이 흐르는 북방"),
    Country("카자흐스탄·우즈베키스탄", "서", ("토", "금"), "내륙의 마른 땅"),
    Country("튀르키예", "서", ("금", "토"), "동과 서가 갈리는 길목"),
    Country("아랍에미리트·사우디아라비아", "서남", ("화", "토"), "사막의 볕과 모래"),
    Country("이집트·북아프리카", "서남", ("화", "토"), "사막과 큰 강"),
    Country("케냐·동아프리카", "남서", ("화", "목"), "적도의 고원과 초원"),
    Country("남아프리카공화국", "남서", ("금", "토"), "남쪽 끝의 광물과 땅"),
    Country("영국·아일랜드", "북서", ("금", "수"), "서쪽 끝의 섬, 비가 잦다"),
    Country("독일·네덜란드·폴란드", "북서", ("금", "토"), "서북의 평원과 쇠"),
    Country("프랑스", "북서", ("금", "목"), "서북이되 땅이 기름지다"),
    Country("북유럽(스웨덴·노르웨이·핀란드)", "북서", ("수", "금"), "춥고 물과 숲이 많다"),
    Country("이탈리아·스페인·그리스", "서", ("화", "토"), "지중해의 볕"),
    Country("미국", "동", ("금", "화"), "태평양 건너 동쪽, 쇠와 불이 큰 나라",
            "방위로는 동쪽이지만 '서양이니 금(金)'으로 보는 유파도 있다. "
            "두 가지로 다 보려면 금과 목을 함께 견주면 된다."),
    Country("캐나다", "동북", ("수", "금"), "춥고 물과 숲이 넓다"),
    Country("멕시코·중남미", "동남", ("화", "토"), "지구 반대편의 더운 땅"),
    Country("브라질", "동남", ("화", "목"), "적도의 숲과 더위"),
    Country("호주", "남", ("화", "토"), "남쪽의 볕과 마른 대륙"),
    Country("뉴질랜드", "남", ("수", "목"), "남쪽이되 물과 숲이 많다"),
]


@dataclass(frozen=True)
class CountryFit:
    """한 나라와의 기운 궁합."""

    country: Country
    score: float
    reasons: list[str] = field(default_factory=list)

    @property
    def grade(self) -> str:
        if self.score >= 68:
            return "잘 맞음"
        if self.score >= 57:
            return "무난함"
        if self.score >= 44:
            return "보통"
        if self.score >= 34:
            return "덜 맞음"
        return "거스름"

    def __str__(self) -> str:  # pragma: no cover - 표시용
        return f"{self.country.name} {self.score:.0f} ({self.grade})"


def country_fits(
    features: Features,
    yongsin: YongsinResult | None = None,
) -> list[CountryFit]:
    """나라마다 기운이 맞는 정도. 점수가 높은 차례로 돌려준다."""
    yongsin = yongsin or determine_yongsin(features)
    has_yeokma = features.has_shinsal("역마")
    out: list[CountryFit] = []

    for country in COUNTRIES:
        weights = (1.0,) if len(country.elements) == 1 else (0.6, 0.4)
        raw, reasons = 0.0, []
        for element, weight in zip(country.elements, weights):
            if element == yongsin.primary:
                raw += 1.0 * weight
                reasons.append(f"{josa(element, '이')} 용신입니다")
            elif element == yongsin.secondary:
                raw += 0.6 * weight
                reasons.append(f"{josa(element, '이')} 희신입니다")
            elif element in yongsin.avoid:
                raw -= 0.9 * weight
                reasons.append(f"{josa(element, '이')} 기신이라 보탤 쪽이 아닙니다")

        if country.direction.startswith(DIRECTION[yongsin.primary][0]):
            raw += 0.25
            reasons.append(f"방위가 용신 방위({DIRECTION[yongsin.primary]})와 겹칩니다")

        score = max(0.0, min(100.0, 50 + raw * 30))
        if has_yeokma:
            score = min(100.0, score + 4)
            reasons.append("역마가 있어 외국 인연 자체가 수월한 편입니다")
        if not reasons:
            reasons.append("용신에도 기신에도 걸리지 않아 어느 쪽으로도 기울지 않습니다")
        if country.split:
            reasons.append(country.split)

        out.append(CountryFit(country=country, score=round(score, 1), reasons=reasons))

    return sorted(out, key=lambda f: (-f.score, f.country.name))


# --------------------------------------------------------------------------
# 두 사람의 궁합
# --------------------------------------------------------------------------

@dataclass(frozen=True)
class PairCompat:
    """두 명식 사이의 궁합."""

    score: float
    findings: list[Finding] = field(default_factory=list)
    advice: list[str] = field(default_factory=list)
    headline: str = ""

    @property
    def grade(self) -> str:
        if self.score >= 72:
            return "서로 받치는 사이"
        if self.score >= 60:
            return "잘 맞는 편"
        if self.score >= 45:
            return "무난한 편"
        if self.score >= 34:
            return "맞춰 가야 하는 사이"
        return "부딪치기 쉬운 사이"

    def __str__(self) -> str:  # pragma: no cover - 표시용
        return f"{self.score:.0f}점 — {self.grade}"


def pair(one: Features, two: Features) -> PairCompat:
    """두 사람의 명식을 맞대어 본다.

    보는 것은 넷이다 — 일간끼리의 관계, 일지(배우자궁)끼리의 관계,
    서로의 용신을 상대가 들고 있는지, 신강·신약의 조합.
    """
    y1, y2 = determine_yongsin(one), determine_yongsin(two)
    dm1, dm2 = one.saju.day_master, two.saju.day_master
    db1, db2 = one.saju.day.branch, two.saju.day.branch
    el1 = K.STEM_ELEMENT[K.STEMS.index(dm1)]
    el2 = K.STEM_ELEMENT[K.STEMS.index(dm2)]

    findings: list[Finding] = []
    advice: list[str] = []
    raw = 0.0

    # ① 일간끼리
    if frozenset((dm1, dm2)) in STEM_COMBO:
        raw += 1.0
        findings.append(Finding("일간 천간합", f"{josa(dm1, '과')} {dm2}가 천간합을 이룹니다. "
                                "서로 끌리고 오래 붙어 있기 쉬운 짝입니다.", "강", True))
    elif el1 == el2:
        raw += 0.2
        findings.append(Finding("같은 오행 일간", f"둘 다 {el1} 일간입니다. 말이 통하고 "
                                "편하지만, 같은 것을 원해 부딪칠 수도 있습니다.", "중", None))
    elif K.SHENG[el1] == el2 or K.SHENG[el2] == el1:
        raw += 0.7
        giver, taker = (dm1, dm2) if K.SHENG[el1] == el2 else (dm2, dm1)
        findings.append(Finding("일간 상생", f"{giver} 쪽이 {taker} 쪽을 생(生)합니다. "
                                "한쪽이 받쳐 주는 구조라 편안하되, 주는 쪽이 지치지 "
                                "않도록 살펴야 합니다.", "중", True))
    elif K.KE[el1] == el2 or K.KE[el2] == el1:
        raw -= 0.5
        findings.append(Finding("일간 상극", f"{josa(el1, '과')} {el2}가 서로 극하는 사이입니다. "
                                "긴장이 있는 대신 서로를 다듬기도 합니다. 역할이 "
                                "분명하면 오히려 오래갑니다.", "중", False))

    # ② 일지끼리 — 배우자궁
    rel = branch_relation(db1, db2)
    if rel == "합":
        raw += 1.1
        findings.append(Finding("일지 합", f"배우자궁 {josa(db1, '과')} {db2}가 합을 이룹니다. "
                                "궁합에서 가장 무겁게 보는 자리입니다.", "강", True))
    elif rel == "충":
        raw -= 1.1
        findings.append(Finding("일지 충", f"배우자궁 {josa(db1, '과')} {db2}가 충합니다. "
                                "같이 있으면 자주 움직이게 되고, 사는 곳과 거리가 "
                                "관계를 좌우하기 쉽습니다.", "강", False))
        advice.append("한집에 오래 붙어 있기보다, 각자의 시간과 공간을 분명히 두는 쪽이 "
                      "오히려 오래갑니다.")
    elif rel in ("형", "해", "원진", "파"):
        raw -= 0.6
        findings.append(Finding(f"일지 {rel}", f"배우자궁끼리 {rel}합니다. 크게 깨지지는 "
                                "않아도 까닭 없이 거슬리는 일이 쌓이기 쉽습니다.", "중", False))
        advice.append("쌓아 두지 말고 그때그때 말로 풀어야 합니다. 이 관계는 "
                      "묵히면 커집니다.")
    elif db1 == db2:
        raw += 0.3
        findings.append(Finding("같은 일지", f"배우자궁이 둘 다 {db1}입니다. 사는 결이 "
                                "비슷해 편하지만 새로울 것이 적습니다.", "약", None))

    # ③ 용신을 서로 들고 있는가
    # '앞사람/뒷사람'보다 일간으로 부르는 쪽이 누구 이야기인지 분명하다.
    for _me, you, my_y, label in ((one, two, y1, f"{dm1} 일간 쪽"),
                                 (two, one, y2, f"{dm2} 일간 쪽")):
        have = you.elements.percent.get(my_y.primary, 0.0)
        if have >= 25:
            raw += 0.6
            findings.append(Finding(f"{label} 용신을 상대가 가짐",
                                    f"{label}에 필요한 {my_y.primary} 기운을 상대가 "
                                    f"{have:.0f}% 들고 있습니다. 곁에 있는 것만으로 "
                                    "채워지는 쪽입니다.", "강", True))
        elif have <= 5:
            raw -= 0.2
            findings.append(Finding(f"{label} 용신이 상대에게 없음",
                                    f"{label}에 필요한 {my_y.primary} 기운이 상대에게 "
                                    f"{have:.0f}%뿐입니다. 서로 채워 주기보다 각자 "
                                    "채워야 하는 사이입니다.", "약", False))
        for bad in my_y.avoid:
            if you.elements.percent.get(bad, 0.0) >= 35:
                raw -= 0.5
                findings.append(Finding(f"{label} 기신이 상대에게 두터움",
                                        f"{label}이 피해야 할 {bad} 기운을 상대가 "
                                        f"{you.elements.percent[bad]:.0f}%로 많이 "
                                        "들고 있습니다. 오래 붙어 있으면 피로해지기 쉽습니다.",
                                        "중", False))
                break

    # ④ 신강·신약의 조합
    s1, s2 = one.elements.is_strong, two.elements.is_strong
    if s1 != s2:
        raw += 0.4
        findings.append(Finding("강약이 엇갈림",
                                f"한쪽은 {one.elements.strength_label}, 다른 쪽은 "
                                f"{two.elements.strength_label}입니다. 미는 쪽과 "
                                "받치는 쪽이 나뉘어 역할이 분명해집니다.", "중", True))
    elif s1 and s2:
        raw -= 0.3
        findings.append(Finding("둘 다 신강", "둘 다 밀고 나가는 쪽입니다. 추진력은 "
                                "크지만 양보할 사람이 없어 자주 부딪칩니다.", "중", False))
        advice.append("결정권을 영역별로 미리 나눠 두십시오. 매번 겨루면 지칩니다.")
    else:
        raw -= 0.2
        findings.append(Finding("둘 다 신약", "둘 다 받쳐 주기를 바라는 쪽입니다. "
                                "편안하되 결정이 늦고 일이 미뤄지기 쉽습니다.", "중", False))
        advice.append("정해야 할 일에 기한을 걸어 두십시오. 둘 다 미루면 아무도 정하지 않습니다.")

    score = round(max(0.0, min(100.0, 50 + raw * 13)), 1)
    headline = (f"{dm1}({el1}) 일간과 {dm2}({el2}) 일간 — "
                f"{josa(str(round(score)) + '점', '으로')} "
                + PairCompat(score=score).grade + "입니다.")
    if not advice:
        advice.append("크게 걸리는 자리가 없습니다. 궁합보다 서로의 대운이 어긋나는 "
                      "시기를 함께 살펴 두는 편이 실제로 도움이 됩니다.")

    return PairCompat(score=score, findings=findings, advice=advice, headline=headline)
