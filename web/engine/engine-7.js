
// ===========================================================================
//  애정운
// ===========================================================================

const DAY_BRANCH_GOD = {
  "비견": "대등하게 겨루며 함께 가는 관계를 편하게 느낍니다. 친구 같은 연인이 맞습니다.",
  "겁재": "끌리는 힘이 셉니다. 다만 주도권을 두고 부딪치기 쉬우니 경계를 정해 두는 편이 낫습니다.",
  "식신": "편안하고 따뜻한 관계를 좋아합니다. 함께 먹고 쉬는 시간이 애정의 중심이 됩니다.",
  "상관": "재미있고 자극이 있는 상대에게 끌립니다. 다만 말이 앞서 상처를 주기 쉽습니다.",
  "편재": "넓게 만나고 분위기로 끌립니다. 한 사람에게 정착하기까지 시간이 걸립니다.",
  "정재": "성실하고 현실적인 관계를 택합니다. 조건과 계획을 함께 보는 편입니다.",
  "편관": "강하게 끌리고 깊이 빠집니다. 긴장감이 있는 관계를 사랑으로 느끼기 쉽습니다.",
  "정관": "반듯하고 책임 있는 관계를 원합니다. 결혼을 전제로 만나는 쪽이 편합니다.",
  "편인": "정신적으로 통하는 상대를 찾습니다. 혼자만의 영역을 지켜 주는 사람이어야 합니다.",
  "정인": "품어 주고 돌봐 주는 관계를 편하게 느낍니다. 기대는 쪽이든 받아 주는 쪽이든 그렇습니다.",
};

function readLove(f) {
  const findings = [], advice = [];
  const dohwa = f.hasShinsal("도화"), hongyeom = f.hasShinsal("홍염");
  const gosin = f.hasShinsal("고신"), gwasuk = f.hasShinsal("과숙");
  const gwimun = f.hasShinsal("귀문관살"), hwagae = f.shinsalProminent("화개");

  let attract = 50.0;
  if (dohwa) {
    const prom = f.shinsalProminent("도화");
    attract += prom ? 18 : 10;
    findings.push(Finding("도화", "인기와 매력이 또렷합니다. 이성 인연이 비교적 일찍, 자주 옵니다.", prom ? "강" : "중", true));
  }
  if (hongyeom) {
    attract += 10;
    findings.push(Finding("홍염", "겉모습보다 분위기로 끄는 힘이 있습니다. 은근한 끌림이 오래 갑니다.", "중", true));
  }
  if (!dohwa && !hongyeom)
    findings.push(Finding("도화·홍염 없음",
      "먼저 눈에 띄어 끌어당기는 유형은 아닙니다. 오래 알고 지내다 마음이 열리는 쪽에 가깝습니다.", "중", null));

  const express = f.axes["표현력"];
  if (express <= 35) {
    findings.push(Finding("표현력 부족",
      "마음이 있어도 전달이 늦습니다. 상대가 먼저 다가오기를 기다리다 인연을 놓치기 쉽습니다.", "강", false));
    advice.push("마음을 말로 옮기는 연습이 가장 효율이 높습니다. 감정을 설명하려 들기보다 사실 하나만 전하면 충분합니다.");
  }

  let solitude = 0.0;
  for (const [name, hit] of [["고신", gosin], ["과숙", gwasuk]]) {
    if (hit) {
      solitude += 12;
      findings.push(Finding(name,
        "인연이 늦거나 떨어져 지내는 시기가 있기 쉽습니다. 혼자 있는 시간을 편하게 느끼는 성향과 겹칩니다.", "중", false));
    }
  }
  if (hwagae) {
    solitude += 10;
    findings.push(Finding("화개",
      "정신적인 충족을 관계보다 앞에 두는 성향이 있습니다. 연애가 늦어도 결핍으로 느끼지 않는 편입니다.", "중", null));
  }
  if (gwimun) {
    findings.push(Finding("귀문관살",
      "상대의 기분을 지나치게 읽어 냅니다. 직관이 날카로운 대신 확인하고 또 확인하는 쪽으로 흐르기 쉽습니다.", "중", false));
    advice.push("관계가 불안할 때 상대를 관찰해 답을 찾으려 하면 더 멀어집니다. 직접 물어 확인하는 편이 빠릅니다.");
  }

  const dayGod = f.palaces["일주"].branchGod;
  findings.push(Finding(`배우자궁 ${dayGod}`, DAY_BRANCH_GOD[dayGod], "강", null));

  if (f.dayBranchCombined)
    findings.push(Finding("배우자궁 합",
      "인연이 잘 맺히는 구조입니다. 한번 맺으면 오래 가는 편이나, 묶여서 끊지 못하는 쪽으로도 작용합니다.", "강", true));
  if (f.dayBranchClashed)
    findings.push(Finding("배우자궁 충",
      "관계에 변동이 잦습니다. 만나고 헤어짐이 분명한 편이고, 거리를 두었다 다시 가까워지기를 반복하기 쉽습니다.", "강", false));

  const star = f.spouse;
  if (star.isAbsent) {
    findings.push(Finding(`${star.primary} 부족`,
      "이성에 대한 상이 뚜렷하지 않습니다. 끌리는 유형이 그때그때 달라지거나, 관계 자체에 관심이 늦게 붙는 편입니다.", "강", false));
    advice.push("인연을 기다리기보다 사람이 모이는 자리에 꾸준히 나가는 쪽이 실제로 효과가 큽니다. 원국에 드러나지 않은 것은 환경으로 채웁니다.");
  } else if (star.isExcessive) {
    findings.push(Finding(`${star.primary}·${star.secondary} 과다`,
      "이성 인연이 여럿 겹칩니다. 선택지가 많은 만큼 관계가 복잡해지기 쉽고, 한 사람에게 정착하는 데 시간이 걸립니다.", "강", false));
  }

  const score = blend([
    [attract, 2.0], [express, 1.5],
    [scale(100 - solitude * 2, 0, 100), 1.0],
    [50 + (f.dayBranchCombined ? 18 : 0) - (f.dayBranchClashed ? 14 : 0), 1.5],
    [star.isAbsent ? scale(star.score, 5, 30) : 60.0, 1.0],
  ]);
  if (!advice.length) advice.push("관계에서 특별히 발목을 잡는 구조는 보이지 않습니다. 만나는 빈도를 늘리는 것이 가장 단순하고 확실한 방법입니다.");

  return reading("애정운",
    `배우자궁 ${dayGod} · ` + (attract >= 62 ? "끌림이 또렷한 편" : "천천히 스며드는 편"),
    score, findings, advice, ["연애"]);
}

