
// ===========================================================================
//  영역 공통 틀
// ===========================================================================

function Finding(label, text, strength, favourable) {
  return { label, text, strength: strength === undefined ? "중" : strength,
           favourable: favourable === undefined ? null : favourable,
           mark: favourable === true ? "+" : (favourable === false ? "-" : "·") };
}
function scale(value, low, high) {
  if (high <= low) return 50.0;
  return clamp((value - low) / (high - low) * 100, 0.0, 100.0);
}
function blend(parts) {
  const total = psum(parts.map((p) => p[1])) || 1.0;
  return pyround(psum(parts.map((p) => p[0] * p[1])) / total, 1);
}
function gradeOf(score) {
  if (score === null) return "—";
  if (score >= 70) return "매우 좋음";
  if (score >= 60) return "좋음";
  if (score >= 45) return "보통";
  if (score >= 35) return "다소 약함";
  return "약함";
}
function reading(domain, headline, score, findings, advice, timingEvents, extras) {
  return { domain, headline, score, findings, advice,
           timingEvents: timingEvents || [], extras: extras || {},
           grade: gradeOf(score) };
}

// ===========================================================================
//  공부운
// ===========================================================================

const STUDY_DETAIL = {
  "흡수력": ["개념을 받아들이는 속도가 빠릅니다. 새 과목의 진입장벽이 낮은 편입니다.",
            "읽고 들은 것이 오래 남지 않는 편입니다. 입력량보다 정리가 관건입니다."],
  "표현력": ["이해한 것을 밖으로 꺼내는 힘이 좋습니다. 서술형·발표·논술에서 유리합니다.",
            "아는 것을 설명하려면 막히는 편입니다. 시험에서 손해를 보기 쉽습니다."],
  "논리력": ["구조를 세우고 끝까지 따지는 힘이 있습니다. 수리·법리·코드에 맞습니다.",
            "논리적 전개가 느슨해지기 쉽습니다. 근거를 적어 가며 푸는 습관이 필요합니다."],
  "창의력": ["정해진 답 밖을 보는 눈이 있습니다. 연구 주제를 스스로 잡는 데 강합니다.",
            "기존 틀 안에서 안정적으로 움직입니다. 정답이 있는 분야가 편합니다."],
  "정밀성": ["숫자와 디테일에서 실수가 적습니다. 계산·검증 과목에서 점수를 지킵니다.",
            "실수로 잃는 점수가 많을 수 있습니다. 검산 절차를 습관으로 만드세요."],
  "몰입력": ["한 주제에 오래 잠기는 힘이 강합니다. 연구와 장기 프로젝트에 맞습니다.",
            "오래 앉아 있기가 힘든 편입니다. 짧게 끊어 가는 구성이 유리합니다."],
  "지구력": ["매일 같은 분량을 끌고 가는 힘이 있습니다. 장기 수험에서 강합니다.",
            "일정이 흐트러지기 쉽습니다. 외부 장치(스터디·학원)로 리듬을 고정하세요."],
  "경쟁력": ["겨루는 상황에서 오히려 실력이 올라갑니다. 모의고사형 환경이 맞습니다.",
            "경쟁이 압박으로만 작용하기 쉽습니다. 자기 기록을 상대로 두세요."],
  "실행력": ["마감이 걸리면 결과를 냅니다. 압박을 동력으로 씁니다.",
            "시작이 늦어지기 쉽습니다. 마감을 인위적으로 만들어 두세요."],
  "소통력": ["사람을 통해 배우고 가르치며 정리하는 데 능합니다.",
            "혼자 하는 편이 효율적입니다. 그룹 스터디는 오히려 손해일 수 있습니다."],
  "직관력": ["전체 그림을 먼저 잡는 감이 있습니다. 새 분야 적응이 빠릅니다.",
            "감보다 절차가 안전합니다. 단계를 밟아 확인하는 쪽이 맞습니다."],
};

function axis2(left, right, value, note) {
  const label = Math.abs(value) < 15 ? `${left} · ${right} 균형` : (value > 0 ? right : left);
  return { left, right, value, note, label };
}

