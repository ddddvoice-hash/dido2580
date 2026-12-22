"""사주 엔진의 정적 표를 JSON 으로 덤프한다. JS 포트가 같은 데이터를 쓰게 하려는 것."""
import os
import json, sys, datetime as dt
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))

from zoneinfo import ZoneInfo
from saju import constants as K
from saju import solar_terms as S
from saju import shinsal as SH
from saju import relations as R
from saju import features as F
from saju import yongsin as Y
from saju import fortune as FO
from saju.timeutil import PLACES
from saju.domains.career import CAREERS
from saju.domains.base import STORAGE_BRANCH

out = {}
out["backend"] = S.BACKEND

# --- constants -------------------------------------------------------
out["STEMS"] = K.STEMS
out["STEMS_HANJA"] = K.STEMS_HANJA
out["BRANCHES"] = K.BRANCHES
out["BRANCHES_HANJA"] = K.BRANCHES_HANJA
out["ZODIAC"] = K.ZODIAC
out["ELEMENTS"] = K.ELEMENTS
out["ELEMENTS_HANJA"] = K.ELEMENTS_HANJA
out["STEM_ELEMENT"] = K.STEM_ELEMENT
out["STEM_YANG"] = K.STEM_YANG
out["BRANCH_ELEMENT"] = K.BRANCH_ELEMENT
out["BRANCH_YANG"] = K.BRANCH_YANG
out["SHENG"] = K.SHENG
out["KE"] = K.KE
out["HIDDEN_STEMS"] = {k: [list(x) for x in v] for k, v in K.HIDDEN_STEMS.items()}
out["TEN_GODS"] = K.TEN_GODS
out["TEN_GOD_GROUP"] = K.TEN_GOD_GROUP
out["GROUPS"] = K.GROUPS
out["TEN_GOD_MEANING"] = K.TEN_GOD_MEANING
out["TWELVE_STAGES"] = K.TWELVE_STAGES
out["CHANGSAENG_BRANCH"] = K.CHANGSAENG_BRANCH
out["STAGE_STRENGTH"] = K.STAGE_STRENGTH
out["MONTH_BRANCH_SEASON"] = K.MONTH_BRANCH_SEASON
out["WANGSANG"] = K.WANGSANG

# --- shinsal ---------------------------------------------------------
out["CATEGORIES"] = SH.CATEGORIES
out["MUNCHANG"] = SH.MUNCHANG
out["HAKDANG"] = SH.HAKDANG
out["MUNGOK"] = SH.MUNGOK
out["CHEONEUL"] = {k: list(v) for k, v in SH.CHEONEUL.items()}
out["GEUMYEO"] = SH.GEUMYEO
out["HONGYEOM"] = SH.HONGYEOM
out["GOSIN"] = SH.GOSIN
out["GWASUK"] = SH.GWASUK
out["GWIMUN"] = [sorted(p) for p in SH.GWIMUN]
out["YANGIN"] = SH.YANGIN
out["GWAEGANG"] = sorted(SH.GWAEGANG)
out["BAEKHO"] = sorted(SH.BAEKHO)
out["CHEONMUN"] = sorted(SH.CHEONMUN)
out["CHEONRA"] = sorted(SH.CHEONRA)
out["JIMANG"] = sorted(SH.JIMANG)
out["TRIAD_MARKS"] = [
    {"triad": sorted(t), "marks": m} for t, m in SH._TRIAD_MARKS.items()
]
out["SHINSAL"] = {
    n: {"name": s.name, "categories": list(s.categories), "meaning": s.meaning}
    for n, s in SH.SHINSAL.items()
}

# --- relations -------------------------------------------------------
def fsmap(d):
    return [{"pair": sorted(k), "to": v} for k, v in d.items()]
def fslist(l):
    return [sorted(p) for p in l]

out["STEM_COMBO"] = fsmap(R.STEM_COMBO)
out["STEM_CLASH"] = fslist(R.STEM_CLASH)
out["BRANCH_SIX_COMBO"] = fsmap(R.BRANCH_SIX_COMBO)
out["BRANCH_TRIAD"] = fsmap(R.BRANCH_TRIAD)
out["TRIAD_CARDINAL"] = fsmap(R.TRIAD_CARDINAL)
out["BRANCH_DIRECTIONAL"] = fsmap(R.BRANCH_DIRECTIONAL)
out["BRANCH_CLASH"] = fslist(R.BRANCH_CLASH)
out["BRANCH_HARM"] = fslist(R.BRANCH_HARM)
out["BRANCH_BREAK"] = fslist(R.BRANCH_BREAK)
out["BRANCH_RESENT"] = fslist(R.BRANCH_RESENT)
out["THREE_PUNISH"] = fsmap(R.THREE_PUNISH)
out["MUTUAL_PUNISH"] = fsmap(R.MUTUAL_PUNISH)
out["SELF_PUNISH"] = sorted(R.SELF_PUNISH)

