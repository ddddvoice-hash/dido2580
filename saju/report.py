"""분석 결과를 읽을 수 있는 글로 바꾼다.

터미널에 바로 뿌릴 텍스트 리포트와, 다른 프로그램에 넘길 딕셔너리 두 가지를
지원한다. 출력은 전부 여기 모아 두었다 — 계산 모듈은 문자열을 만들지 않는다.
"""

from __future__ import annotations

from typing import Any

from datetime import datetime

from . import constants as K
from .analysis import AXES, Analysis
from .domains import DomainReading, read_all
from .features import ELEMENT_BASELINE, Features
from .fortune import SIGNALS, event_timing, luck_periods, relation_label
from .geomancy import read_geomancy
from .pillars import FourPillars

__all__ = ["text_report", "as_dict", "full_report", "full_dict"]

_RULE = "─" * 64


def _header(title: str) -> str:
    return f"\n{title}\n{_RULE}"


def _chart_section(saju: FourPillars) -> list[str]:
    out = [_header("■ 사주 원국")]
    out.append(saju.grid())
    out.append("")
    ti = saju.time_info
    for line in ti.describe():
        out.append(f"  {line}")
    out.append(
        f"  일간(나)    {saju.day_master}"
        f"({K.STEMS_HANJA[saju.day.stem_index]}) · "
        f"{saju.day_master_element}({K.ELEMENTS_HANJA[saju.day_master_element]}) · "
        f"{'양' if saju.day.is_yang else '음'}"
    )
    out.append(
        f"  띠          {K.ZODIAC[saju.year.branch_index]}"
        f"({K.BRANCHES_HANJA[saju.year.branch_index]})"
    )
    return out


def _element_section(analysis: Analysis) -> list[str]:
    ep = analysis.elements
    out = [_header("■ 오행 세력")]
    for e in K.ELEMENTS:
        mark = " ← 일간" if e == ep.day_master_element else ""
        out.append(
            f"  {e}({K.ELEMENTS_HANJA[e]})  {ep.bar(e)} {ep.percent[e]:5.1f}%{mark}"
        )
    out.append("")
    out.append(
        f"  신강신약    {ep.strength_label} "
        f"(나를 돕는 힘 {ep.support_score:.1f} : 나를 쓰는 힘 {ep.drain_score:.1f})"
    )
    if ep.missing:
        out.append(f"  약한 오행    {'·'.join(ep.missing)} — 해당 성향을 의식적으로 채우면 좋습니다")
    return out


def _god_section(analysis: Analysis) -> list[str]:
    gp = analysis.gods
    out = [_header("■ 십성 분포 — 나와 세상의 관계")]
    for g in K.GROUPS:
        pct = gp.group_percent[g]
        bar = "█" * round(pct / 100 * 24) + "·" * (24 - round(pct / 100 * 24))
        out.append(f"  {g}  {bar} {pct:5.1f}%")
    out.append("")
    out.append("  두드러진 십성")
    for name, score in gp.top(3):
        where = "·".join(gp.placements.get(name, [])) or "지장간"
        out.append(f"    {name}({where})  {K.TEN_GOD_MEANING[name]}")
    return out


def _shinsal_section(analysis: Analysis) -> list[str]:
    out = [_header("■ 학업 관련 신살")]
    if not analysis.shinsal:
        out.append("  해당하는 신살이 없습니다. 신살은 보조 근거이니 없다고 불리한 것은 아닙니다.")
        return out
    for hit in analysis.shinsal:
        star = "★" if hit.is_prominent else " "
        out.append(f"  {star} {hit.name}({'·'.join(hit.positions)})")
        out.append(f"      {hit.meaning}")
    out.append("")
    out.append("  ★ 표시는 월지·일지에 있어 작용이 뚜렷한 경우입니다.")
    return out