function styleAxes(axes, gods) {
  const spread = (a, b) => pyround(clamp((b - a) * 2.0, -100.0, 100.0), 1);
  const totalGod = psum(Object.values(gods.scores)) || 1.0;
  const gi = (name) => indexOf(gods.scores[name] / totalGod * 100, T.GOD_BASELINE);
  const gri = (name) => indexOf(gods.groupPercent[name] || 0.0, T.GROUP_BASELINE);
  return [
    axis2("암기·흡수형", "이해·표현형", spread(axes["흡수력"], axes["표현력"]),
          "인성(받아들이는 힘)과 식상(내보내는 힘) 중 어느 쪽이 두터운가"),
    axis2("제도권 시험형", "자기주도 연구형",
          spread(0.5 * gri("관성") + 0.5 * gi("정인"), 0.5 * gri("식상") + 0.5 * gi("편인")),
          "정해진 커리큘럼·시험에 강한가, 스스로 주제를 파는 쪽에 강한가"),
    axis2("꾸준한 누적형", "단기 몰입형", spread(axes["지구력"], axes["몰입력"]),
          "매일 조금씩 쌓는 쪽인가, 한번에 몰아쳐 끝내는 쪽인가"),
    axis2("혼자 파는 쪽", "함께 겨루는 쪽", spread(axes["몰입력"], axes["경쟁력"]),
          "고립된 환경이 효율적인가, 경쟁과 자극이 있어야 오르는가"),
    axis2("구조·논리 우선", "직관·감각 우선", spread(axes["논리력"], axes["직관력"]),
          "차근차근 쌓아 올리는가, 전체 그림을 먼저 잡는가"),
  ];
}

function studyNotes(axes, gods, elements, shinsal) {
  const strengths = [], cautions = [], tips = [];
  const hi = new Set(Object.keys(axes).filter((k) => axes[k] >= 65));
  const lo = new Set(Object.keys(axes).filter((k) => axes[k] <= 35));
  for (const axis of Object.keys(T.AXES)) {
    if (hi.has(axis)) strengths.push(`[${axis} ${fmt(axes[axis], 0)}] ${STUDY_DETAIL[axis][0]}`);
    else if (lo.has(axis)) cautions.push(`[${axis} ${fmt(axes[axis], 0)}] ${STUDY_DETAIL[axis][1]}`);
  }
  const grp = (n) => gods.groupPercent[n] || 0.0;

  if (axes["흡수력"] - axes["표현력"] >= 20)
    tips.push("받아들이는 힘이 내보내는 힘보다 큽니다. 읽은 다음 반드시 백지에 복원하거나 남에게 설명하는 단계를 넣어야 점수로 바뀝니다.");
  if (axes["표현력"] - axes["흡수력"] >= 20)
    tips.push("내보내는 힘이 앞섭니다. 아는 것처럼 느껴지는 착각을 조심하고, 기본서를 처음부터 한 번 통독하는 시간을 따로 확보하세요.");
  if (axes["몰입력"] >= 60 && axes["지구력"] <= 45)
    tips.push("몰아치기형입니다. 짧고 굵은 집중 구간을 여러 번 배치하고, 쉬는 날을 계획에 미리 넣어 번아웃을 관리하세요.");
  if (axes["지구력"] >= 60 && axes["몰입력"] <= 45)
    tips.push("누적형입니다. 하루 분량을 작게 고정해 오래 끌고 가는 방식이 맞고, 벼락치기 전략으로 바꾸면 오히려 손해입니다.");
  if (grp("재성") >= 28 && grp("인성") <= 15)
    tips.push("재성이 인성을 누르는 구조입니다(재극인). 관심사가 넓게 흩어져 공부가 뒤로 밀리기 쉬우니, 학습 시간을 먼저 떼어 놓고 나머지를 배치하는 순서로 바꾸세요.");
  if (grp("인성") >= 35)
    tips.push("인성이 매우 두텁습니다. 자료를 모으고 계획을 다듬는 데 시간을 다 쓰기 쉽습니다. 입력을 줄이고 문제 풀이 비중을 올리세요.");
  if (grp("관성") <= 10)
    cautions.push("[관성 부족] 외부에서 걸어 주는 규율이 약합니다. 스스로 정한 계획은 무너지기 쉬우니 시험 일정·스터디처럼 강제력이 있는 장치를 붙이는 편이 안전합니다.");
  if (elements.missing.length) {
    const lacking = elements.missing.join("·");
    tips.push(`오행 중 ${josa(lacking, "이")} 거의 없습니다. 해당 성향의 과목이나 활동을 의도적으로 섞으면 균형이 잡힙니다.`);
  }
  for (const hit of shinsal) {
    if (hit.isProminent)
      tips.push(`${josa(hit.name, "이")} ${hit.positions.join("·")}에 있어 작용이 뚜렷합니다. ${hit.meaning}.`);
  }
  return [strengths, cautions, tips];
}

