
// ===========================================================================
//  진학운
// ===========================================================================

const ADMISSION_STARS = [
  ["문창귀인", "글과 시험의 별입니다. 필기·논술형에서 실제로 유리하게 작용합니다."],
  ["학당귀인", "배움의 자리에 앉는 별입니다. 학교·연구기관과 인연이 깊습니다."],
  ["문곡귀인", "문장과 학술의 별입니다. 쓰면서 정리하는 공부가 특히 잘 맞습니다."],
  ["천을귀인", "어려울 때 도와주는 별입니다. 결정적 순간에 사람의 도움을 받습니다."],
];

function readAdmission(f) {
  const findings = [], advice = [];
  const seal = f.group("인성"), officer = f.group("관성"), wealth = f.group("재성");

  const sealScore = scale(seal, 5, 40);
  if (seal >= 32) {
    findings.push(Finding("인성 두터움",
      "받아들이고 쌓는 힘이 강합니다. 장기 수험에 필요한 기본 체력이 갖춰져 있습니다. 다만 자료만 모으다 시험장에 가는 쪽으로도 흐르기 쉽습니다.", "강", true));
    advice.push("입력을 줄이고 문제 풀이 비중을 올리십시오. 이 구조는 '덜 읽고 더 푸는' 쪽으로 바꿀 때 점수가 오릅니다.");
  } else if (seal <= 12) {
    findings.push(Finding("인성 부족",
      "쌓아 두는 힘이 약합니다. 읽은 것이 오래 남지 않아 같은 범위를 여러 번 돌려야 합니다.", "강", false));
    advice.push("회독 수를 늘리는 쪽이 이 구조에는 맞습니다. 한 번 깊이보다 여러 번 얕게가 효율이 높습니다.");
  }

  let officerScore = scale(officer, 5, 35);
  if (officer <= 10) {
    officerScore -= 10;
    findings.push(Finding("관성 부족",
      "밖에서 걸어 주는 규율이 약합니다. 스스로 세운 계획이 무너지기 쉬워 독학으로 긴 시험을 끌고 가기가 가장 어려운 유형입니다.", "강", false));
    advice.push("강제력이 있는 장치를 먼저 붙이십시오. 스터디, 학원 일정, 모의고사 예약처럼 어기면 손해가 나는 구조가 필요합니다.");
  } else if (officer >= 30) {
    findings.push(Finding("관성 강함",
      "제도와 규칙 안에서 움직이는 힘이 강합니다. 정해진 커리큘럼과 시험 일정이 오히려 편한 유형입니다.", "강", true));
  }

  let flowScore = 50.0;
  if (seal >= 20 && officer >= 20) {
    flowScore += 22;
    findings.push(Finding("관인상생",
      "관성이 인성을 살리는 흐름입니다. 전통적으로 시험·자격·학위처럼 제도가 인정하는 관문을 통과하는 데 가장 좋은 구조로 봅니다.", "강", true));
  } else if (wealth >= 28 && seal <= 15) {
    flowScore -= 22;
    findings.push(Finding("재극인",
      "재성이 인성을 깹니다. 현실의 관심사(돈, 사람, 일)가 공부를 밀어내기 쉬운 구조입니다. 머리가 나쁜 것이 아니라 공부가 뒤로 밀리는 것이라는 점이 중요합니다.", "강", false));
    advice.push("학습 시간을 먼저 떼어 놓고 나머지 일정을 그 뒤에 배치하십시오. 순서를 바꾸는 것만으로 이 구조의 손해가 크게 줄어듭니다.");
  }

  let starScore = 50.0;
  for (const [name, text] of ADMISSION_STARS) {
    if (f.hasShinsal(name)) {
      const prom = f.shinsalProminent(name);
      starScore += prom ? 10 : 6;
      findings.push(Finding(name, text, prom ? "강" : "중", true));
    }
  }
  if (f.hasShinsal("역마") && f.shinsalProminent("역마"))
    findings.push(Finding("역마 뚜렷",
      "자리를 옮겨 배우는 구조입니다. 유학, 타지 진학, 편입처럼 환경을 바꾸는 선택이 이 사주에는 손해가 아니라 이득으로 작용합니다.", "강", true));
  if (f.hasShinsal("화개") && f.shinsalProminent("화개"))
    findings.push(Finding("화개 뚜렷",
      "홀로 깊이 파는 힘이 강합니다. 경쟁형 입시보다 연구·전형·논문처럼 혼자 쌓은 것을 평가받는 길이 더 맞습니다.", "강", null));

  const score = blend([[sealScore, 2.0], [officerScore, 1.5], [flowScore, 2.0],
    [starScore, 1.5], [f.axes["지구력"], 1.5], [f.axes["흡수력"], 1.0]]);
  if (!advice.length) advice.push("진학을 가로막는 구조는 두드러지지 않습니다. 아래 시기 항목에서 진학 신호가 강한 해를 참고하십시오.");

  return reading("진학운",
    `인성 ${fmt(seal, 0)}% · 관성 ${fmt(officer, 0)}%` + ((seal >= 20 && officer >= 20) ? " · 관인상생" : ""),
    score, findings, advice, ["진학"]);
}

