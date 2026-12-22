"""새 층(해석·음력·토정비결·궁합)을 파이썬에서 뽑아 JSON 으로 쓴다."""
import json
import sys
from datetime import date, datetime
from importlib import import_module

from saju.features import build_features
from saju.pillars import build_saju
from saju.timeutil import TimeBasis

NR = import_module("saju.narrative")
TJ = import_module("saju.tojeong")
CP = import_module("saju.compat")
LN = import_module("saju.lunar")


def pf(x):
    """float 을 JS 와 같은 표기로."""
    if isinstance(x, float):
        return round(x, 10)
    return x


def one(case, partner=None):
    birth = datetime(*case["t"])
    saju = build_saju(birth, is_male=case["m"], place=case.get("p", "서울"),
                      basis=TimeBasis(case.get("b", "local_mean")),
                      hour_known=case.get("hk", True))
    f = build_features(saju)
    year = case.get("y", 2027)

    eras = NR.read_eras(f, today_year=case.get("ty", 2026))
    v = NR.overall(f, today_year=case.get("ty", 2026))
    yr = NR.new_year(f, year)
    af = NR.affinities(f)
    hx = TJ.tojeong(birth.date(), year)
    cf = CP.country_fits(f)
    lun = LN.to_lunar(birth.date())

    out = {
        "eras": [{"when": e.when, "startAge": pf(e.start_age), "from": e.from_year,
                  "to": e.to_year, "tag": e.tag, "score": pf(e.score),
                  "grade": e.grade, "text": e.text, "marks": e.marks,
                  "hits": [[a, b, c] for a, b, c in e.hits]} for e in eras],
        "verdict": {"headline": v.headline, "summary": v.summary, "nature": v.nature,
                    "arc": v.arc, "closing": v.closing,
                    "strengths": [[x.label, x.text, x.strength, x.favourable] for x in v.strengths],
                    "cautions": [[x.label, x.text, x.strength, x.favourable] for x in v.cautions]},
        "year": {"year": yr.year, "ganzhi": yr.ganzhi, "zodiac": yr.zodiac,
                 "stemGod": yr.stem_god, "branchGod": yr.branch_god,
                 "score": pf(yr.score), "grade": yr.grade,
                 "annualScore": pf(yr.annual_score), "luckScore": pf(yr.luck_score),
                 "luckGanzhi": yr.luck_ganzhi,
                 "headline": yr.headline, "body": yr.body,
                 "months": [[m.order, m.branch, m.ganzhi, m.label, pf(m.score),
                             m.grade, m.note, m.start.isoformat(), m.end.isoformat()]
                            for m in yr.months],
                 "events": [[a, b, c, list(d)] for a, b, c, d in yr.events],
                 "do": yr.do, "dont": yr.dont,
                 "best": [m.label for m in yr.best_months],
                 "hard": [m.label for m in yr.hard_months]},
        "affinity": {"near": [[x.kind, x.item, x.why] for x in af.near],
                     "far": [[x.kind, x.item, x.why] for x in af.far],
                     "note": af.note},
        "tojeong": {"number": hx.number, "upper": hx.upper, "middle": hx.middle,
                    "lower": hx.lower, "trigram": hx.trigram, "age": hx.korean_age,
                    "verse": hx.verse, "workings": hx.workings, "note": hx.note,
                    "lunar": [hx.lunar.year, hx.lunar.month, hx.lunar.day, hx.lunar.is_leap],
                    "birthLunar": [hx.birth_lunar.year, hx.birth_lunar.month,
                                   hx.birth_lunar.day, hx.birth_lunar.is_leap],
                    "taese": [hx.taese[0], hx.taese[1]],
                    "wolgeon": [hx.wolgeon[0], hx.wolgeon[1]],
                    "iljin": [hx.iljin[0], hx.iljin[1]], "monthDays": hx.month_days},
        "countries": [[c.country.name, pf(c.score), c.grade, c.reasons] for c in cf],
        "lunar": [lun.year, lun.month, lun.day, lun.is_leap, lun.is_long_month],
    }
    if partner is not None:
        # 상대도 같은 방식으로 세워야 한다. 기본값으로 세우면 JS 쪽과 다른
        # 사람을 비교하게 된다 — 실제로 그래서 궁합이 어긋났다.
        pb = datetime(*partner["t"])
        g = build_features(build_saju(
            pb, is_male=partner["m"], place=partner.get("p", "서울"),
            basis=TimeBasis(partner.get("b", "지방평균태양시")),
            hour_known=partner.get("hk", True)))
        pc = CP.pair(f, g)
        out["pair"] = {"score": pf(pc.score), "grade": pc.grade, "headline": pc.headline,
                       "advice": pc.advice,
                       "findings": [[x.label, x.text, x.strength, x.favourable]
                                    for x in pc.findings]}
    return out


cases = json.load(open(sys.argv[1], encoding="utf-8"))
res = []
for i, c in enumerate(cases):
    res.append(one(c, cases[(i + 1) % len(cases)]))
json.dump(res, open(sys.argv[2], "w", encoding="utf-8"), ensure_ascii=False)
print("py dumped", len(res))