// ===========================================================================
//  결혼운
// ===========================================================================

const MOVING = ["인", "신", "사", "해"];
const STORAGE_B = ["진", "술", "축", "미"];
const CARDINAL_B = ["자", "오", "묘", "유"];
const DAY_BRANCH_TYPE = {};
for (const b of MOVING) DAY_BRANCH_TYPE[b] = ["움직이는 자리",
  "배우자와의 인연이 이동·변화와 함께 옵니다. 이사, 이직, 유학, 출장길에서 만나는 경우가 많습니다."];
for (const b of STORAGE_B) DAY_BRANCH_TYPE[b] = ["지키는 자리",
  "한번 맺으면 지키려는 힘이 강합니다. 대신 쌓아 두고 말하지 않는 쪽으로 흐르기 쉽습니다."];
for (const b of CARDINAL_B) DAY_BRANCH_TYPE[b] = ["버티는 자리",
  "관계에서 자기 자리를 분명히 합니다. 서로 물러서지 않으면 정면으로 부딪칩니다."];

const MARRIAGE_STAGE = {
  "장생": ["배우자 자리가 살아 있습니다. 상대의 도움을 실제로 받는 구조입니다.", true],
  "목욕": ["배우자 자리에 기복이 있습니다. 감정의 진폭이 관계를 흔들기 쉽습니다.", false],
  "관대": ["자기 주장이 또렷합니다. 관계 초반에 주도권 다툼이 있기 쉽습니다.", null],
  "건록": ["배우자 자리가 든든합니다. 서로 독립적이면서 오래 가는 구조입니다.", true],
  "제왕": ["둘 다 세게 섭니다. 눌러서 되는 상대가 아니니 역할을 나누는 편이 낫습니다.", null],
  "쇠": ["배우자 자리가 한풀 꺾여 있습니다. 조용하고 담백한 관계가 맞습니다.", null],
  "병": ["배우자의 건강이나 기운을 챙겨야 하는 구조입니다.", false],
  "사": ["배우자 자리가 비어 있는 편입니다. 정서적 거리감이 생기기 쉽습니다.", false],
  "묘": ["배우자 자리가 묻혀 있습니다. 관계가 안으로만 향하기 쉽습니다.", false],
  "절": ["끊어졌다 이어지는 자리입니다. 인연의 단절과 재회가 반복되기 쉽습니다.", false],
  "태": ["새로 맺히는 자리입니다. 늦게 시작해도 잘 자리잡는 편입니다.", true],
  "양": ["품어 주는 자리입니다. 서로 돌보는 관계가 됩니다.", true],
};