def _axis_section(analysis: Analysis) -> list[str]:
    axes = analysis.axes
    out = [_header("■ 공부 능력 축 (50점이 평균)")]
    for axis in sorted(AXES, key=lambda a: -axes[a]):
        out.append(f"  {axis:<5} {axes.bar(axis)} {axes[axis]:5.1f}  {AXES[axis]}")
    return out


def _style_section(analysis: Analysis) -> list[str]:
    out = [_header("■ 학습 스타일")]
    for ax in analysis.study.style_axes:
        out.append(f"  {ax.left:>12} {ax.bar()} {ax.right:<12}")
        out.append(f"               → {ax.label}")
        out.append(f"                 {ax.note}")
        out.append("")
    return out


def _notes_section(analysis: Analysis) -> list[str]:
    st = analysis.study
    out = [_header("■ 강점과 주의점")]
    if st.strengths:
        out.append("  ▸ 강점")
        for line in st.strengths:
            out.append(f"    · {line}")
    if st.cautions:
        out.append("")
        out.append("  ▸ 주의할 점")
        for line in st.cautions:
            out.append(f"    · {line}")
    if st.method_tips:
        out.append("")
        out.append("  ▸ 공부법 제안")
        for line in st.method_tips:
            out.append(f"    · {line}")
    if not (st.strengths or st.cautions or st.method_tips):
        out.append("  능력 축이 고르게 분포해 특별히 치우친 곳이 없습니다.")
    return out


def _career_section(analysis: Analysis, top: int) -> list[str]:
    out = [_header(f"■ 두뇌 직업 적합도 (상위 {top}개)")]
    for i, fit in enumerate(analysis.top_careers(top), 1):
        out.append(
            f"  {i:2d}. {fit.career.name}  [{fit.career.field}]  "
            f"{fit.score:.1f}점 · {fit.grade}"
        )
        out.append(f"      {fit.career.blurb}")
        out.append(f"      {fit.reason()}")
        out.append(f"      조언: {fit.career.advice}")
        out.append("")
    bottom = analysis.careers[-3:]
    out.append("  ▸ 상대적으로 덜 맞는 쪽")
    out.append(
        "    " + ", ".join(f"{f.career.name}({f.score:.0f})" for f in reversed(bottom))
    )
    out.append("    점수가 낮다고 못 한다는 뜻은 아닙니다. 같은 결과를 내는 데")
    out.append("    더 많은 의식적 노력이 든다는 쪽으로 읽는 편이 맞습니다.")
    return out


def _luck_section(analysis: Analysis) -> list[str]:
    saju = analysis.saju
    out = [_header("■ 대운으로 보는 학업 시기")]
    out.append(
        f"  대운 방향   {'순행' if saju.luck_forward else '역행'} · "
        f"{saju.luck_start_age:.1f}세부터 10년마다 바뀜"
    )
    out.append("")
    for reading in analysis.luck:
        gz = reading.luck.pillar
        bar = "█" * round(reading.score / 100 * 16) + "·" * (16 - round(reading.score / 100 * 16))
        out.append(
            f"  {reading.age_range:>10}  {gz.ganzhi}({gz.hanja})  "
            f"{bar} {reading.score:5.1f}  {'/'.join(reading.tags)}"
        )
    out.append("")
    favourable = analysis.best_study_years(3)
    out.append("  ▸ 학업에 유리한 시기")
    if favourable:
        for reading in favourable:
            out.append(
                f"    · {reading.age_range} ({reading.luck.pillar.ganzhi}) — {reading.comment}"
            )
    else:
        out.append("    · 학습 연령대(45세 이전)에는 뚜렷하게 유리한 대운이 없습니다.")
        out.append("      대운은 배경 조건일 뿐이니, 환경을 직접 만들어 보완하는 편이 낫습니다.")

    tough = analysis.hardest_study_years(2)
    if tough:
        out.append("")
        out.append("  ▸ 공부가 밀리기 쉬운 시기")
        for reading in tough:
            out.append(
                f"    · {reading.age_range} ({reading.luck.pillar.ganzhi}) — {reading.comment}"
            )
    return out


