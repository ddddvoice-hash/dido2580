"""명령줄 인터페이스.

    python -m saju 1990-05-15 10:30 --male              # 공부·두뇌직업 리포트
    python -m saju 1990-05-15 10:30 --male --full       # 여덟 영역 전체
    python -m saju 1990-05-15 10:30 --male --only 결혼 자식
    python -m saju 1990-05-15 --female --no-hour --place 부산
    python -m saju 1990-05-15 10:30 --male --full --json > result.json
    python -m saju --almanac 2026-02                    # 만세력 (생년월일 불필요)
"""

from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime

from .almanac import month_table
from .analysis import analyze
from .domains import all_domains
from .features import build_features
from .pillars import FourPillars, build_saju
from .report import as_dict, full_dict, full_report, life_report, text_report
from .solar_terms import BACKEND
from .timeutil import PLACES, TimeBasis

_BASIS = {
    "standard": TimeBasis.STANDARD,
    "local": TimeBasis.LOCAL_MEAN,
    "true": TimeBasis.TRUE_SOLAR,
}


def _parse_birth(date_str: str, time_str: str | None) -> datetime:
    try:
        date = datetime.strptime(date_str, "%Y-%m-%d")
    except ValueError:
        raise SystemExit(f"날짜 형식이 잘못됐습니다: {date_str!r} (예: 1990-05-15)")
    if time_str is None:
        return date.replace(hour=12)
    for fmt in ("%H:%M", "%H%M", "%H"):
        try:
            t = datetime.strptime(time_str, fmt)
            return date.replace(hour=t.hour, minute=t.minute)
        except ValueError:
            continue
    raise SystemExit(f"시각 형식이 잘못됐습니다: {time_str!r} (예: 10:30)")


def _parse_pair(spec: str) -> FourPillars:
    """궁합 상대의 명식을 만든다. "1992-11-03 21:10 여" 꼴을 받는다."""
    parts = spec.replace(",", " ").split()
    if not parts:
        raise SystemExit("--pair 에 상대의 생년월일을 적어 주십시오")
    sex = "남"
    if parts[-1] in ("남", "여", "m", "f", "M", "F"):
        sex = "여" if parts[-1] in ("여", "f", "F") else "남"
        parts = parts[:-1]
    date_str, time_str = parts[0], (parts[1] if len(parts) > 1 else None)
    return build_saju(
        _parse_birth(date_str, time_str),
        is_male=sex == "남",
        hour_known=time_str is not None,
    )


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(
        prog="saju",
        description="사주팔자로 공부 성향과 두뇌 직업 적성을 분석합니다.",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog=(
            "등록된 출생지:\n  " + ", ".join(PLACES) + "\n\n"
            "예시:\n"
            "  python -m saju 1990-05-15 10:30 --male\n"
            "  python -m saju 1988-11-03 04:20 --female --place 부산 --basis true\n"
            "  python -m saju 2001-02-03 --male --no-hour --json\n"
        ),
    )
    p.add_argument("date", nargs="?", help="생년월일 (YYYY-MM-DD)")
    p.add_argument("time", nargs="?", help="출생 시각 (HH:MM). 모르면 --no-hour 를 쓰세요")

    sex = p.add_mutually_exclusive_group()
    sex.add_argument("--male", "-m", action="store_true", help="남성")
    sex.add_argument("--female", "-f", action="store_true", help="여성")

    p.add_argument("--place", "-p", default="서울", help="출생지 (기본: 서울)")
    p.add_argument(
        "--basis", "-b", default="local", choices=sorted(_BASIS),
        help="시각 보정 기준 — standard(표준시) / local(지방평균태양시, 기본) / true(진태양시)",
    )
    p.add_argument("--no-hour", action="store_true", help="출생 시각을 모를 때 (시주 제외)")
    p.add_argument(
        "--yajasi", action="store_true",
        help="야자시설 적용 — 23시 이후에도 일주를 넘기지 않습니다 (기본은 정자시설)",
    )
    p.add_argument("--careers", "-c", type=int, default=6, help="표시할 직업 개수 (기본 6)")
    p.add_argument("--luck", type=int, default=9, help="뽑을 대운 개수 (기본 9)")
    p.add_argument(
        "--full", "-F", action="store_true",
        help="여덟 영역 전체 리포트 (공부·진학·직업·재물·애정·결혼·자식 + 운세·방위)",
    )
    p.add_argument(
        "--only", nargs="+", metavar="영역",
        help="특정 영역만 — " + ", ".join(d.key for d in all_domains()),
    )
    p.add_argument(
        "--from-year", type=int, default=None,
        help="시기 분석의 시작 연도 (기본: 올해)",
    )
    p.add_argument("--years", type=int, default=20, help="시기 분석 기간 (기본 20년)")
    p.add_argument(
        "--almanac", metavar="YYYY-MM",
        help="만세력 한 달치를 찍고 끝냅니다 (생년월일 인자 불필요)",
    )
    p.add_argument(
        "--life", "-L", action="store_true",
        help="총평 · 지나온 대운 · 가까이할 것과 멀리할 것 · 신년운세 · "
             "토정비결 · 국가별 외국 인연",
    )
    p.add_argument(
        "--sections", nargs="+", metavar="꼭지",
        choices=["총평", "대운", "가까이", "신년", "토정", "국가"],
        help="--life 에서 볼 꼭지만 고릅니다",
    )
    p.add_argument(
        "--year", type=int, default=None,
        help="신년운세와 토정비결을 볼 해 (기본: 내년)",
    )
    p.add_argument(
        "--pair", metavar="상대",
        help="두 사람 궁합 — \"1992-11-03 21:10 여\" 꼴로 상대의 생년월일시와 성별",
    )
    p.add_argument("--json", action="store_true", help="JSON 으로 출력")
    p.add_argument("--version", action="version", version="saju 1.0")
    return p


