(() => {
  'use strict';
  const SITE = window.SITE || {};
  const CAT_ORDER = ['게임', '애니·특촬', '광고', '내레이션', '방송 스팟', 'ARS'];
  const ICON_PLAY = '<svg viewBox="0 0 24 24" width="18" height="18"><path fill="currentColor" d="M8 5v14l11-7z"/></svg>';
  const ICON_PAUSE = '<svg viewBox="0 0 24 24" width="18" height="18"><path fill="currentColor" d="M7 5h4v14H7zm6 0h4v14h-4z"/></svg>';

  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (t) => {
    if (!isFinite(t) || t < 0) return '0:00';
    t = Math.round(t);
    return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
  };
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* ignore */ } }
  };

  // 파형 데이터가 없을 때(아직 prepare_media.py 를 돌리지 않았을 때) 쓰는 고정 패턴
  function placeholderWave(id, n = 64) {
    let h = 2166136261;
    for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
    const out = [];
    for (let i = 0; i < n; i++) {
      h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
      const env = 0.5 + 0.5 * Math.sin((i / (n - 1)) * Math.PI);
      out.push(Math.max(0.1, Math.min(1, 0.15 + ((h % 1000) / 1000) * env * 0.9)));
    }
    return out;
  }

  let samples = [];
  const filter = { cat: '전체', tones: new Set(), q: '' };
  const audio = new Audio();
  audio.preload = 'none';
  let queue = [];
  let current = null;
  const missing = new Set();

  // ---------- data ----------
  async function load() {
    let data = null;
    try {
      const r = await fetch('samples.json', { cache: 'no-cache' });
      if (r.ok) data = await r.json();
    } catch { /* file:// 로 열었거나 아직 생성 전 */ }
    samples = (Array.isArray(data) && data.length ? data : window.VOICE_SAMPLES || []).map((s) => ({
      ...s,
      tags: s.tags || [],
      wave: Array.isArray(s.wave) && s.wave.length ? s.wave : placeholderWave(s.id)
    }));
    renderHero();
    renderCatChips();
    renderToneChips();
    renderFeatured();
    renderList();
    renderContact();
  }

  const byCat = (list) => {
    const m = new Map();
    for (const c of CAT_ORDER) m.set(c, []);
    for (const s of list) {
      if (!m.has(s.category)) m.set(s.category, []);
      m.get(s.category).push(s);
    }
    return [...m].filter(([, v]) => v.length);
  };

  function filtered() {
    const q = filter.q.trim().toLowerCase();
    return samples.filter((s) =>
      (filter.cat === '전체' || s.category === filter.cat) &&
      (!filter.tones.size || s.tags.some((t) => filter.tones.has(t))) &&
      (!q || [s.title, s.role, s.category, ...s.tags].join(' ').toLowerCase().includes(q))
    );
  }

  // ---------- render ----------
  function renderHero() {
    const cats = byCat(samples);
    $('#heroLead').innerHTML =
      `게임 · 애니메이션 · 광고 · 내레이션까지, <b>${samples.length}개</b>의 실제 작업 샘플을 장르별로 바로 들어 보세요.`;
    const total = samples.reduce((a, s) => a + (s.duration || 0), 0);
    const stats = [['샘플', samples.length + '개'], ['장르', cats.length + '개']];
    if (total) stats.push(['총 재생 시간', Math.round(total / 60) + '분']);
    $('#stats').innerHTML = stats.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
    $('#year').textContent = new Date().getFullYear();
  }

  function thumbHTML(s) {
    const initial = esc((s.title || '?').trim().charAt(0));
    const img = s.image ? `<img src="${esc(s.image)}" alt="" loading="lazy" onerror="this.remove()">` : '';
    return `<span class="ph" aria-hidden="true">${initial}</span>${img}`;
  }

  function waveHTML(s) {
    const bars = s.wave.map((v) => `<i style="height:${Math.round(v * 100)}%"></i>`).join('');
    return `<div class="wave" data-wave="${esc(s.id)}" role="slider" aria-label="${esc(s.title)} 재생 위치" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" tabindex="-1">
      <div class="layer">${bars}</div><div class="layer fill" aria-hidden="true">${bars}</div></div>`;
  }

  const durHTML = (s) => s.duration ? `${fmt(s.duration)}${s.excerpt ? '<span class="badge">발췌</span>' : ''}` : '';

  function renderFeatured() {
    const list = samples.filter((s) => s.featured);
    $('#featuredGrid').innerHTML = list.map((s) => `
      <article class="card" data-id="${esc(s.id)}" data-cat="${esc(s.category)}">
        <div class="thumb">${thumbHTML(s)}
          <button class="overlay" data-play="${esc(s.id)}" data-scope="featured" aria-label="${esc(s.title)} 재생">${ICON_PLAY}</button>
        </div>
        <div class="body">
          <div><span class="cat-label">${esc(s.category)}</span><h3>${esc(s.title)}</h3><p class="role">${esc(s.role)}</p></div>
          ${waveHTML(s)}
          <div class="foot-row"><div class="tags">${s.tags.slice(0, 3).map((t) => `<span class="tag">#${esc(t)}</span>`).join('')}</div><span class="dur">${durHTML(s)}</span></div>
        </div>
      </article>`).join('');
    syncState();
  }

  function renderCatChips() {
    const counts = new Map([['전체', samples.length]]);
    for (const [c, v] of byCat(samples)) counts.set(c, v.length);
    $('#catChips').innerHTML = [...counts].map(([c, n]) =>
      `<button class="chip" data-catchip="${esc(c)}" aria-pressed="${filter.cat === c}">${esc(c)}<small>${n}</small></button>`).join('');
  }

  function renderToneChips() {
    const freq = new Map();
    for (const s of samples) for (const t of s.tags) freq.set(t, (freq.get(t) || 0) + 1);
    const tones = [...freq].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko'));
    $('#toneChips').innerHTML = tones.map(([t]) =>
      `<button class="chip" data-tone="${esc(t)}" aria-pressed="${filter.tones.has(t)}">#${esc(t)}</button>`).join('');
  }

  function renderList() {
    const list = filtered();
    const active = filter.cat !== '전체' || filter.tones.size || filter.q.trim();
    $('#resultInfo').innerHTML = `<span>${list.length}개 샘플</span>` + (active ? '<button id="resetFilter">필터 초기화</button>' : '');
    if (!list.length) {
      $('#list').innerHTML = '<div class="empty">조건에 맞는 샘플이 없습니다.</div>';
      return;
    }
    const groups = filter.cat === '전체' ? byCat(list) : [[filter.cat, list]];
    $('#list').innerHTML = groups.map(([cat, items]) => `
      ${groups.length > 1 ? `<h3 class="group-title" data-cat="${esc(cat)}">${esc(cat)} <span class="dur">${items.length}</span></h3>` : ''}
      ${items.map((s) => `
        <article class="row" data-id="${esc(s.id)}" data-cat="${esc(s.category)}">
          <button class="play" data-play="${esc(s.id)}" data-scope="list" aria-label="${esc(s.title)} ${esc(s.role)} 재생">${ICON_PLAY}</button>
          <div class="thumb">${thumbHTML(s)}</div>
          <div class="info">
            <h3>${esc(s.title)}</h3>
            <p class="role">${esc(s.role)}</p>
            <div class="tags">${s.tags.map((t) => `<button class="tag${filter.tones.has(t) ? ' on' : ''}" data-tone="${esc(t)}">#${esc(t)}</button>`).join('')}</div>
          </div>
          ${waveHTML(s)}
          <span class="dur">${durHTML(s)}</span>
        </article>`).join('')}`).join('');
    syncState();
  }

  function renderContact() {
    const c = SITE.contact || {};
    const links = [];
    if (c.email) links.push(`<a class="btn primary" href="mailto:${esc(c.email)}">${esc(c.email)}</a>`);
    if (c.phone) links.push(`<a class="btn" href="tel:${esc(c.phone.replace(/[^0-9+]/g, ''))}">${esc(c.phone)}</a>`);
    if (c.instagram) links.push(`<a class="btn" href="${esc(c.instagram)}" target="_blank" rel="noopener">Instagram</a>`);
    if (c.youtube) links.push(`<a class="btn" href="${esc(c.youtube)}" target="_blank" rel="noopener">YouTube</a>`);
    links.push('<a class="btn" href="Titus-Kim-Resume.pdf" download>프로필 PDF 받기</a>');
    $('#contactLinks').innerHTML = links.join('');
  }

  // ---------- playback ----------
  const find = (id) => samples.find((s) => s.id === id);

  function play(s, { pos = null, list = null } = {}) {
    if (list) queue = list;
    else if (!queue.includes(s)) queue = filtered().includes(s) ? filtered() : samples;
    if (current !== s) {
      current = s;
      audio.src = s.src;
    }
    if (pos != null) {
      const seek = () => { if (isFinite(audio.duration)) audio.currentTime = pos * audio.duration; };
      if (audio.readyState >= 1) seek(); else audio.addEventListener('loadedmetadata', seek, { once: true });
    }
    audio.play().catch(() => { /* error 이벤트에서 처리 */ });
    showPlayer();
    syncState();
  }

  function toggle(s, scope) {
    if (current === s && !audio.paused) { audio.pause(); return; }
    play(s, { list: scope === 'featured' ? samples.filter((x) => x.featured) : null });
  }

  function step(dir) {
    if (!current || !queue.length) return;
    const i = queue.indexOf(current);
    const next = queue[(i + dir + queue.length) % queue.length];
    if (next) play(next);
  }

  function showPlayer() {
    const p = $('#player');
    p.hidden = false;
    p.dataset.cat = current.category;
    $('#pThumb').className = 'p-thumb thumb';
    $('#pThumb').innerHTML = thumbHTML(current);
    $('#pTitle').textContent = current.title;
    $('#pRole').textContent = `${current.category} · ${current.role}`;
  }

  function syncState() {
    const playing = current && !audio.paused;
    document.querySelectorAll('[data-id]').forEach((el) => {
      const isCur = current && el.dataset.id === current.id;
      el.classList.toggle('is-current', !!isCur);
      el.classList.toggle('missing', missing.has(el.dataset.id));
      const btn = el.querySelector('[data-play]');
      if (btn) btn.innerHTML = isCur && playing ? ICON_PAUSE : ICON_PLAY;
    });
    $('#pPlay').innerHTML = playing ? ICON_PAUSE : ICON_PLAY;
    updateProgress();
  }

  function updateProgress() {
    const d = audio.duration;
    const p = current && isFinite(d) && d > 0 ? audio.currentTime / d : 0;
    document.querySelectorAll('.wave').forEach((w) => {
      const v = current && w.dataset.wave === current.id ? p : 0;
      w.style.setProperty('--p', v);
      w.setAttribute('aria-valuenow', Math.round(v * 100));
    });
    $('#pCur').textContent = fmt(audio.currentTime);
    $('#pDur').textContent = fmt(isFinite(d) ? d : current?.duration);
    if (!seeking) $('#pSeek').value = Math.round(p * 1000);
  }

  let toastTimer;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
  }

  audio.addEventListener('timeupdate', updateProgress);
  audio.addEventListener('loadedmetadata', updateProgress);
  audio.addEventListener('play', syncState);
  audio.addEventListener('pause', syncState);
  audio.addEventListener('ended', () => step(1));
  audio.addEventListener('error', () => {
    if (!current) return;
    missing.add(current.id);
    syncState();
    toast(`'${current.title}' 음원을 아직 불러올 수 없습니다.`);
  });

  // ---------- events ----------
  document.addEventListener('click', (e) => {
    const playBtn = e.target.closest('[data-play]');
    if (playBtn) { toggle(find(playBtn.dataset.play), playBtn.dataset.scope); return; }

    const wave = e.target.closest('.wave');
    if (wave) {
      const r = wave.getBoundingClientRect();
      const pos = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      const s = find(wave.dataset.wave);
      const inFeatured = !!wave.closest('#featuredGrid');
      play(s, { pos, list: inFeatured ? samples.filter((x) => x.featured) : null });
      return;
    }

    const cat = e.target.closest('[data-catchip]');
    if (cat) {
      filter.cat = cat.dataset.catchip;
      renderCatChips();
      renderList();
      return;
    }

    const tone = e.target.closest('[data-tone]');
    if (tone) {
      const t = tone.dataset.tone;
      filter.tones.has(t) ? filter.tones.delete(t) : filter.tones.add(t);
      renderToneChips();
      renderList();
      if (tone.closest('.row')) document.getElementById('toneChips').scrollIntoView({ block: 'nearest' });
      return;
    }

    if (e.target.closest('#resetFilter')) {
      filter.cat = '전체';
      filter.tones.clear();
      filter.q = '';
      $('#search').value = '';
      renderCatChips();
      renderToneChips();
      renderList();
    }
  });

  $('#search').addEventListener('input', (e) => { filter.q = e.target.value; renderList(); });

  $('#playReel').addEventListener('click', () => {
    const reel = samples.filter((s) => s.featured);
    if (reel.length) play(reel[0], { list: reel });
  });

  $('#pPlay').addEventListener('click', () => {
    if (!current) return;
    audio.paused ? play(current) : audio.pause();
  });
  $('#pPrev').addEventListener('click', () => {
    if (audio.currentTime > 3) audio.currentTime = 0; else step(-1);
  });
  $('#pNext').addEventListener('click', () => step(1));

  let seeking = false;
  const seekEl = $('#pSeek');
  seekEl.addEventListener('input', () => {
    seeking = true;
    if (isFinite(audio.duration)) $('#pCur').textContent = fmt((seekEl.value / 1000) * audio.duration);
  });
  seekEl.addEventListener('change', () => {
    if (isFinite(audio.duration)) audio.currentTime = (seekEl.value / 1000) * audio.duration;
    seeking = false;
  });

  document.addEventListener('keydown', (e) => {
    if (e.target.closest('input, textarea, button, a') || !current) return;
    if (e.code === 'Space') { e.preventDefault(); audio.paused ? play(current) : audio.pause(); }
    else if (e.key === 'ArrowRight') audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + 5);
    else if (e.key === 'ArrowLeft') audio.currentTime = Math.max(0, audio.currentTime - 5);
  });

  // theme
  const savedTheme = store.get('theme');
  if (savedTheme) document.documentElement.dataset.theme = savedTheme;
  $('#themeBtn').addEventListener('click', () => {
    const root = document.documentElement;
    const isDark = root.dataset.theme
      ? root.dataset.theme === 'dark'
      : matchMedia('(prefers-color-scheme: dark)').matches;
    root.dataset.theme = isDark ? 'light' : 'dark';
    store.set('theme', root.dataset.theme);
  });

  load();
})();