def _warning_section(saju: FourPillars) -> list[str]:
    if not saju.warnings:
        return []
    out = [_header("■ 계산상 유의사항")]
    for w in saju.warnings:
        out.append(f"  ! {w}")
    return out


_DISCLAIMER = """
이 결과는 전통 명리 이론을 코드로 옮긴 것입니다. 통계적으로 검증된 적성검사가
아니며, 같은 사주라도 해석하는 유파에 따라 결론이 달라집니다. 진로를 좁히는
근거가 아니라 자신을 다른 각도에서 살펴보는 재료로 쓰시기 바랍니다.
"""


def text_report(analysis: Analysis, top_careers: int = 6) -> str:
    """터미널용 텍스트 리포트."""
    saju = analysis.saju
    lines: list[str] = []
    lines.append("=" * 64)
    lines.append("  사주로 보는 공부 성향과 두뇌 직업 적성".center(58))
    lines.append("=" * 64)

    for section in (
        _chart_section(saju),
        _element_section(analysis),
        _god_section(analysis),
        _shinsal_section(analysis),
        _axis_section(analysis),
        _style_section(analysis),
        _notes_section(analysis),
        _career_section(analysis, top_careers),
        _luck_section(analysis),
        _warning_section(saju),
    ):
        lines.extend(section)

    lines.append(_RULE)
    lines.append(_DISCLAIMER.strip())
    return "\n".join(lines)


def as_dict(analysis: Analysis) -> dict[str, Any]:
    """JSON 으로 내보내기 좋은 형태."""
    saju = analysis.saju
    return {
        "원국": {
            p.label: {"간지": p.ganzhi, "한자": p.hanja,
                      "천간오행": p.stem_element, "지지오행": p.branch_element}
            for p in saju.pillars
        },
        "일간": saju.day_master,
        "일간오행": saju.day_master_element,
        "시각보정": {
            "입력": saju.time_info.wall.isoformat(),
            "기준": saju.time_info.basis.value,
            "출생지": saju.time_info.place.name,
            "적용태양시": saju.time_info.solar.isoformat(),
            "경도보정분": round(saju.time_info.longitude_shift_minutes, 1),
            "균시차분": round(saju.time_info.equation_of_time_minutes, 1),
            "서머타임": saju.time_info.dst_active,
        },
        "오행": analysis.elements.percent,
        "신강신약": {
            "판정": analysis.elements.strength_label,
            "비율": analysis.elements.strength_ratio,
        },
        "십성그룹": analysis.gods.group_percent,
        "십성": analysis.gods.scores,
        "신살": [
            {"이름": h.name, "자리": h.positions, "뚜렷함": h.is_prominent}
            for h in analysis.shinsal
        ],
        "능력축": analysis.axes.scores,
        "학습스타일": [
            {"축": f"{a.left}↔{a.right}", "값": a.value, "판정": a.label}
            for a in analysis.study.style_axes
        ],
        "강점": analysis.study.strengths,
        "주의점": analysis.study.cautions,
        "공부법": analysis.study.method_tips,
        "직업적합도": [
            {
                "직업": f.career.name,
                "분야": f.career.field,
                "점수": f.score,
                "등급": f.grade,
                "근거": f.reason(),
            }
            for f in analysis.careers
        ],
        "대운": [
            {
                "나이": r.age_range,
                "간지": r.luck.pillar.ganzhi,
                "학업점수": r.score,
                "십성": r.tags,
                "해설": r.comment,
            }
            for r in analysis.luck
        ],
        "유의사항": saju.warnings,
    }


# ==========================================================================
# 여덟 영역 전체 리포트
# --------------------------------------------------------------------------
# 위쪽은 공부·두뇌직업에 한정된 기존 리포트다. 아래는 영역이 여덟 개로 늘면서
# 더한 부분으로, `Analysis` 가 아니라 `Features` 를 받는다. 지표 계산이
# features 로 옮겨 간 뒤로는 그쪽이 모든 영역의 공통 입력이기 때문이다.
# ==========================================================================