def _run_almanac(spec: str) -> int:
    """`--almanac 2026-02` 처리. 사주와 무관하게 달력만 찍는다."""
    try:
        year_str, month_str = spec.split("-")
        year, month = int(year_str), int(month_str)
    except ValueError:
        raise SystemExit(f"만세력 형식이 잘못됐습니다: {spec!r} (예: 2026-02)")
    if not 1 <= month <= 12:
        raise SystemExit(f"달은 1~12 여야 합니다: {month}")
    print(month_table(year, month).render())
    return 0


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)

    if args.almanac:
        return _run_almanac(args.almanac)

    if args.date is None:
        raise SystemExit("생년월일이 필요합니다 (예: 1990-05-15). "
                         "만세력만 보려면 --almanac 2026-02 처럼 쓰세요.")
    if not (args.male or args.female):
        raise SystemExit("--male 또는 --female 중 하나가 필요합니다.")
    if args.only:
        known = {d.key for d in all_domains()}
        unknown = set(args.only) - known
        if unknown:
            raise SystemExit(
                f"모르는 영역입니다: {', '.join(sorted(unknown))}\n"
                f"가능한 값: {', '.join(sorted(known))}"
            )

    if args.time is None and not args.no_hour:
        raise SystemExit(
            "출생 시각이 없습니다. 시각을 넣거나 --no-hour 를 함께 쓰세요.\n"
            "시주는 사주 여덟 글자 중 둘을 차지하므로, 모르면 해석이 크게 흐려집니다."
        )

    birth = _parse_birth(args.date, args.time)
    if args.place not in PLACES:
        raise SystemExit(
            f"모르는 출생지입니다: {args.place!r}\n등록된 곳: {', '.join(PLACES)}"
        )

    saju = build_saju(
        birth,
        is_male=args.male,
        place=args.place,
        basis=_BASIS[args.basis],
        hour_known=not args.no_hour,
        late_zi_next_day=not args.yajasi,
        luck_count=args.luck,
    )
    # --only 를 쓰면 영역을 골라 보는 것이므로 자동으로 전체 모드가 된다.
    full = args.full or bool(args.only)

    if args.json:
        if full:
            payload = full_dict(
                build_features(saju), from_year=args.from_year,
                years=args.years, only=args.only,
            )
        else:
            payload = as_dict(analyze(saju))
        payload["_계산정보"] = {"절기계산백엔드": BACKEND}
        json.dump(payload, sys.stdout, ensure_ascii=False, indent=2)
        sys.stdout.write("\n")
        return 0

    if args.life or args.sections or args.pair:
        other = None
        if args.pair:
            other = build_features(_parse_pair(args.pair))
        print(life_report(
            build_features(saju), year=args.year,
            sections=args.sections, other=other,
        ))
        if not (args.full or args.only):
            return 0
        print()

    if full:
        print(full_report(
            build_features(saju), from_year=args.from_year,
            years=args.years, only=args.only,
        ))
    else:
        print(text_report(analyze(saju), top_careers=args.careers))

    if BACKEND == "builtin":
        print(
            "\n[참고] 절기 시각을 내장 급수로 계산했습니다(오차 평균 약 5분). "
            "`pip install ephem` 을 설치하면 1초 이내로 정확해집니다."
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