# --- features --------------------------------------------------------
out["AXES"] = F.AXES
out["AXIS_OFFSET"] = F.AXIS_OFFSET
out["ELEMENT_BASELINE"] = F.ELEMENT_BASELINE
out["GROUP_BASELINE"] = F.GROUP_BASELINE
out["GOD_BASELINE"] = F.GOD_BASELINE
out["MAX_SHINSAL_BONUS"] = F.MAX_SHINSAL_BONUS
out["SHINSAL_AXIS_BONUS"] = {k: [list(x) for x in v] for k, v in F._SHINSAL_AXIS_BONUS.items()}
out["PALACE_MEANING"] = {k: list(v) for k, v in F._PALACE_MEANING.items()}

# --- yongsin / geomancy ----------------------------------------------
out["DIRECTION"] = Y.DIRECTION
out["COLOR"] = Y.COLOR
out["NUMBERS"] = {k: list(v) for k, v in Y.NUMBERS.items()}
out["TERRAIN"] = Y.TERRAIN
out["SEASON_NEED"] = Y.SEASON_NEED

# --- fortune ----------------------------------------------------------
out["RELATION_HANJA"] = FO.RELATION_HANJA
out["SIGNALS"] = {
    k: {"name": s.name, "god_weights": s.god_weights, "clash_day": s.clash_day,
        "combine_day": s.combine_day, "punish_day": s.punish_day,
        "harm_day": s.harm_day, "clash_month": s.clash_month,
        "dohwa": s.dohwa, "yeokma": s.yeokma, "description": s.description}
    for k, s in FO.SIGNALS.items()
}

# --- careers ----------------------------------------------------------
out["CAREERS"] = [
    {"name": c.name, "field": c.field, "weights": c.weights,
     "blurb": c.blurb, "advice": c.advice}
    for c in CAREERS
]
out["STORAGE_BRANCH"] = STORAGE_BRANCH

# --- 납음오행 (만세력 표기용) ----------------------------------------
from saju.almanac import nayin as _nayin
out["NAYIN"] = {}
for _i in range(60):
    _g = K.STEMS[_i % 10] + K.BRANCHES[_i % 12]
    out["NAYIN"][_g] = _nayin(_g)

# --- places -----------------------------------------------------------
out["PLACES"] = {k: {"name": p.name, "longitude": p.longitude, "tz": p.tz}
                 for k, p in PLACES.items()}

# --- solar terms: 12 절 per year --------------------------------------
Y0, Y1 = 1899, 2102  # 음력은 앞뒤 세차를 보므로 절기표를 한 해씩 더 넓게 뜬다
terms = {}
for yr in range(Y0, Y1):
    row = []
    for i in range(12):
        t = S.solar_term_at(yr, i)
        m = t.moment_utc
        # UTC 밀리초 단위 정수 (1900-01-01T00:00Z 기준)
        base = dt.datetime(1900, 1, 1, tzinfo=dt.timezone.utc)
        row.append(int(round((m - base).total_seconds() * 1000)))
    terms[yr] = row
out["JIE_YEAR0"] = Y0
out["JIE_NAMES"] = [j[0] for j in S.MONTH_JIE]
out["JIE_BRANCH"] = [j[2] for j in S.MONTH_JIE]
out["JIE"] = [terms[y] for y in range(Y0, Y1)]

# 중기도 만세력용으로
jung = {}
for yr in range(Y0, Y1):
    row = []
    for i in range(12):
        t = S.jung_at(yr, i)
        base = dt.datetime(1900, 1, 1, tzinfo=dt.timezone.utc)
        row.append(int(round((t.moment_utc - base).total_seconds() * 1000)))
    jung[yr] = row
out["JUNG_NAMES"] = [j[0] for j in S.MONTH_JUNG]
out["JUNG"] = [jung[y] for y in range(Y0, Y1)]