// ===========================================================================
//  직업운·관운
// ===========================================================================

const OFFICER_STYLE = {
  "정관": ["정도(正道)형", "규칙과 절차를 지켜 올라가는 쪽입니다. 공조직, 대기업, 전문 자격처럼 제도가 보장하는 자리에서 힘을 받습니다."],
  "편관": ["돌파형", "압력이 큰 자리에서 오히려 실력을 냅니다. 위기 관리, 집행, 경쟁이 거친 현장에서 두각을 냅니다. 대신 늘 긴장 위에 서 있게 됩니다."],
};

function readOccupation(f) {
  const findings = [], advice = [];
  const officer = f.group("관성"), seal = f.group("인성"),
        output = f.group("식상"), wealth = f.group("재성");
  const jeonggwan = f.god("정관"), pyeongwan = f.god("편관"),
        siksin = f.god("식신"), sanggwan = f.god("상관");
  const strong = f.elements.isStrong;

  const lead = jeonggwan >= pyeongwan ? "정관" : "편관";
  if (officer >= 8) {
    const [label, text] = OFFICER_STYLE[lead];
    findings.push(Finding(`관성 중심 ${lead} — ${label}`, text, "강", null));
  }

  let capacity = 50.0;
  if (officer >= 30 && !strong) {
    capacity -= 24;
    findings.push(Finding("관살 과다·신약",
      "감당할 수 있는 것보다 많은 압력이 걸립니다. 책임이 늘수록 소모되는 구조라, 직급보다 역할의 폭을 좁히는 쪽이 오래 갑니다.", "강", false));
    advice.push("승진 자체보다 '맡는 범위를 좁히는 승진'을 고르십시오. 이 구조는 권한이 넓어질 때 가장 빨리 소진됩니다.");
  } else if (officer >= 22 && strong) {
    capacity += 24;
    findings.push(Finding("신왕관왕",
      "나도 강하고 관성도 두텁습니다. 큰 조직의 큰 자리를 감당할 수 있는 구조로, 관운에서 가장 좋은 형태로 봅니다.", "강", true));
  } else if (officer <= 8) {
    capacity -= 12;
    findings.push(Finding("관성 부족",
      "조직이 걸어 주는 자리와 규율이 약합니다. 승진 사다리를 타고 올라가는 방식보다 내 실력이 직접 값이 되는 길(전문직, 기술, 자기 사업)이 맞습니다.", "강", false));
    advice.push("조직 안의 직급을 목표로 두면 보람이 잘 안 생기는 구조입니다. 자격·기술·작품처럼 내 이름으로 남는 것을 축으로 삼으십시오.");
  }

  let flow = 50.0;
  if (officer >= 18 && seal >= 18) {
    flow += 24;
    findings.push(Finding(lead === "편관" ? "살인상생" : "관인상생",
      lead === "편관"
        ? "편관의 험한 기운이 인성을 거쳐 순화됩니다. 거친 자리를 겪고 나서 자리를 얻는 구조입니다."
        : "관성이 인성을 거쳐 나에게 옵니다. 제도권에서 순리대로 올라가는 관운의 정도입니다.",
      "강", true));
    advice.push("자격·학위·공인된 경력이 이 구조에서는 실제로 가장 크게 작용합니다. 실무 경험만으로는 통로가 열리지 않습니다.");
  }
  if (wealth >= 20 && officer >= 18) {
    flow += 12;
    findings.push(Finding("재생관",
      "재물이 관성을 살립니다. 성과와 실적이 곧 자리로 이어지는 구조로, 숫자로 증명되는 분야에서 특히 빠르게 올라갑니다.", "중", true));
  }

  let friction = 50.0;
  if (sanggwan >= 12 && jeonggwan >= 10) {
    friction -= 24;
    findings.push(Finding("상관견관",
      "상관이 정관을 칩니다. 조직의 규율과 윗사람의 방식에 납득이 안 되면 그냥 넘기지 못하는 구조입니다. 실력이 있어도 마찰로 손해를 보기 쉬운, 관운에서 가장 어려운 형태로 봅니다.", "강", false));
    advice.push("옳은 말을 하는 것이 손해가 되는 구조입니다. 지적을 문서로 남기고 자리에서는 삼키는 쪽이, 이 사주에서는 실제로 가장 이득이 큽니다.");
    advice.push("규율이 느슨하고 결과로 평가하는 조직을 고르십시오. 위계가 센 곳에 갈수록 같은 실력으로 더 적게 인정받습니다.");
  }
  if (siksin >= 12 && pyeongwan >= 12) {
    friction += 20;
    findings.push(Finding("식신제살",
      "식신이 편관을 눌러 다스립니다. 압력을 실력으로 제어하는 구조로, 전문직·기술직·현장 지휘에서 강합니다.", "강", true));
  }
  if (f.hasShinsal("양인") && pyeongwan >= 10) {
    friction += 10;
    findings.push(Finding("양인 + 편관",
      "칼과 권위가 함께 섭니다. 전통적으로 무관(武官)의 구조로 보며, 군·경·법·의료·감사처럼 집행하고 자르는 일에서 힘을 받습니다.", "강", true));
  }
  if (f.hasShinsal("괴강"))
    findings.push(Finding("괴강",
      "극단으로 가는 별입니다. 크게 서거나 크게 꺾이는 쪽이라, 평범한 자리에서는 오히려 답답함을 느낍니다.", "중", null));
  if (f.hasShinsal("천라지망")) {
    friction -= 8;
    findings.push(Finding("천라지망",
      "그물에 걸리는 구조입니다. 송사·징계·규제처럼 제도에 묶이는 일이 생기기 쉬우니, 절차를 남기는 습관이 이 사주에는 보험이 됩니다.", "중", false));
  }
  if (f.hasShinsal("역마") && officer >= 15)
    findings.push(Finding("역마 + 관성",
      "자리를 옮기며 올라가는 구조입니다. 전근, 해외 발령, 이직이 손해가 아니라 승진의 계기가 되기 쉽습니다.", "중", true));

  const score = blend([[capacity, 2.5], [flow, 2.0], [friction, 2.0],
    [scale(officer, 5, 35), 1.0], [f.axes["실행력"], 1.0], [f.axes["경쟁력"], 0.5]]);
  if (!advice.length) advice.push("조직에서 크게 막히는 구조는 두드러지지 않습니다. 아래 시기 항목에서 출세 신호가 강한 해를 참고하십시오.");

  const bits = [`관성 ${fmt(officer, 0)}%`];
  if (officer >= 8) bits.push(OFFICER_STYLE[lead][0]);
  if (sanggwan >= 12 && jeonggwan >= 10) bits.push("상관견관");
  else if (officer >= 18 && seal >= 18) bits.push(lead === "편관" ? "살인상생" : "관인상생");

  return reading("직업운·관운", bits.join(" · "), score, findings, advice,
    ["출세"], { officerLead: lead, output });
}

