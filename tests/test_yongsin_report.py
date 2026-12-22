"""용신 판단과 전체 리포트·CLI 검증."""

from __future__ import annotations

import json
import random
from datetime import datetime, timedelta

import pytest

from saju import constants as K
from saju.cli import main
from saju.domains import all_domains
from saju.features import build_features
from saju.fortune import SIGNALS
from saju.pillars import build_saju
from saju.report import full_dict, full_report
from saju.yongsin import SEASON_NEED, determine_yongsin


def _charts(n: int, seed: int = 17):
    rng = random.Random(seed)
    base = datetime(1940, 1, 1)
    for _ in range(n):
        birth = base + timedelta(
            days=rng.randrange(0, 365 * 90), minutes=rng.randrange(0, 1440)
        )
        yield build_features(build_saju(birth, rng.random() < 0.5))


# --------------------------------------------------------------------------
# 용신
# --------------------------------------------------------------------------

def test_yongsin_is_always_decided_with_a_reason():
    for f in _charts(150):
        y = determine_yongsin(f)
        assert y.primary in K.ELEMENTS
        assert y.secondary is None or y.secondary in K.ELEMENTS
        assert y.method in ("억부", "조후", "억부+조후")
        assert y.reasons, "용신을 정했는데 근거가 없다"
        # 용신이 기신에 들어 있으면 자기모순이다
        assert y.primary not in y.avoid
        if y.secondary:
            assert y.secondary not in y.avoid


def test_yongsin_for_a_weak_day_master_supports_it():
    """신약하면 일간을 생조하는 오행(인성·비겁)이 용신이어야 한다."""
    checked = 0
    for f in _charts(120, seed=120):
        y = determine_yongsin(f)
        if f.elements.strength_ratio >= 0.35 or y.method != "억부":
            continue
        checked += 1
        dm = f.elements.day_master_element
        supporting = {dm, K.sheng_from(dm)}     # 자신 + 나를 생하는 것
        assert y.primary in supporting, (
            f"신약({f.elements.strength_ratio:.2f})인데 용신이 {y.primary}"
        )
    assert checked >= 5, f"검사할 표본이 {checked}개뿐"


def test_season_need_table_covers_all_month_branches():
    assert set(SEASON_NEED) == set(K.BRANCHES)
    for branch, need in SEASON_NEED.items():
        assert need is None or need in K.ELEMENTS


# --------------------------------------------------------------------------
# 전체 리포트
# --------------------------------------------------------------------------

def test_full_report_contains_every_section():
    f = build_features(build_saju(datetime(1988, 11, 3, 4, 20), False))
    text = full_report(f, from_year=2026, years=20)
    for section in (
        "사주 원국", "음양오행", "합충형해파", "신살 (영역별)",
        "공부운", "진학운", "직업운·관운", "재물운",
        "애정운", "결혼운", "자식운", "두뇌 직업 적합도",
        "운세 — 대운의 흐름", "운세 — 사건별 시기",
        "지리 · 방위", "풍수를 보려면",
    ):
        assert section in text, f"'{section}' 절이 빠졌다"
    # 풍수를 사주로 본다고 오독되지 않도록 경고가 반드시 들어간다.
    # 줄을 접는 폭에 따라 문구가 두 줄로 갈릴 수 있으니 공백을 걷고 본다.
    flat = " ".join(text.split())
    assert "사주만으로는 특정 집·땅" in flat


def test_full_report_with_only_skips_timing_and_direction():
    f = build_features(build_saju(datetime(1988, 11, 3, 4, 20), False))
    text = full_report(f, only=["결혼"])
    assert "결혼운" in text
    assert "자식운" not in text
    assert "사건별 시기" not in text
    assert "지리 · 방위" not in text


def test_full_report_survives_a_missing_hour():
    """시주를 모르는 사주도 끝까지 렌더링돼야 한다."""
    chart = build_saju(datetime(2001, 2, 3), True, hour_known=False)
    text = full_report(build_features(chart), from_year=2026, years=10)
    assert "자식운" in text
    assert chart.warnings


def test_full_dict_is_json_serialisable_and_complete():
    f = build_features(build_saju(datetime(1986, 6, 20, 14, 0), True))
    payload = full_dict(f, from_year=2026, years=10)
    text = json.dumps(payload, ensure_ascii=False)
    assert text
    assert set(payload["영역"]) == {d.name for d in all_domains()}
    assert set(payload["시기"]) == set(SIGNALS)
    assert payload["방위"]["용신"] in K.ELEMENTS
    assert "풍수" in payload["방위"]["주의"]
    for name in ("연주", "월주", "일주", "시주"):
        assert name in payload["궁위"]

    narrow = full_dict(f, only=["재물"])
    assert set(narrow["영역"]) == {"재물운"}
    assert "시기" not in narrow and "방위" not in narrow


# --------------------------------------------------------------------------
# CLI
# --------------------------------------------------------------------------

def test_cli_full_report(capsys):
    assert main(["1988-11-03", "04:20", "--female", "--full"]) == 0
    out = capsys.readouterr().out
    assert "결혼운" in out and "운세" in out


def test_cli_only_implies_full(capsys):
    assert main(["1988-11-03", "04:20", "--female", "--only", "결혼", "자식"]) == 0
    out = capsys.readouterr().out
    assert "결혼운" in out and "자식운" in out
    assert "재물운" not in out


def test_cli_rejects_unknown_domain():
    with pytest.raises(SystemExit, match="모르는 영역"):
        main(["1988-11-03", "04:20", "--female", "--only", "로또"])


def test_cli_almanac_needs_no_birth_data(capsys):
    assert main(["--almanac", "2026-02"]) == 0
    out = capsys.readouterr().out
    assert "입춘" in out and "갑자" in out
    with pytest.raises(SystemExit, match="만세력 형식"):
        main(["--almanac", "2026"])


def test_cli_requires_birth_date_without_almanac():
    with pytest.raises(SystemExit, match="생년월일"):
        main(["--male"])
    with pytest.raises(SystemExit, match="--male 또는 --female"):
        main(["1990-05-15", "10:30"])


def test_cli_full_json(capsys):
    assert main(["1990-05-15", "10:30", "--male", "--full", "--json"]) == 0
    payload = json.loads(capsys.readouterr().out)
    assert "영역" in payload and "시기" in payload
    assert payload["_계산정보"]["절기계산백엔드"] in ("ephem", "builtin")