function readMarriage(f) {
  const findings = [], advice = [];
  const dayBranch = f.saju.day.branch;
  const star = f.spouse;
  const palace = f.palaces["일주"];

  let starScore = 50.0;
  if (star.isAbsent) {
    starScore -= 18;
    findings.push(Finding(`${star.primary} 무력`,
      `배우자성(${star.primary}·${star.secondary})이 원국에 거의 드러나지 않습니다. 인연이 늦게 오거나, 결혼이라는 틀 자체를 늦게 받아들이는 편입니다. 없는 것이 나쁜 것은 아니고, 스스로 찾아 나서야 하는 구조입니다.`, "강", false));
    advice.push("원국에 드러나지 않은 인연은 대운·세운이 끌어옵니다. 아래 시기 항목을 참고해 그 구간에 사람을 만나는 자리를 늘리십시오.");
  } else if (star.isExcessive) {
    starScore -= 10;
    findings.push(Finding(`${star.primary} 과다`,
      "배우자성이 지나치게 많습니다. 인연이 여럿 겹쳐 선택이 어렵고, 결혼 후에도 관계가 단순해지지 않기 쉽습니다.", "강", false));
  } else {
    starScore += 12;
    findings.push(Finding(`${star.primary} 적정`,
      `배우자성이 ${star.palace || "원국"}에 적절히 자리잡았습니다. 배우자상이 뚜렷하고 관계를 끌고 갈 힘이 있습니다.`, "강", true));
  }

  const a = f.god(star.primary), b = f.god(star.secondary);
  const mixed = a >= 8.0 && b >= 8.0;
  if (mixed) {
    starScore -= 12;
    findings.push(Finding(star.primary === "정관" ? "관살혼잡" : "재성혼잡",
      "정(正)과 편(偏)이 모두 강합니다. 성향이 다른 인연이 번갈아 들어와 마음이 한 곳에 머물지 못하기 쉽습니다. 전통적으로 재혼 구조의 대표 신호로 보는 항목입니다.", "강", false));
    advice.push("혼잡은 '정리'로 푼다고 봅니다. 동시에 여러 관계를 열어 두는 쪽이 가장 불리하니, 한 번에 하나만 두는 원칙을 세우는 편이 낫습니다.");
  }

  let palaceScore = 50.0;
  const [kind, text] = DAY_BRANCH_TYPE[dayBranch];
  findings.push(Finding(`배우자궁 ${dayBranch} — ${kind}`, text, "중", null));

  if (MARRIAGE_STAGE[palace.stage]) {
    const [note, fav] = MARRIAGE_STAGE[palace.stage];
    palaceScore += fav === true ? 10 : (fav === false ? -10 : 0);
    findings.push(Finding(`배우자궁 십이운성 ${palace.stage}`, note, "중", fav));
  }
  if (f.dayBranchCombined) {
    palaceScore += 14;
    findings.push(Finding("배우자궁 합",
      "배우자 자리가 다른 자리와 합을 이룹니다. 인연이 잘 맺히고 오래 가는 구조입니다. 다만 묶여서 끊지 못하는 쪽으로도 작용합니다.", "강", true));
  }
  if (f.dayBranchClashed) {
    palaceScore -= 16;
    findings.push(Finding("배우자궁 충",
      "배우자 자리가 충을 맞습니다. 관계에 변동이 잦고, 떨어져 지내거나 크게 부딪친 뒤 정리되는 일이 생기기 쉽습니다.", "강", false));
    advice.push("충은 '거리'로 완화된다고 봅니다. 주말부부, 각자의 작업 공간처럼 물리적 거리를 구조적으로 확보하면 오히려 안정되는 유형입니다.");
  }
  if (f.dayBranchPunished) {
    palaceScore -= 10;
    findings.push(Finding("배우자궁 형",
      "배우자 자리에 형(刑)이 듭니다. 서로 간섭하고 따지는 쪽으로 관계가 소모되기 쉽습니다.", "중", false));
  }
  if (f.hasShinsal("배우자궁 공망")) {
    palaceScore -= 14;
    findings.push(Finding("배우자궁 공망",
      "배우자 자리가 비어 있습니다. 함께 있어도 채워지지 않는 느낌이 들거나, 결혼 시기가 늦춰지기 쉽습니다.", "강", false));
    advice.push("공망은 '늦게 채우면 된다'고 봅니다. 서두른 결혼이 가장 불리하니 충분히 겪어 보고 정하는 쪽이 낫습니다.");
  }
  for (const [name, good] of [["금여", true], ["천을귀인", true], ["고신", false], ["과숙", false]]) {
    if (!f.hasShinsal(name)) continue;
    palaceScore += good ? 8 : -8;
    if (name === "금여")
      findings.push(Finding("금여", "배우자 덕이 있는 구조로 봅니다. 결혼 후 생활이 안정되는 쪽입니다.", "중", true));
    else if (name === "천을귀인")
      findings.push(Finding("천을귀인", "어려울 때 도와주는 사람이 붙습니다. 중매·소개로 좋은 인연이 오기 쉽습니다.", "중", true));
    else
      findings.push(Finding(name, "인연이 늦거나 떨어져 지내는 구조가 함께 있습니다.", "중", false));
  }

  let blockScore = 50.0;
  if (f.saju.isMale) {
    const rival = f.group("비겁");
    if (rival >= 35 && star.score <= 20) {
      blockScore -= 20;
      findings.push(Finding("비겁 과다·재성 약",
        "경쟁자는 많고 내 몫은 적은 구조입니다. 인연을 두고 겨루는 일이 생기거나, 관계에 쓸 시간과 돈이 다른 데로 새기 쉽습니다.", "강", false));
      advice.push("이 구조는 '내 것을 분명히 하기'로 풉니다. 관계에 쓰는 시간과 비용을 따로 떼어 두십시오.");
    }
  } else {
    const hurt = f.group("식상");
    if (hurt >= 35 && star.score <= 25) {
      blockScore -= 20;
      findings.push(Finding("식상 과다·관성 약",
        "표현하고 나서는 힘이 배우자성을 누릅니다. 전통적으로 '상관견관'이라 하여 배우자를 답답해하기 쉬운 구조로 봅니다.", "강", false));
      advice.push("말이 관계를 깎는 구조라 봅니다. 지적이 떠오를 때 하루만 미뤄 보는 것이 이 유형에는 가장 효과가 큽니다.");
    }
  }
  if (f.hasShinsal("백호대살")) {
    blockScore -= 8;
    findings.push(Finding("백호대살",
      "배우자나 가족의 건강·사고에 신경이 쓰이는 구조입니다. 불길함이 아니라 '챙겨야 할 자리가 있다'는 표시로 읽습니다.", "중", false));
  }

  let foreign = 0; const foreignReasons = [];
  if (MOVING.includes(dayBranch)) { foreign += 2; foreignReasons.push(`배우자궁이 ${dayBranch} — 사생지(움직이는 자리)`); }
  if (f.hasShinsal("역마")) { foreign += f.shinsalProminent("역마") ? 2 : 1; foreignReasons.push("역마살"); }
  if (star.primary.startsWith("편") || f.god(star.secondary) > f.god(star.primary)) {
    foreign += 1; foreignReasons.push(`배우자성이 편(${star.secondary}) 쪽으로 기움`);
  }
  if (star.palace && star.palace !== "일지" && star.palace !== "일간") {
    foreign += 1; foreignReasons.push(`배우자성의 중심이 ${star.palace} — 일주에서 떨어짐`);
  }
  if (f.dayBranchClashed && MOVING.includes(dayBranch)) {
    foreign += 1; foreignReasons.push("역마축이 충을 맞아 움직임이 커짐");
  }
  if (foreign >= 4)
    findings.push(Finding("원방 인연 (외국인·원거리 결혼)",
      "외국인이나 멀리 떨어진 지역의 사람과 맺어질 소지가 뚜렷합니다. 근거: " + foreignReasons.join(", ")
      + ". 유학, 해외 근무, 이주처럼 생활권이 바뀌는 길에서 인연이 오기 쉽습니다.", "강", null));
  else if (foreign >= 2)
    findings.push(Finding("원방 인연 가능성",
      "외국인·원거리 인연의 소지가 일부 있습니다. 근거: " + foreignReasons.join(", ") + ".", "중", null));
  else
    findings.push(Finding("원방 인연 약함",
      "생활권 안에서 인연이 맺어지는 쪽에 가깝습니다. 외국인과의 결혼을 가로막는다는 뜻이 아니라, 원국이 그쪽으로 끌지는 않는다는 뜻입니다.", "약", null));

  let remarry = 0; const remarryReasons = [];
  if (f.dayBranchClashed) { remarry += 2; remarryReasons.push("배우자궁 충"); }
  if (f.dayBranchPunished) { remarry += 1; remarryReasons.push("배우자궁 형"); }
  if (f.hasShinsal("배우자궁 공망")) { remarry += 2; remarryReasons.push("배우자궁 공망"); }
  if (mixed) { remarry += 2; remarryReasons.push(star.primary === "정관" ? "관살혼잡" : "재성혼잡"); }
  if (star.isExcessive) { remarry += 1; remarryReasons.push("배우자성 과다"); }
  if (["절", "사", "묘"].includes(palace.stage)) { remarry += 1; remarryReasons.push(`배우자궁 ${palace.stage}`); }

  if (remarry >= 4) {
    findings.push(Finding("재혼 구조 뚜렷",
      "한 번으로 끝나지 않는 구조가 여러 겹 있습니다. 근거: " + remarryReasons.join(", ")
      + ". 다만 이것은 '반드시 그렇게 된다'가 아니라 '그런 압력이 있다'는 뜻입니다. 같은 구조를 가진 사람이 한 번의 결혼을 지켜 내는 경우도 흔합니다.", "강", null));
    advice.push("재혼 구조는 결혼을 늦추고 길게 겪어 보는 것으로 상당 부분 상쇄된다고 봅니다. 아래 시기 항목에서 결혼 신호가 강한 해를 고르되, 그 전에 충분히 함께 지내 보십시오.");
  } else if (remarry >= 2) {
    findings.push(Finding("재혼 소지 일부",
      "관계가 한 번 크게 정리될 소지가 있습니다. 근거: " + remarryReasons.join(", ") + ".", "중", null));
  }

  const score = blend([[starScore, 2.0], [palaceScore, 2.0], [blockScore, 1.5],
    [scale(100 - remarry * 12, 0, 100), 1.0]]);
  if (!advice.length) advice.push("결혼을 가로막는 구조는 두드러지지 않습니다. 시기 항목에서 신호가 강한 해를 참고하십시오.");

  const bits = [`배우자성 ${star.primary}`, `배우자궁 ${dayBranch}`];
  if (foreign >= 4) bits.push("원방 인연");
  if (remarry >= 4) bits.push("재혼 구조");

  return reading("결혼운", bits.join(" · "), score, findings, advice,
    ["결혼", "이혼", "재혼"], { foreignScore: foreign, remarryScore: remarry, mixedStar: mixed });
}

