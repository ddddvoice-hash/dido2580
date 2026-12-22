// 모듈 최상위의 const 가 eval 안의 function 선언과 부딪치므로 API. 로만 쓴다.
const fs = require("fs");
global.T = JSON.parse(fs.readFileSync(__dirname + "/tables.json", "utf8"));
const src = ["1", "8"].map((n) => fs.readFileSync(`${__dirname}/engine-${n}.js`, "utf8")).join("\n");
eval(src + "\nglobal.API = { toLunar, fromLunar, lunarMonths, nthNewMoon, dayOfYmd, dayIso, ymdOfDay };");

const seollal = { 2000: "2000-02-05", 2010: "2010-02-14", 2020: "2020-01-25", 2021: "2021-02-12",
  2022: "2022-02-01", 2023: "2023-01-22", 2024: "2024-02-10", 2025: "2025-01-29",
  2026: "2026-02-17", 2027: "2027-02-07" };
let bad = 0;
for (const [y, want] of Object.entries(seollal)) {
  const got = API.dayIso(API.fromLunar(+y, 1, 1, false));
  if (got !== want) { console.log("설날 어긋남", y, got, want); bad++; }
}
const leaps = { 2014: 9, 2017: 5, 2020: 4, 2023: 2, 2025: 6, 2028: 5, 2031: 3 };
for (const [y, want] of Object.entries(leaps)) {
  const ms = API.lunarMonths(+y).filter((m) => m.isLeap);
  if (ms.length !== 1 || ms[0].month !== want) { console.log("윤달 어긋남", y, ms.map((m) => m.month), want); bad++; }
}
for (const y of [2015, 2016, 2018, 2019, 2021, 2022, 2024, 2026, 2027])
  if (API.lunarMonths(y).some((m) => m.isLeap)) { console.log("없어야 할 윤달", y); bad++; }
for (let day = API.dayOfYmd(1900, 3, 1); day < API.dayOfYmd(2100, 1, 1); day += 37 * 86400000) {
  const l = API.toLunar(day);
  if (API.fromLunar(l.year, l.month, l.day, l.isLeap) !== day) { console.log("왕복 어긋남", API.dayIso(day)); bad++; }
}
console.log(bad === 0 ? "JS 음력: 설날·윤달·왕복 모두 통과" : `불일치 ${bad}건`);