def _yinyang_section(f: Features) -> list[str]:
    """음양오행 — 사용자가 따로 물은 항목."""
    out = [_header("■ 음양오행")]
    yy = f.yinyang
    total = yy.yang + yy.yin or 1.0
    yang_pct = yy.yang / total * 100
    bar_w = 40
    filled = round(yang_pct / 100 * bar_w)
    out.append(f"  양 {yang_pct:4.1f}%  " + "█" * filled + "░" * (bar_w - filled)
               + f"  {100 - yang_pct:4.1f}% 음")
    if yang_pct >= 70:
        out.append("  양이 크게 치우쳤습니다. 벌이고 드러내는 힘이 강한 대신 "
                   "쉬고 모으는 일이 약합니다.")
    elif yang_pct <= 30:
        out.append("  음이 크게 치우쳤습니다. 안으로 쌓고 버티는 힘이 강한 대신 "
                   "밖으로 내는 일이 늦습니다.")
    else:
        out.append("  음양이 비교적 고릅니다. 한쪽으로 쏠려 무너지는 구조는 "
                   "아닙니다.")
    out.append("")
    ep = f.elements
    for element in K.ELEMENTS:
        pct = ep.percent[element]
        base = ELEMENT_BASELINE[element]
        gap = pct - base
        sign = "＋" if gap > 0 else ("－" if gap < 0 else "　")
        out.append(
            f"  {element}({K.ELEMENTS_HANJA[element]})  {pct:5.1f}%  "
            f"{ep.bar(element)}  평균 대비 {sign}{abs(gap):4.1f}"
        )
    if ep.missing:
        out.append(f"  없는 오행: {'·'.join(ep.missing)} — "
                   "그 오행이 맡는 영역이 비어 있다는 뜻입니다.")
    out.append(f"  판정: 일간 {ep.day_master_element} · {ep.strength_label}"
               f"(생조 비율 {ep.strength_ratio * 100:.0f}%)")
    return out


def _relations_section(f: Features) -> list[str]:
    """합·충·형·해·파·원진, 그리고 합화(合化) 여부 — '합일기운'."""
    out = [_header("■ 합충형해파 · 합화(合化)")]
    rels = list(f.relations)
    if not rels:
        out.append("  원국 여덟 글자 사이에 맺히거나 부딪치는 관계가 없습니다.")
        out.append("  좋고 나쁨이 아니라, 글자들이 서로 간섭하지 않고 "
                   "제 역할만 한다는 뜻입니다.")
        return out
    for r in rels:
        mark = ""
        if r.becomes:
            mark = " 【化】" if r.transformed else " 【불화】"
        out.append(
            f"  {r.kind}({r.detail})  {'·'.join(r.members)}  "
            f"[{'·'.join(r.positions)}]"
            + (f" → {r.becomes}" if r.becomes else "") + mark
        )
        if r.note:
            out.append(f"      {r.note}")
    combos = [r for r in rels if r.kind == "합"]
    if combos:
        done = [r for r in combos if r.transformed]
        out.append("")
        out.append(
            f"  합 {len(combos)}건 중 실제로 化한 것 {len(done)}건. "
            "합이 맺혔다고 모두 다른 오행으로 바뀌는 것은 아니며, "
            "월령과 화신(化神)의 세력이 받쳐 줘야 비로소 化합니다."
        )
    return out


def _domain_section(reading: DomainReading) -> list[str]:
    """영역 하나를 글로 옮긴다."""
    title = f"■ {reading.domain}"
    if reading.score is not None:
        title += f"   {reading.score:.1f}점 ({reading.grade})"
    out = [_header(title)]
    if reading.score is not None:
        out.append(f"  {reading.bar(32)}")
    out.append(f"  {reading.headline}")
    out.append("")
    for finding in reading.findings:
        out.append(f"  [{finding.mark}{finding.strength}] {finding.label}")
        for line in _wrap(finding.text, 60):
            out.append(f"        {line}")
    if reading.advice:
        out.append("")
        out.append("  ▸ 대응")
        for advice in reading.advice:
            lines = _wrap(advice, 58)
            out.append(f"    · {lines[0]}")
            for line in lines[1:]:
                out.append(f"      {line}")
    return out