// ===========================================================================
//  자식운
// ===========================================================================

const CHILD_STAGE = {
  "장생": ["자식 자리가 살아 있습니다. 자식 덕을 보고 말년이 밝은 구조입니다.", true],
  "목욕": ["자식과의 관계에 기복이 있습니다. 감정으로 부딪치기 쉽습니다.", false],
  "관대": ["자식이 일찍 제 주장을 세웁니다. 간섭하면 멀어지는 유형입니다.", null],
  "건록": ["자식이 제 앞가림을 하는 구조입니다. 말년이 든든합니다.", true],
  "제왕": ["자식의 기세가 셉니다. 부모가 눌러서 되지 않습니다.", null],
  "쇠": ["자식 자리가 한풀 꺾여 있습니다. 기대보다 돌보는 쪽이 됩니다.", null],
  "병": ["자식의 건강이나 진로에 손이 많이 가는 구조입니다.", false],
  "사": ["자식 자리가 비어 있는 편입니다. 정서적 거리가 생기기 쉽습니다.", false],
  "묘": ["자식 자리가 묻혀 있습니다. 늦자식이거나 멀리 두고 지내기 쉽습니다.", false],
  "절": ["끊어졌다 이어지는 자리입니다. 왕래가 뜸해졌다 다시 가까워지기 쉽습니다.", false],
  "태": ["새로 맺히는 자리입니다. 늦게 본 자식과 더 깊이 통하는 편입니다.", true],
  "양": ["기르고 품는 자리입니다. 끝까지 돌보는 쪽이 됩니다.", true],
};
const CHILD_STAR_NOTE = {
  "식신": "자식을 넉넉하게 품고 기릅니다. 먹이고 돌보는 일에서 보람을 느낍니다.",
  "상관": "자식에게 많이 쏟고 많이 기대합니다. 재능을 끌어내는 데는 강하나 요구가 앞서기 쉽습니다.",
  "정관": "자식을 반듯하게 세우려 합니다. 규칙과 도리를 먼저 가르치는 쪽입니다.",
  "편관": "자식에게 엄하고 강하게 대합니다. 든든한 울타리가 되지만 숨 쉴 틈을 함께 주어야 합니다.",
};

