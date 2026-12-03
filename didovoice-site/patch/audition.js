/* audition.js — 한 줄 오디션 (/audition/)
   PD 모드(기본): 연기 방향이 보이는 테이크 비교 → 선택 + 톤 메모 → 감독에게 링크 / 그 톤으로 의뢰
   받은 링크(?l=&t=&m=&s=): 보낸 분의 선택·메모를 보여주고, 받는 사람도 자기 선택을 고를 수 있음
   팬 모드(?mode=fan): 방향을 숨기고 먼저 듣고 고름 → 선택 후 방향과 설명 공개 */
(async () => {
  const SITE = 'https://didovoice.com', LIST_KEY = 'didovoice-listening-list';
  const q = new URLSearchParams(location.search);
  const fan = q.get('mode') === 'fan';
  const shared = { line: q.get('l'), take: q.get('t'), memo: (q.get('m') || '').slice(0, 140), samples: (q.get('s') || '').split(',').filter(Boolean).slice(0, 5) };
  const $ = id => document.getElementById(id);
  const root = $('au-root');
  const say = t => { const l = $('au-live'); l.textContent = ''; setTimeout(() => { l.textContent = t; }, 30); };
  const track = (event, sample) => {
    if (navigator.globalPrivacyControl || navigator.doNotTrack === '1') return;
    fetch('/api/casting-events', { method: 'POST', credentials: 'omit', keepalive: true, referrerPolicy: 'no-referrer',
      headers: { 'content-type': 'application/json' }, body: JSON.stringify({ event, sample }) }).catch(() => {});
  };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const fmt = t => { t = Math.round(+t || 0); return t ? `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}` : ''; };

  let data, samples = [];
  try { data = await (await fetch('/auditions.json', { cache: 'no-cache' })).json(); } catch { root.innerHTML = '<p>오디션을 불러오지 못했습니다.</p>'; return; }
  try { samples = await (await fetch('/samples.json')).json(); } catch {}
  const sampleName = id => { const s = samples.find(x => x.id === id); return s ? [s.title, s.role].filter(Boolean).join(' · ') : id; };

  let lines = data.lines.filter(l => l.status === 'live' && l.takes.filter(t => t.src).length >= 2);
  if (fan) {
    $('au-h1').firstChild.textContent = '이번 주 한 줄';
    $('au-sub').textContent = '먼저 듣고, 골라 보세요';
    $('au-lead').textContent = '어떤 방향으로 연기했는지는 고른 뒤에 공개됩니다.';
    $('au-mode-link').textContent = 'PD 모드: 연기 방향 보며 비교하기'; $('au-mode-link').href = '/audition/';
    const w = lines.find(l => l.id === (shared.line || data.weekly));
    if (w) lines = [w];
  } else if (shared.line) {
    lines.sort((a, b) => (b.id === shared.line) - (a.id === shared.line));
  }
  if (!lines.length) { root.innerHTML = '<p>공개된 오디션이 아직 없습니다. 곧 녹음해 올리겠습니다.</p>'; return; }
  root.innerHTML = '';

  const allAudios = [];
  lines.forEach(line => {
    const takes = line.takes.filter(t => t.src);
    const isShared = !fan && shared.line === line.id;
    const sec = document.createElement('section');
    sec.className = 'voice-related au-line'; sec.id = 'line-' + line.id;
    sec.setAttribute('aria-labelledby', 'au-q-' + line.id);
    sec.innerHTML = `
      <p class="au-genre">${esc(line.genre)} · ${esc(line.context)}</p>
      <h2 id="au-q-${esc(line.id)}" class="au-text">“${esc(line.line)}”</h2>
      ${isShared ? `<div class="pick-memo au-from"><span>보낸 분의 선택</span><p></p></div>` : ''}
      ${fan ? `<p class="au-question">${esc(line.question)}</p>` : ''}
      <ol class="au-takes"></ol>
      <div class="au-after"></div>
      ${line.pilot ? `<p class="au-note">${esc(line.pilot)}</p>` : ''}`;
    root.append(sec);
    if (isShared) {
      const t = takes.find(x => x.key === shared.take);
      sec.querySelector('.au-from p').textContent = (t ? `${takes.indexOf(t) + 1}번 · ${t.label}` : '선택 없음') + (shared.memo ? ` — ${shared.memo}` : '');
    }
    const ol = sec.querySelector('.au-takes');
    let chosen = isShared ? shared.take : null;
    takes.forEach((t, i) => {
      const li = document.createElement('li');
      li.className = 'au-take'; li.dataset.key = t.key;
      const name = fan ? `${i + 1}번 테이크` : `${i + 1}번 · ${t.label}`;
      li.innerHTML = `<button type="button" class="au-play" aria-label="${esc(name)} 재생"><span aria-hidden="true">▶</span></button>
        <div class="au-take-body"><strong class="au-name">${esc(name)}</strong> <span class="casting-duration">${fmt(t.duration)}</span>
        <p class="au-why" ${fan ? 'hidden' : ''}>${esc(t.why || '')}</p></div>
        <button type="button" class="pick-toggle au-choose" aria-pressed="false">${fan ? '이쪽' : '이 테이크 선택'}</button>
        <audio preload="none" src="/${esc(t.src)}"></audio>`;
      ol.append(li);
      const audio = li.querySelector('audio'), play = li.querySelector('.au-play');
      allAudios.push(audio);
      play.addEventListener('click', () => { if (audio.paused) audio.play(); else audio.pause(); });
      audio.addEventListener('play', () => {
        allAudios.forEach(o => { if (o !== audio) o.pause(); });
        play.firstElementChild.textContent = '❚❚'; play.setAttribute('aria-label', name + ' 일시정지'); li.classList.add('is-playing');
        say(`재생 중: ${name}`); track('audition_play', `${line.id}:${t.key}`);
      });
      const stop = () => { play.firstElementChild.textContent = '▶'; play.setAttribute('aria-label', name + ' 재생'); li.classList.remove('is-playing'); };
      audio.addEventListener('pause', stop); audio.addEventListener('ended', stop);
      li.querySelector('.au-choose').addEventListener('click', () => choose(t.key));
    });

    function choose(key) {
      chosen = key;
      ol.querySelectorAll('.au-take').forEach(li => {
        const on = li.dataset.key === key;
        li.classList.toggle('is-chosen', on);
        li.querySelector('.au-choose').setAttribute('aria-pressed', String(on));
        if (fan) li.querySelector('.au-choose').textContent = on ? '내 선택 ✓' : '이쪽';
      });
      const t = takes.find(x => x.key === key), n = takes.indexOf(t) + 1;
      say(`${n}번 테이크를 골랐습니다`);
      track(fan ? 'audition_vote' : 'audition_pick', `${line.id}:${key}`);
      if (fan) { reveal(t, n); vote(line.id, key, sec); } else after();
    }

    function reveal(t, n) {
      ol.querySelectorAll('.au-take').forEach((li, i) => {
        li.querySelector('.au-name').textContent = `${i + 1}번 · ${takes[i].label}`;
        const w = li.querySelector('.au-why'); w.hidden = false; w.textContent = takes[i].why || '';
      });
      const box = sec.querySelector('.au-after');
      const rel = (line.related || []).map(id => `<li><a href="/?sample=${encodeURIComponent(id)}#samples">${esc(sampleName(id))}</a></li>`).join('');
      box.innerHTML = `<p class="au-reveal">당신의 선택: <strong>${n}번 · ${esc(t.label)}</strong></p>
        <p class="au-votes" hidden></p>
        ${rel ? `<p>이 테이크들이 나온 실제 작품</p><ul class="au-links">${rel}</ul>` : ''}
        <p class="voice-actions"><button type="button" class="action au-ask">친구에게 물어보기</button></p>`;
      box.querySelector('.au-ask').addEventListener('click', () => shareText(
        `“${line.line}”\n${line.question} 김디도 성우 한 줄 오디션`,
        `${SITE}/audition/?mode=fan&l=${line.id}`));
    }

    function after() {
      const box = sec.querySelector('.au-after');
      const t = takes.find(x => x.key === chosen), n = takes.indexOf(t) + 1;
      let picks = [];
      try { picks = (localStorage.getItem(LIST_KEY) || '').split(',').filter(Boolean).slice(0, 5); } catch {}
      const extra = shared.samples.length ? shared.samples : picks;
      box.innerHTML = `
        <label for="au-memo-${line.id}">톤 메모 (선택)</label>
        <input id="au-memo-${line.id}" class="au-memo" maxlength="140" placeholder="예: ${n}번 톤으로, 마지막은 조금 따뜻하게" value="${isShared ? esc(shared.memo) : ''}">
        ${extra.length ? `<label class="au-attach"><input type="checkbox" checked> 실제 출연작 ${extra.length}개도 함께 보내기 <span>(${esc(extra.map(sampleName).join(', '))})</span></label>` : ''}
        <div class="voice-actions au-actions">
          <a class="action au-book" href="#">${n}번 톤으로 녹음 의뢰</a>
          <button type="button" class="au-send">감독에게 보내기 (메시지 복사)</button>
          ${navigator.share ? '<button type="button" class="au-app">앱으로 보내기</button>' : ''}
          <a class="au-mail" href="#">메일</a>
        </div>
        ${extra.length && shared.samples.length ? `<p><a href="/pick/?s=${extra.map(encodeURIComponent).join(',')}">함께 보낸 출연작 ${extra.length}개 듣기</a></p>` : ''}`;
      const memo = box.querySelector('.au-memo'), attach = box.querySelector('.au-attach input');
      const url = () => {
        const m = memo.value.trim(), s = attach && attach.checked ? extra : [];
        return `${SITE}/audition/?l=${line.id}&t=${chosen}` + (m ? '&m=' + encodeURIComponent(m) : '') + (s.length ? '&s=' + s.map(encodeURIComponent).join(',') : '');
      };
      const msg = () => [`김디도 성우 한 줄 오디션`, `“${line.line}”`, `선택: ${n}번 · ${t.label}`, memo.value.trim() ? `메모: ${memo.value.trim()}` : '', url()].filter(Boolean).join('\n');
      const refresh = () => {
        const b = new URL(SITE + '/'); b.searchParams.set('brief', line.genre.includes('내레이션') ? 'narration' : 'character');
        b.searchParams.set('audition', `${line.id}:${chosen}`);
        if (memo.value.trim()) b.searchParams.set('note', memo.value.trim());
        b.hash = 'booking';
        box.querySelector('.au-book').href = b.pathname + b.search + b.hash;
        box.querySelector('.au-mail').href = 'mailto:?subject=' + encodeURIComponent('김디도 성우 한 줄 오디션 · ' + t.label) + '&body=' + encodeURIComponent(msg());
      };
      memo.addEventListener('input', refresh); attach?.addEventListener('change', refresh); refresh();
      box.querySelector('.au-book').addEventListener('click', () => track('audition_book', `${line.id}:${chosen}`));
      box.querySelector('.au-send').addEventListener('click', async () => {
        track('audition_share', `${line.id}:${chosen}`);
        try { await navigator.clipboard.writeText(msg()); say('복사했습니다. 메신저에 붙여 넣으세요.'); } catch { window.prompt('링크', url()); }
      });
      box.querySelector('.au-app')?.addEventListener('click', async () => {
        track('audition_share', `${line.id}:${chosen}`);
        try { await navigator.share({ title: '김디도 성우 한 줄 오디션', text: msg().split('\n').slice(0, -1).join('\n'), url: url() }); } catch {}
      });
    }
    if (isShared && takes.some(x => x.key === shared.take)) { choose(shared.take); track('audition_open_shared', `${line.id}:${shared.take}`); }
  });

  async function shareText(text, url) {
    if (navigator.share) { try { await navigator.share({ title: '한 줄 오디션', text, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(text + '\n' + url); say('복사했습니다'); } catch { window.prompt('링크', url); }
  }

  // 팬 투표 집계: 서버에 /api/audition-votes 가 있을 때만 표시 (없으면 내 선택만)
  async function vote(line, take, sec) {
    try {
      const r = await fetch('/api/audition-votes', { method: 'POST', credentials: 'omit', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ line, take }) });
      if (!r.ok) return;
      const counts = await r.json();
      const total = Object.values(counts).reduce((a, b) => a + b, 0);
      if (!total) return;
      const p = sec.querySelector('.au-votes'); p.hidden = false;
      p.textContent = '지금까지 고른 사람: ' + Object.entries(counts).map(([k, v]) => `${'abc'.indexOf(k) + 1}번 ${Math.round(v / total * 100)}%`).join(' · ') + ` (${total}명)`;
    } catch {}
  }
})();
