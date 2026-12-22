import os
import json, sys, datetime as dt
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from saju import build_saju, build_features, determine_yongsin, read_geomancy
from saju import event_timing, SIGNALS
from saju.fortune import luck_periods, annual_periods
from saju.domains import read_all
from saju.timeutil import TimeBasis

BASIS = {"standard": TimeBasis.STANDARD, "local": TimeBasis.LOCAL_MEAN, "true": TimeBasis.TRUE_SOLAR}
KEYS = ["공부", "직업", "재물", "두뇌직업", "애정", "결혼", "자식", "진학"]

def dump(c):
    birth = dt.datetime(c["y"], c["mo"], c["d"], c["h"], c["mi"])
    s = build_saju(birth, is_male=c["male"], place=c["place"],
                   basis=BASIS[c["basis"]], hour_known=c["hourKnown"])
    f = build_features(s)
    out = {}
    out["pillars"] = [p.label + ":" + p.ganzhi for p in s.pillars]
    out["luck"] = {"forward": s.luck_forward, "startAge": s.luck_start_age,
                   "list": [f"{l.start_age}/{l.pillar.ganzhi}" for l in s.luck_pillars]}
    ep = f.elements
    out["elements"] = {"percent": ep.percent, "label": ep.strength_label,
                       "ratio": ep.strength_ratio, "missing": ep.missing,
                       "dominant": ep.dominant}
    out["gods"] = {"scores": f.gods.scores, "groupPercent": f.gods.group_percent,
                   "placements": f.gods.placements}
    out["axes"] = dict(f.axes.scores)
    out["yinyang"] = {"yang": f.yinyang.yang, "pct": f.yinyang.yang_percent,
                      "label": f.yinyang.label}
    out["palaces"] = [f"{k}|{p.stem_god}|{p.branch_god}|{p.stage}|{p.is_void}"
                      for k, p in f.palaces.items()]
    out["shinsal"] = [h.name + "@" + ",".join(h.positions) + ("*" if h.is_prominent else "")
                      for h in f.shinsal]
    out["relations"] = ["|".join([r.kind, r.detail, "".join(r.members),
                                  ",".join(r.positions), str(r.becomes),
                                  str(r.transformed), r.note]) for r in f.relations]
    out["void"] = list(f.void)
    out["spouse"] = [f.spouse.primary, f.spouse.secondary, f.spouse.score,
                     f.spouse.palace, ",".join(f.spouse.positions)]
    out["child"] = [f.child.primary, f.child.secondary, f.child.score,
                    f.child.palace, ",".join(f.child.positions)]
    y = determine_yongsin(f)
    out["yongsin"] = {"p": y.primary, "s": y.secondary, "avoid": y.avoid,
                      "method": y.method, "reasons": y.reasons}
    out["geomancy"] = read_geomancy(f).headline
    out["domains"] = {}
    for k in KEYS:
        d = read_all(f, only=[k])[0]
        out["domains"][k] = {
            "score": d.score, "grade": d.grade, "headline": d.headline,
            "findings": [x.mark + x.strength + " " + x.label + " :: " + x.text
                         for x in d.findings],
            "advice": list(d.advice)}
    out["timing"] = {}
    for ev in SIGNALS:
        hits = event_timing(f, ev, c["fromYear"], c["fromYear"] + 19)
        out["timing"][ev] = [f"{h.year}/{h.score}/{h.grade}/" + " + ".join(h.reasons)
                             for h in hits]
    out["warnings"] = list(s.warnings)
    return out

cases = json.load(open(sys.argv[1], encoding="utf-8"))
res = [dump(c) for c in cases]
json.dump(res, open(sys.argv[2], "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("py dumped", len(res))