// ===========================================================================
//  재물운
// ===========================================================================

function readWealth(f) {
  const findings = [], advice = [];
  const wealth = f.group("재성"), output = f.group("식상"), rival = f.group("비겁");
  const strong = f.elements.isStrong;
  const dayElement = f.elements.dayMasterElement;
  const wealthElement = keOf(dayElement);

  let balance = 50.0;
  if (strong && wealth >= 22) {
    balance += 25;
    findings.push(Finding("신왕재왕",
      "내가 강하고 재성도 두텁습니다. 큰 돈을 감당할 수 있는 구조로, 전통 명리에서 재물운의 가장 좋은 형태로 봅니다. 벌이의 규모를 키우는 쪽이 맞습니다.", "강", true));
  } else if (strong && wealth <= 12) {
    balance -= 8;
    findings.push(Finding("신강재약",
      "내 힘은 강한데 쓸 재성이 적습니다. 능력에 비해 벌이가 따라오지 않는다는 느낌을 받기 쉽습니다. 실력보다 '파는 구조'가 빠진 경우입니다.", "강", false));
    advice.push("식상(만들어 내보내는 일)을 거쳐 재물로 가는 길을 만드십시오. 이 구조는 월급보다 결과물을 파는 쪽에서 재물이 붙습니다.");
  } else if (!strong && wealth >= 28) {
    balance -= 25;
    findings.push(Finding("재다신약",
      "재성은 많은데 내가 약합니다. 돈이 기회가 아니라 짐이 되기 쉬운 구조입니다. 큰 거래, 과도한 레버리지, 감당 못 할 규모의 투자에서 가장 크게 다칩니다.", "강", false));
    advice.push("규모를 줄이는 것이 이 구조의 핵심 대응입니다. 빚을 내어 키우는 방식은 같은 수익률에서도 유독 손해가 큽니다.");
    advice.push("비겁(동료·동업자)과 인성(배움·자격)으로 나를 먼저 키운 다음 재물을 키우는 순서가 맞습니다.");
  } else if (!strong && wealth <= 15) {
    balance -= 5;
    findings.push(Finding("신약재약",
      "나도 재성도 두텁지 않습니다. 큰 변동 없이 흘러가는 구조로, 안정된 급여와 고정 지출 관리가 가장 잘 맞습니다.", "중", null));
  }

  let flow = 50.0;
  if (output >= 20 && wealth >= 18) {
    flow += 24;
    findings.push(Finding("식상생재",
      "만들어 내보내는 힘이 재물로 이어지는 흐름이 있습니다. 재물운에서 가장 건강한 구조로, 내 손에서 나온 것을 파는 방식이 잘 맞습니다.", "강", true));
  } else if (output <= 10 && wealth >= 22) {
    flow -= 12;
    findings.push(Finding("식상 없는 재성",
      "재성은 있으나 그것을 낳아 주는 식상이 비었습니다. 들어오는 돈이 내 생산이 아니라 바깥 사정에 달리기 쉽습니다.", "중", false));
    advice.push("재물의 원천을 하나라도 '내가 만드는 것'으로 바꾸십시오. 그것이 이 구조에서 수입을 안정시키는 가장 직접적인 방법입니다.");
  }

  let leak = 50.0;
  if (rival >= 32 && wealth <= 18) {
    leak -= 24;
    findings.push(Finding("비겁탈재",
      "비겁이 재성을 겁탈하는 구조입니다. 동업, 보증, 돈을 빌려주는 일, 형제·동료와의 금전 거래에서 손실이 나기 쉽습니다.", "강", false));
    advice.push("돈이 오가는 관계는 반드시 문서로 남기십시오. 이 구조에서 구두 약속은 거의 예외 없이 손해로 끝납니다.");
  } else if (rival >= 28) {
    leak -= 10;
    findings.push(Finding("비겁 강함",
      "함께 나누는 힘이 강합니다. 사람은 모이지만 내 몫이 줄어드는 쪽으로 작용하기 쉽습니다.", "중", false));
  }
  if (f.hasShinsal("역마") && wealth >= 18) {
    leak += 8;
    findings.push(Finding("역마 + 재성",
      "움직여서 버는 구조입니다. 한자리에 머무는 일보다 이동·유통·해외가 걸린 일에서 재물이 붙습니다.", "중", true));
  }

  const storeBranch = T.STORAGE_BRANCH[wealthElement];
  const branches = f.saju.pillars.map((p) => p.branch);
  if (storeBranch && branches.includes(storeBranch)) {
    const opened = f.relations.ofKind("충").some((r) => r.members.includes(storeBranch));
    if (opened) {
      leak += 12;
      findings.push(Finding(`재고(${storeBranch}) 열림`,
        `재성(${wealthElement})이 묻히는 고(庫)가 원국에 있고 충으로 열려 있습니다. 묶여 있던 돈이 목돈으로 움직이는 구조입니다.`, "강", true));
    } else {
      findings.push(Finding(`재고(${storeBranch}) 닫힘`,
        `재성(${wealthElement})의 고(庫)가 있으나 닫혀 있습니다. 모으는 힘은 있는데 쓰거나 굴리지 못하고 묶어 두기 쉽습니다. 고를 여는 것은 충(沖)이라, 전통적으로 그 글자가 오는 해에 목돈이 움직인다고 봅니다.`, "중", null));
    }
  }
  if (f.hasShinsal("금여"))
    findings.push(Finding("금여",
      "타고난 복록의 별로 봅니다. 생활이 급격히 무너지지 않는 쪽입니다.", "중", true));

  const score = blend([[balance, 2.5], [flow, 2.0], [leak, 2.0],
    [scale(wealth, 5, 35), 1.0], [f.axes["실행력"], 1.0]]);
  if (!advice.length) advice.push("재물을 크게 새게 하는 구조는 두드러지지 않습니다. 아래 시기 항목에서 재물 신호가 강한 해를 참고하십시오.");

  return reading("재물운",
    `재성 ${fmt(wealth, 0)}% · ${f.elements.strengthLabel}` + ((output >= 20 && wealth >= 18) ? " · 식상생재" : ""),
    score, findings, advice, ["재물"]);
}
