/* script-tool.js — 대본 길이 계산기 (/script/)
   속도: 김디도 실제 녹음 받아쓰기 + 말소리 구간 측정(2026-12) — 광고 4.5, 홈쇼핑 4.6, 내레이션 말소리 구간 5.2 음절/초.
   쉼(쉼표·문장 끝)은 따로 더한다. 대본은 서버로 보내지 않는다. */
(() => {
  const SPEED = {
    calm:   { rate: 4.2, comma: 0.45, stop: 0.9,  label: '차분하게', brief: 'narration' },
    normal: { rate: 4.6, comma: 0.3,  stop: 0.55, label: '보통',     brief: 'commercial' },
    fast:   { rate: 5.3, comma: 0.2,  stop: 0.35, label: '빠르게',   brief: 'commercial' }
  };
  const SLOTS = [15, 20, 30, 60];
  // 대본에 자주 나오는 말 → 분야
  const GENRE = [
    { cats: ['홈쇼핑·인포머셜'], name: '홈쇼핑·인포머셜', speed: 'fast', words: ['특가', '구성', '지금 바로', '주문', '전화', '할인', '혜택', '무료', '배송', '보장', '보험', '가입', '상담', '1+1', '사은품', '단 하루', '최저가', '마감'] },
    { cats: ['화면해설'], name: '화면해설', speed: 'calm', words: ['화면', '장면', '자막', '걸어', '바라본다', '나타난다', '비춘다', '클로즈업', '들어선다', '미소', '고개'] },
    { cats: ['내레이션'], name: '내레이션·다큐·기업', speed: 'calm', words: ['우리는', '역사', '시간', '기업', '미래', '가치', '사람들', '세상', '이야기', '년', '도시', '자연', '기술', '연구', '함께 걸어'] },
    { cats: ['게임', '애니메이션', '특촬', '캐릭터 연기 데모'], name: '게임·캐릭터', speed: 'normal', words: ['!', '녀석', '크크', '하하', '공격', '전투', '마왕', '용사', '스킬', '각오', '덤벼', '이 몸', '대장', '변신', '출동'] },
    { cats: ['광고', '방송 스팟'], name: '광고', speed: 'normal', words: ['새로운', '출시', '만나보세요', '경험', '브랜드', '지금', '당신', '오직', '시작', '프로모션', '이벤트', '방송', '채널'] }
  ];
  const TONE = [
    { tag: ['따뜻한', '다정한', '부드러운'], words: ['가족', '엄마', '아빠', '마음', '사랑', '고마', '따뜻', '함께'] },
    { tag: ['신뢰감', '차분한', '중저음'], words: ['보장', '안전', '전문', '신뢰', '기술', '금융', '건강', '정부', '공공'] },
    { tag: ['밝은', '경쾌한', '에너지'], words: ['신나', '즐거', '여름', '파티', '놀이', '게임', '!', '재미', '스포츠'] },
    { tag: ['코믹', '강렬한'], words: ['대박', '헐', '깜짝', '세상에', '미쳤', 'ㅋ'] }
  ];
  const $ = id => document.getElementById(id);
  const ta = $('st-text');
  let samples = [], timer;
  fetch('/samples.json').then(r => r.json()).then(d => { samples = d.filter(s => s.src); run(); }).catch(() => {});

  const syllables = t => Math.round((t.match(/[가-힣]/g) || []).length + Math.ceil((t.match(/[a-zA-Z]+/g) || []).join('').length / 2.5) + countNumbers(t));
  // 숫자는 읽는 음절로 대략 환산 (예: 2026 → 이천이십육 ≈ 5)
  function countNumbers(t) { return (t.match(/\d+/g) || []).reduce((a, n) => a + Math.min(n.length * 1.6, 12), 0); }
  const fmt = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
  const speedKey = () => document.querySelector('input[name=speed]:checked').value;
  let speedTouched = false;
  document.querySelectorAll('input[name=speed]').forEach(r => r.addEventListener('change', () => { speedTouched = true; run(); }));

  function estimate(t, sp) {
    const syl = syllables(t);
    const commas = (t.match(/[,，、·]/g) || []).length;
    const stops = (t.match(/[.!?。！？…]+|\n+/g) || []).length;
    return { syl, sec: syl / sp.rate + commas * sp.comma + Math.max(0, stops - 1) * sp.stop };
  }
  function detect(t) {
    const score = GENRE.map(g => ({ g, n: g.words.reduce((a, w) => a + (t.split(w).length - 1), 0) }));
    score.sort((a, b) => b.n - a.n);
    const top = score[0].n ? score[0].g : GENRE[4];
    const tones = TONE.filter(x => x.words.some(w => t.includes(w))).flatMap(x => x.tag);
    return { genre: top, tones, sure: score[0].n > 0 };
  }
  function pick(genre, tones) {
    const pool = samples.filter(s => genre.cats.includes(s.category));
    const sc = s => (s.tags || []).filter(x => tones.includes(x)).length * 3 + (s.featured ? 2 : 0) + (s.brandImage ? 1 : 0) - (/샘플 · \d+$/.test(s.title) ? 5 : 0);
    return pool.map(s => [sc(s), s]).sort((a, b) => b[0] - a[0]).slice(0, 3).map(x => x[1]);
  }

  function run() {
    const t = ta.value.trim();
    const res = $('st-result');
    $('st-count').textContent = `${t.replace(/\s/g, '').length}자 · ${syllables(t)}음절`;
    if (syllables(t) < 3) { res.hidden = true; return; }
    res.hidden = false;
    const d = detect(t);
    if (!speedTouched && d.sure) document.querySelector(`input[name=speed][value=${d.genre.speed}]`).checked = true;
    const key = speedKey(), sp = SPEED[key];
    const e = estimate(t, sp);
    $('st-time').textContent = fmt(e.sec);
    $('st-fit').innerHTML = SLOTS.map(s => {
      const diff = e.sec - s;
      const cls = diff > 1 ? 'over' : diff > -2.5 ? 'fit' : 'under';
      const msg = cls === 'over' ? `${Math.ceil(diff)}초 넘침 · 약 ${Math.ceil(diff * sp.rate)}음절 줄이기` : cls === 'fit' ? '딱 맞음' : `${Math.floor(-diff)}초 여유`;
      return `<li class="st-${cls}"><strong>${s}초</strong> ${msg}</li>`;
    }).join('');
    const best = SLOTS.find(s => e.sec <= s + 1);
    $('st-tip').textContent = best ? `${SPEED[key].label} 읽으면 ${best}초 광고에 들어갑니다. ${best}초에 맞추려면 ${Math.round(best * sp.rate * 0.92)}음절 안팎이 적당합니다.` : `60초를 넘는 분량입니다. 내레이션이라면 분 단위로 견적을 요청해 주세요.`;
    $('st-genre').textContent = (d.sure ? `대본으로 보면 '${d.genre.name}' 쪽입니다.` : '분야를 특정하기 어려워 광고 샘플로 골랐습니다.') + (d.tones.length ? ` 분위기: ${[...new Set(d.tones)].slice(0, 3).join(', ')}.` : '');
    const list = pick(d.genre, d.tones);
    $('st-samples').innerHTML = '';
    list.forEach(s => {
      const sec = document.createElement('section'); sec.className = 'voice-related'; sec.dataset.sampleId = s.id;
      const id = 'st-' + s.id.replace(/[^\w-]/g, '');
      sec.innerHTML = `<p id="${id}"></p><audio controls preload="none"></audio><div class="voice-actions"><a></a></div>`;
      sec.querySelector('p').textContent = [s.title, s.role].filter(Boolean).join(' · ') + (s.duration ? ` · ${fmt(s.duration)}` : '');
      const a = sec.querySelector('audio'); a.src = '/' + s.src.replace(/^\//, ''); a.setAttribute('aria-labelledby', id);
      const l = sec.querySelector('a'); l.href = `/?reference=${encodeURIComponent(s.id)}#booking`; l.textContent = '이 톤으로 문의';
      $('st-samples').append(sec);
    });
    const summary = `[대본 계산] ${syllables(t)}음절 · ${SPEED[key].label} 읽기 예상 ${fmt(e.sec)}` + (best ? ` (${best}초 광고 가능)` : '');
    try { sessionStorage.setItem('didovoice-script-brief', summary + '\n---\n' + t.slice(0, 900)); } catch {}
    $('st-book').href = `/?brief=${SPEED[key].brief === 'narration' || d.genre.name.startsWith('화면') ? 'narration' : d.genre.cats.includes('게임') ? 'character' : 'commercial'}&script=1` + (list[0] ? `&reference=${encodeURIComponent(list[0].id)}` : '') + '#booking';
    $('st-copy').onclick = async () => {
      const txt = `${summary}\n${SLOTS.map(s => `${s}초: ${e.sec - s > 1 ? '넘침' : e.sec - s > -2.5 ? '딱 맞음' : '여유'}`).join(' / ')}\n김디도 성우 대본 계산기 https://didovoice.com/script/`;
      try { await navigator.clipboard.writeText(txt); $('st-live').textContent = '복사했습니다'; } catch { window.prompt('결과', txt); }
    };
  }
  ta.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 150); });
})();