# --- timezone transitions --------------------------------------------
def transitions(tzname, y0=1900, y1=2101):
    """표준시 전이표 — [기준점부터의 밀리초, 오프셋초, DST초], UTC 오름차순.

    전이 시각은 **정수 초까지 정확히** 찍어야 한다. tzdata 의 전이는 정수 초인데,
    여기서 1초라도 늦게 적으면 JS 쪽이 그 틈을 '건너뛴 시각'으로 오해한다.
    실제로 그랬다 — 1912-01-01 00:30(한국)은 +8:30에서 +9로 옮긴 직후의 첫
    시각인데, 전이를 14초 늦게 적는 바람에 JS 가 그 시각을 공백으로 보고
    +8:30 을 골라 대운수가 2.01 대신 2.00 으로 나왔다.
    """
    tz = ZoneInfo(tzname)
    base = dt.datetime(1900, 1, 1, tzinfo=dt.timezone.utc)

    def key_at(seconds: int):
        loc = (base + dt.timedelta(seconds=seconds)).astimezone(tz)
        return (int(round(loc.utcoffset().total_seconds())),
                int(round((loc.dst() or dt.timedelta(0)).total_seconds())))

    res = []
    prev = None
    step = 86400
    cur = int((dt.datetime(y0, 1, 1, tzinfo=dt.timezone.utc) - base).total_seconds())
    end_s = int((dt.datetime(y1, 1, 1, tzinfo=dt.timezone.utc) - base).total_seconds())
    while cur < end_s:
        k = key_at(cur)
        if k != prev:
            if prev is None:
                at = cur
            else:
                lo, hi = cur - step, cur          # lo 는 prev, hi 는 k
                while hi - lo > 1:                # 정수 초로 좁힌다
                    mid = (lo + hi) // 2
                    if key_at(mid) == prev:
                        lo = mid
                    else:
                        hi = mid
                at = hi                           # 새 오프셋이 쓰이는 첫 초
            res.append([at * 1000, k[0], k[1]])
            prev = k
        cur += step
    return res


out["TZ"] = {name: transitions(name) for name in
             sorted({p.tz for p in PLACES.values()})}

# --- 해석층(narrative) · 토정비결 · 궁합 표 ----------------------------------
# `saju/__init__` 가 같은 이름의 함수를 내보내므로 모듈은 importlib 로 집는다.
from importlib import import_module

CP = import_module("saju.compat")
NR = import_module("saju.narrative")
TJ = import_module("saju.tojeong")
LN = import_module("saju.lunar")

out["GROUP_MEANING"] = K.GROUP_MEANING
out["TEN_GOD_LIFE"] = K.TEN_GOD_LIFE
out["SEASON_TIME"] = NR._SEASON_TIME
out["FOOD"] = NR._FOOD
out["WORK"] = NR._WORK
out["PEOPLE"] = NR._PEOPLE
out["EVENT_FROM_AGE"] = NR.EVENT_FROM_AGE
out["DAY_REL_NOTE"] = NR._DAY_REL_NOTE
out["MONTH_REL_NOTE"] = NR._MONTH_REL_NOTE
out["STRENGTH_NOTE"] = NR._STRENGTH_NOTE
out["YEAR_GOD_DO"] = NR._YEAR_GOD_DO
out["YEAR_GOD_DONT"] = NR._YEAR_GOD_DONT
out["TOJEONG"] = {
    "stem": TJ.STEM_NUMBER, "branch": TJ.BRANCH_NUMBER,
    "trigrams": TJ.TRIGRAMS, "upper": TJ._UPPER_LINE,
    "upperAdvice": TJ._UPPER_ADVICE, "middle": TJ._MIDDLE_LINE,
    "lower": TJ._LOWER_LINE,
}
out["COUNTRIES"] = [
    {"name": c.name, "direction": c.direction, "elements": list(c.elements),
     "why": c.why, "split": c.split}
    for c in CP.COUNTRIES
]
out["LUNAR"] = {
    "synodic": LN._SYNODIC,
    "terms": [list(t) for t in LN._NEW_MOON_TERMS],
    "planetary": [list(t) for t in LN._PLANETARY],
}

path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), "tables.json")
with open(path, "w", encoding="utf-8") as fh:
    json.dump(out, fh, ensure_ascii=False, separators=(",", ":"))
print("backend:", out["backend"])
print("wrote", path)
print("size:", os.path.getsize(path), "bytes")
print("tz zones:", {k: len(v) for k, v in out["TZ"].items()})