function readChildren(f) {
  const findings = [], advice = [];
  const star = f.child;
  const palace = f.palaces["시주"] || null;

  let starScore = 50.0;
  const note = CHILD_STAR_NOTE[star.primary];
  if (note) findings.push(Finding(`자식성 ${star.primary}`, note, "강", null));

  if (star.isAbsent) {
    starScore -= 16;
    findings.push(Finding(`${star.primary} 무력`,
      `자식성(${star.primary}·${star.secondary})이 원국에 거의 드러나지 않습니다. 자식과의 인연이 늦게 오거나, 자식보다 다른 일에 마음이 먼저 가는 시기가 깁니다.`, "강", false));
    advice.push("자식성이 약한 사주는 '늦게, 하나에 깊게'가 맞습니다. 서두르는 쪽이 오히려 불리합니다.");
  } else if (star.isExcessive) {
    starScore -= 8;
    findings.push(Finding(`${star.primary} 과다`,
      "자식 자리에 기운이 지나칩니다. 자식에게 쏟는 에너지가 너무 커서 내 몫이 비는 쪽으로 흐르기 쉽습니다.", "중", false));
    advice.push("자식에게 쏟는 몫과 내 몫을 처음부터 나눠 두십시오. 이 구조는 다 주고 허전해지는 쪽으로 가기 쉽습니다.");
  } else {
    starScore += 12;
    findings.push(Finding(`${star.primary} 적정`,
      "자식 자리의 기운이 적절합니다. 자식과 거리를 잘 잡는 편입니다.", "강", true));
  }

  let blockScore = 50.0;
  if (!f.saju.isMale) {
    const seal = f.group("인성"), output = f.group("식상");
    if (seal >= 30 && output <= 15) {
      blockScore -= 22;
      findings.push(Finding("도식 (효신탈식)",
        "인성이 식상을 누르는 구조입니다. 전통적으로 자식 자리가 막히는 대표 형태로 보며, 실제로는 '내가 낳아 기르는 것'(자식·작품·사업)이 생각 단계에서 멈추기 쉬운 성향으로 나타납니다.", "강", false));
      advice.push("도식은 '내보내기'로 풉니다. 생각을 더 쌓지 말고 작게라도 밖으로 내는 습관이 이 구조에는 가장 직접적인 해법입니다.");
    }
  } else {
    const output = f.group("식상");
    if (output >= 32 && star.score <= 20) {
      blockScore -= 20;
      findings.push(Finding("상관견관",
        "식상이 관성을 칩니다. 자식 자리가 흔들리거나, 자식과 권위를 두고 부딪치기 쉬운 구조입니다.", "강", false));
      advice.push("자식에게 지시로 접근하면 가장 크게 부딪치는 유형입니다. 설명하고 선택하게 하는 쪽이 훨씬 잘 통합니다.");
    }
  }

  let palaceScore = 50.0;
  if (palace === null) {
    findings.push(Finding("자식궁 없음",
      "출생 시각을 모르면 시주가 서지 않습니다. 시주가 곧 자식궁이므로 자식 자리에 대한 해석은 여기서 할 수 없습니다. 아래 점수는 자식성(십성)만으로 낸 것이라 참고치로만 보십시오.", "강", null));
    advice.push("출생 시각을 확인할 수 있다면 이 영역이 가장 크게 달라집니다. 자식운은 네 기둥 중 시주에 거의 전부가 걸려 있습니다.");
  } else if (CHILD_STAGE[palace.stage]) {
    const [text, fav] = CHILD_STAGE[palace.stage];
    palaceScore += fav === true ? 10 : (fav === false ? -10 : 0);
    findings.push(Finding(`자식궁 십이운성 ${palace.stage}`, text, "중", fav));
  }

  if (palace !== null && f.hasShinsal("자식궁 공망")) {
    palaceScore -= 14;
    findings.push(Finding("자식궁 공망",
      "자식 자리가 비어 있습니다. 자식과 떨어져 지내거나, 자식에게 기대기보다 스스로 말년을 꾸리는 쪽이 됩니다.", "강", false));
    advice.push("공망은 '내가 채운다'로 봅니다. 말년의 일과 관계를 자식과 별개로 미리 만들어 두는 것이 이 구조의 핵심 대비입니다.");
  }
  if (f.hasShinsal("백호대살")) {
    palaceScore -= 8;
    findings.push(Finding("백호대살",
      "자식이나 가족의 건강에 신경이 쓰이는 구조입니다. 정기 검진처럼 미리 챙기는 쪽으로 풉니다.", "중", false));
  }
  if (palace !== null && f.relations.ofKind("충").some((r) => r.positions.includes("시지"))) {
    palaceScore -= 10;
    findings.push(Finding("자식궁 충",
      "자식 자리가 충을 맞습니다. 자식의 진로나 거주가 자주 바뀌거나, 말년에 자리를 옮기는 일이 생기기 쉽습니다.", "중", false));
  }
  if (palace !== null && (star.palace === "시지" || star.palace === "시간") && !star.isAbsent) {
    palaceScore += 12;
    findings.push(Finding("자식성이 자식궁에 자리함",
      "자식성이 시주에 앉았습니다. 자식 자리가 제 모양을 갖춘 구조로, 자식과의 관계가 인생 후반의 중심이 되기 쉽습니다.", "강", true));
  }

  const score = blend([[starScore, 2.0], [blockScore, 1.5], [palaceScore, 2.0],
    [scale(f.axes["지구력"], 20, 80), 0.5]]);
  if (!advice.length) advice.push("자식 자리를 막는 구조는 두드러지지 않습니다. 아래 시기 항목에서 자식 신호가 강한 구간을 참고하십시오.");

  const palaceLabel = (palace === null || !f.saju.hasHour)
    ? "시주 미상 (해석 제한)" : (palace.stage || f.saju.hour.branch);
  return reading("자식운", `자식성 ${star.primary} · 자식궁 ${palaceLabel}`,
    score, findings, advice, ["자식"]);
}

