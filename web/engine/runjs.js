const fs = require("fs");
globalThis.T = JSON.parse(fs.readFileSync(__dirname + "/tables.json", "utf8"));
const src = fs.readFileSync(__dirname + "/engine.js", "utf8");
(0, eval)(src + "\n;globalThis.__api = { fullReading, buildSaju, buildFeatures, determineYongsin, readGeomancy, luckPeriods, annualPeriods, eventTiming, pyround };");
const API = globalThis.__api;
// 파이썬 str() 흉내 — 비교용 표기를 맞추기 위한 것이지 엔진의 일부가 아니다.
const pf = (x) => (x === null ? "None" : (Number.isInteger(x) ? x + ".0" : String(x)));
const pb = (x) => (x === null ? "None" : (x ? "True" : "False"));

function dump(c) {
  const r = API.fullReading({
    year: c.y, month: c.mo, day: c.d, hour: c.h, minute: c.mi,
    isMale: c.male, place: c.place, basis: c.basis, hourKnown: c.hourKnown,
    fromYear: c.fromYear, years: 20,
  });
  const f = r.features, s = r.saju;
  const out = {
    pillars: s.pillars.map((p) => p.label + ":" + p.ganzhi),
    luck: { forward: s.luckForward, startAge: s.luckStartAge,
            list: s.luckPillars.map((l) => pf(l.startAge) + "/" + l.pillar.ganzhi) },
    elements: { percent: f.elements.percent, label: f.elements.strengthLabel,
                ratio: f.elements.strengthRatio, missing: f.elements.missing,
                dominant: f.elements.dominant },
    gods: { scores: f.gods.scores, groupPercent: f.gods.groupPercent,
            placements: f.gods.placements },
    axes: f.axes,
    yinyang: { yang: f.yinyang.yang, pct: f.yinyang.yangPercent, label: f.yinyang.label },
    palaces: Object.keys(f.palaces).map((k) => {
      const p = f.palaces[k];
      return k + "|" + (p.stemGod === null ? "None" : p.stemGod) + "|" + p.branchGod + "|" + p.stage + "|" + pb(p.isVoid);
    }),
    shinsal: f.shinsal.map((h) => h.name + "@" + h.positions.join(",") + (h.isProminent ? "*" : "")),
    relations: f.relations.items.map((x) =>
      [x.kind, x.detail, x.members.join(""), x.positions.join(","), String(x.becomes === null ? "None" : x.becomes), pb(x.transformed), x.note].join("|")),
    void: f.void,
    spouse: [f.spouse.primary, f.spouse.secondary, f.spouse.score, f.spouse.palace, f.spouse.positions.join(",")],
    child: [f.child.primary, f.child.secondary, f.child.score, f.child.palace, f.child.positions.join(",")],
    yongsin: { p: r.yongsin.primary, s: r.yongsin.secondary, avoid: r.yongsin.avoid,
               method: r.yongsin.method, reasons: r.yongsin.reasons },
    geomancy: r.geomancy.headline,
    domains: {}, timing: {},
    warnings: s.warnings,
  };
  for (const k of Object.keys(r.domains)) {
    const d = r.domains[k];
    out.domains[k] = { score: d.score, grade: d.grade, headline: d.headline,
      findings: d.findings.map((x) => x.mark + x.strength + " " + x.label + " :: " + x.text),
      advice: d.advice };
  }
  for (const k of Object.keys(r.timing)) {
    out.timing[k] = r.timing[k].map((h) => h.year + "/" + pf(h.score) + "/" + h.grade + "/" + h.reasons.join(" + "));
  }
  return out;
}

const cases = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const res = cases.map(dump);
fs.writeFileSync(process.argv[3], JSON.stringify(res, null, 1));
console.log("js dumped", res.length);
