const fs = require("fs");
global.T = JSON.parse(fs.readFileSync(__dirname + "/tables.json", "utf8"));
const src = ["1","2","3","4","5","6","7","8","9"]
  .map((n) => fs.readFileSync(`${__dirname}/engine-${n}.js`, "utf8")).join("\n");
eval(src + `
global.API = { buildSaju, buildFeatures, readEras, overall, newYear, affinities,
               tojeong, countryFits, pairCompat, toLunar, dayOfYmd, dayIso, DOMAIN_ORDER };`);

const pf = (x) => (typeof x === "number" && !Number.isInteger(x) ? Math.round(x * 1e10) / 1e10 : x);
const fb = (x) => (x === undefined ? null : x);

// 파이썬 TimeBasis 의 값(한글)을 엔진이 쓰는 이름으로.
const BASIS = { "표준시": "standard", "지방평균태양시": "local", "진태양시": "true" };

function featuresOf(c) {
  return API.buildFeatures(API.buildSaju({
    year: c.t[0], month: c.t[1], day: c.t[2], hour: c.t[3] || 0, minute: c.t[4] || 0,
    isMale: c.m, place: c.p || "서울", basis: BASIS[c.b] || "local",
    hourKnown: c.hk === undefined ? true : c.hk,
  }));
}

function one(c, partner) {
  const f = featuresOf(c);
  const year = c.y || 2027;
  const ty = c.ty || 2026;
  const eras = API.readEras(f, null, ty);
  const v = API.overall(f, null, null, ty);
  const yr = API.newYear(f, year);
  const af = API.affinities(f);
  const birthDay = API.dayOfYmd(c.t[0], c.t[1], c.t[2]);
  const hx = API.tojeong(birthDay, year);
  const cf = API.countryFits(f);
  const lun = API.toLunar(birthDay);

  const out = {
    eras: eras.map((e) => ({ when: e.when, startAge: pf(e.startAge), from: e.fromYear,
      to: e.toYear, tag: e.tag, score: pf(e.score), grade: e.grade, text: e.text,
      marks: e.marks, hits: e.hits })),
    verdict: { headline: v.headline, summary: v.summary, nature: v.nature,
      arc: v.arc, closing: v.closing,
      strengths: v.strengths.map((x) => [x.label, x.text, x.strength, fb(x.favourable)]),
      cautions: v.cautions.map((x) => [x.label, x.text, x.strength, fb(x.favourable)]) },
    year: { year: yr.year, ganzhi: yr.ganzhi, zodiac: yr.zodiac,
      stemGod: yr.stemGod, branchGod: yr.branchGod, score: pf(yr.score), grade: yr.grade,
      annualScore: pf(yr.annualScore), luckScore: pf(yr.luckScore), luckGanzhi: yr.luckGanzhi,
      headline: yr.headline, body: yr.body,
      months: yr.months.map((m) => [m.order, m.branch, m.ganzhi, m.label, pf(m.score),
        m.grade, m.note, API.dayIso(m.start), API.dayIso(m.end)]),
      events: yr.events, do: yr.do, dont: yr.dont,
      best: yr.bestMonths.map((m) => m.label), hard: yr.hardMonths.map((m) => m.label) },
    affinity: { near: af.near.map((x) => [x.kind, x.item, x.why]),
      far: af.far.map((x) => [x.kind, x.item, x.why]), note: af.note },
    tojeong: { number: hx.number, upper: hx.upper, middle: hx.middle, lower: hx.lower,
      trigram: hx.trigram, age: hx.koreanAge, verse: hx.verse, workings: hx.workings,
      note: hx.note,
      lunar: [hx.lunar.year, hx.lunar.month, hx.lunar.day, hx.lunar.isLeap],
      birthLunar: [hx.birthLunar.year, hx.birthLunar.month, hx.birthLunar.day, hx.birthLunar.isLeap],
      taese: hx.taese, wolgeon: hx.wolgeon, iljin: hx.iljin, monthDays: hx.monthDays },
    countries: cf.map((x) => [x.country.name, pf(x.score), x.grade, x.reasons]),
    lunar: [lun.year, lun.month, lun.day, lun.isLeap, lun.isLongMonth],
  };
  if (partner) {
    const g = featuresOf(partner);
    const pc = API.pairCompat(f, g);
    out.pair = { score: pf(pc.score), grade: pc.grade, headline: pc.headline,
      advice: pc.advice,
      findings: pc.findings.map((x) => [x.label, x.text, x.strength, fb(x.favourable)]) };
  }
  return out;
}

const cases = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const res = cases.map((c, i) => one(c, cases[(i + 1) % cases.length]));
fs.writeFileSync(process.argv[3], JSON.stringify(res));
console.log("js dumped", res.length);