def _wrap(text: str, width: int) -> list[str]:
    """한글 기준으로 적당히 접는다. 공백에서만 끊는다."""
    words = text.split(" ")
    lines: list[str] = []
    current = ""
    for word in words:
        if current and len(current) + 1 + len(word) > width:
            lines.append(current)
            current = word
        else:
            current = f"{current} {word}".strip()
    if current:
        lines.append(current)
    return lines or [""]


def _fortune_section(
    f: Features, from_year: int, to_year: int, events: list[str] | None = None
) -> list[str]:
    """운세 — 대운 흐름과 사건별 시기."""
    out = [_header("■ 운세 — 대운의 흐름")]
    for period in luck_periods(f):
        out.append(
            f"  {period.label:<12} {period.pillar}  "
            f"{period.stem_god}/{period.branch_god}"
            + (f"  [일지와 {relation_label(period.day_branch_relation)}]"
               if period.day_branch_relation else "")
        )

    out.append(_header(f"■ 운세 — 사건별 시기 ({from_year}~{to_year})"))
    out.append("  점수가 아니라 신호의 세기로 읽습니다. 사건의 시기는 본래")
    out.append("  확정할 수 없고, 아래는 '그 사건과 맞물리는 구간'일 뿐입니다.")
    out.append("")
    for event in (events or list(SIGNALS)):
        hits = event_timing(f, event, from_year, to_year)
        if not hits:
            out.append(f"  {event:<4} — 이 기간에 뚜렷한 신호 없음")
            continue
        picks = "  ".join(f"{h.year}년({h.grade})" for h in hits[:3])
        out.append(f"  {event:<4} — {picks}")
        top = hits[0]
        if top.reasons:
            out.append(f"         근거({top.year}): {', '.join(top.reasons[:3])}")
    return out


def _geomancy_section(f: Features) -> list[str]:
    """지리·풍수 — 사람 쪽 방위 친화성과, 터를 못 보는 이유."""
    g = read_geomancy(f)
    out = [_header("■ 지리 · 방위 (용신 기준)")]
    out.append(f"  {g.yongsin}")
    for reason in g.yongsin.reasons:
        for line in _wrap(reason, 60):
            out.append(f"      {line}")
    out.append("")
    for a in g.favourable:
        out.append(
            f"  [{a.role}] {a.element}({K.ELEMENTS_HANJA[a.element]}) → "
            f"{a.direction}  색 {a.colors}  수 {a.numbers[0]}·{a.numbers[1]}"
        )
        out.append(f"         {a.terrain}")
        out.append(f"         {a.note}")
    if g.avoid:
        names = ", ".join(f"{a.element}({a.direction})" for a in g.avoid)
        out.append(f"  [기신] {names} — 보태기보다 덜어내는 쪽")

    out.append(_header("■ 풍수를 보려면 — 사주 밖에서 필요한 것"))
    for line in g.limits:
        wrapped = _wrap(line, 58)
        out.append(f"  · {wrapped[0]}")
        for extra in wrapped[1:]:
            out.append(f"    {extra}")
    return out