function readStudy(f) {
  const style = styleAxes(f.axes, f.gods);
  const [strengths, cautions, tips] = studyNotes(f.axes, f.gods, f.elements, f.shinsalIn("공부"));

  const findings = [];
  for (const a of style) {
    findings.push(Finding(`${a.left} ↔ ${a.right}`, `${a.label} — ${a.note}`,
      Math.abs(a.value) >= 40 ? "강" : (Math.abs(a.value) >= 15 ? "중" : "약"), null));
  }
  for (const text of strengths) {
    const i = text.indexOf("] ");
    findings.push(Finding(text.slice(0, i).replace(/^\[+/, ""), text.slice(i + 2), "강", true));
  }
  for (const text of cautions) {
    const i = text.indexOf("] ");
    findings.push(Finding(text.slice(0, i).replace(/^\[+/, ""), text.slice(i + 2), "강", false));
  }

  const core = ["흡수력", "논리력", "몰입력", "지구력", "정밀성"];
  const score = pyround(psum(core.map((k) => f.axes[k])) / core.length, 1);

  const axisKeys = Object.keys(T.AXES);
  if (!tips.length) {
    const best = axisKeys.reduce((a, b) => f.axes[a] >= f.axes[b] ? a : b);
    const worst = axisKeys.reduce((a, b) => f.axes[a] <= f.axes[b] ? a : b);
    tips.push(`뚜렷하게 치우친 구조가 없습니다. ${josa(best, "이")} 가장 높고 `
      + `${josa(worst, "이")} 가장 낮으니, 공부법을 고를 때 ${josa(best, "을")} 쓰는 방식을 `
      + `먼저 시도하고 ${worst}에 기대는 방식은 뒤로 미루십시오.`);
    tips.push("치우침이 없다는 것은 어느 공부법이든 적당히 통한다는 뜻이기도 합니다. 방법을 고르는 데 시간을 쓰기보다 하나를 정해 분량을 채우는 쪽이 이 유형에는 효율이 높습니다.");
  }
  const top = axisKeys.reduce((a, b) => f.axes[a] >= f.axes[b] ? a : b);
  return reading("공부운", `${style[0].label} · 최고 능력축 ${top} ${fmt(f.axes[top], 0)}`,
    score, findings, tips, ["진학"],
    { styleAxes: style, strengths, cautions });
}

// ===========================================================================
//  두뇌 직업
// ===========================================================================

function careerFits(axes) {
  const fits = T.CAREERS.map((career) => {
    const keys = Object.keys(career.weights);
    const totalW = psum(keys.map((k) => career.weights[k]));
    const score = psum(keys.map((k) => axes[k] * career.weights[k])) / totalW;
    const ranked = keys.slice().sort((a, b) => career.weights[b] - career.weights[a]);
    const matched = ranked.filter((a) => axes[a] >= 62).slice(0, 3).map((a) => [a, axes[a]]);
    const lacking = ranked.filter((a) => axes[a] <= 40 && career.weights[a] >= 2.0)
                          .slice(0, 2).map((a) => [a, axes[a]]);
    const parts = [];
    if (matched.length) parts.push("강점이 맞물림: " + matched.map(([a, v]) => `${a} ${fmt(v, 0)}`).join(", "));
    if (lacking.length) parts.push("보완 필요: " + lacking.map(([a, v]) => `${a} ${fmt(v, 0)}`).join(", "));
    let grade;
    const sc = pyround(score, 1);
    if (sc >= 70) grade = "매우 높음"; else if (sc >= 60) grade = "높음";
    else if (sc >= 50) grade = "보통"; else if (sc >= 40) grade = "낮음"; else grade = "매우 낮음";
    return { career, score: sc, matched, lacking, grade,
             reason: parts.length ? parts.join(" / ") : "두드러진 편차 없음" };
  });
  fits.sort((a, b) => b.score - a.score);
  return fits;
}

function readCareer(f) {
  const fits = careerFits(f.axes);
  const best = fits[0];
  const findings = fits.slice(0, 5).map((fit) => Finding(
    `${fit.career.name} (${fit.career.field}) ${fmt(fit.score, 1)}`,
    fit.career.blurb + " — " + fit.reason,
    fit.score >= 65 ? "강" : (fit.score >= 55 ? "중" : "약"),
    fit.score >= 60 ? true : null));
  return reading("두뇌 직업 적합도", `${best.career.name} ${fmt(best.score, 1)}`,
    best.score, findings, fits.slice(0, 3).map((x) => x.career.advice),
    ["출세"], { fits });
}