// ===========================================================================
//  전체 조립
// ===========================================================================

const DOMAIN_ORDER = [
  // 파이썬 all_domains() 가 order 로 정렬해 내놓는 차례 그대로. 총평은 이 차례로
  // 훑으므로 배열 순서 자체가 결과에 들어간다.
  ["공부", readStudy, 10], ["두뇌직업", readCareer, 11], ["진학", readAdmission, 12],
  ["직업", readOccupation, 20], ["재물", readWealth, 21],
  ["애정", readLove, 40], ["결혼", readMarriage, 41], ["자식", readChildren, 42],
];

function fullReading(opts) {
  const saju = buildSaju(opts);
  const f = buildFeatures(saju);
  const domains = {};
  for (const [key, fn] of DOMAIN_ORDER) domains[key] = fn(f);
  const yongsin = determineYongsin(f);
  const geomancy = readGeomancy(f);

  const fromYear = opts.fromYear || new Date().getFullYear();
  const years = opts.years || 30;
  const timing = {};
  for (const ev of Object.keys(T.SIGNALS))
    timing[ev] = eventTiming(f, ev, fromYear, fromYear + years - 1);

  return { saju, features: f, domains, yongsin, geomancy, timing,
           luck: luckPeriods(f), annual: annualPeriods(f, fromYear, years) };
}