def full_report(
    f: Features,
    from_year: int | None = None,
    years: int = 20,
    only: list[str] | None = None,
) -> str:
    """여덟 영역 전체 리포트.

    Args:
        f: `build_features` 가 만든 공용 지표.
        from_year: 시기 분석의 시작 연도. 기본값은 올해.
        years: 몇 해를 볼지.
        only: 특정 영역만 보고 싶을 때의 영역 키 목록.
    """
    start = from_year or datetime.now().year
    saju = f.saju

    out: list[str] = ["사주팔자 종합 리포트", "=" * 64]
    out += _chart_section(saju)
    out += _yinyang_section(f)
    out += _relations_section(f)
    out += _shinsal_full_section(f)

    for reading in read_all(f, only=only):
        out += _domain_section(reading)

    if only is None:
        out += _fortune_section(f, start, start + years)
        out += _geomancy_section(f)

    out += _warning_section(saju)
    out.append("")
    out.append(_RULE)
    out.append(
        "  이 리포트는 전통 명리의 규칙을 코드로 옮긴 결과입니다. "
        "일어날 일을 맞히는 것이 아니라,"
    )
    out.append(
        "  같은 구조를 두고 선조들이 무엇을 조심하고 무엇을 권했는지를 "
        "정리한 것으로 읽어 주십시오."
    )
    return "\n".join(out)


def _shinsal_full_section(f: Features) -> list[str]:
    """신살을 영역 태그와 함께 보여 준다."""
    out = [_header("■ 신살 (영역별)")]
    if not f.shinsal:
        out.append("  해당하는 신살이 없습니다.")
        return out
    for hit in f.shinsal:
        tags = "·".join(hit.categories)
        mark = "◆" if hit.is_prominent else " "
        out.append(f"  {mark} {hit.name:<8} [{tags}]  {'·'.join(hit.positions)}")
        for line in _wrap(hit.meaning, 58):
            out.append(f"       {line}")
    out.append("")
    out.append("  ◆ 는 월지·일지에 걸려 작용이 뚜렷한 것입니다.")
    return out


def full_dict(
    f: Features,
    from_year: int | None = None,
    years: int = 20,
    only: list[str] | None = None,
) -> dict[str, Any]:
    """여덟 영역 전체를 딕셔너리로. API·JSON 용.

    `only` 를 주면 그 영역만 담고, 시기·방위는 생략한다 — 텍스트 리포트가
    `--only` 에서 그렇게 동작하므로 JSON 도 같은 모양이어야 혼란이 없다.
    """
    start = from_year or datetime.now().year
    out: dict[str, Any] = {
        "원국": {
            "연주": str(f.saju.year), "월주": str(f.saju.month),
            "일주": str(f.saju.day), "시주": str(f.saju.hour),
        },
        "음양": {"양": f.yinyang.yang, "음": f.yinyang.yin},
        "오행": f.elements.percent,
        "십성그룹": f.gods.group_percent,
        "궁위": {
            name: {"의미": p.stands_for, "천간십성": p.stem_god,
                   "지지십성": p.branch_god, "십이운성": p.stage,
                   "공망": p.is_void}
            for name, p in f.palaces.items()
        },
        "신살": [
            {"이름": h.name, "영역": list(h.categories),
             "자리": h.positions, "뚜렷": h.is_prominent}
            for h in f.shinsal
        ],
        "관계": [
            {"종류": r.kind, "상세": r.detail, "글자": list(r.members),
             "자리": list(r.positions), "化": r.becomes, "성립": r.transformed}
            for r in f.relations
        ],
        "능력축": f.axes.scores,
        "영역": {
            r.domain: {
                "점수": r.score, "등급": r.grade, "요약": r.headline,
                "근거": [
                    {"항목": x.label, "설명": x.text, "세기": x.strength,
                     "길흉": x.favourable}
                    for x in r.findings
                ],
                "대응": r.advice,
            }
            for r in read_all(f, only=only)
        },
    }
    if only:
        return out

    geo = read_geomancy(f)
    out["시기"] = {
        event: [
            {"연도": h.year, "간지": h.year_label, "신호": h.grade,
             "근거": h.reasons}
            for h in event_timing(f, event, start, start + years)
        ]
        for event in SIGNALS
    }
    out["방위"] = {
        "용신": geo.yongsin.primary,
        "희신": geo.yongsin.secondary,
        "유리한 방위": [a.direction for a in geo.favourable],
        "주의": "풍수의 터 감정은 사주만으로 불가능합니다. "
                "geomancy.site_limits() 를 참고하십시오.",
    }
    return out
