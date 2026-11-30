/* effects.js — 시각 효과. app.js 를 수정하지 않고 위에 얹는 방식.
 * 동작 줄이기 설정, 터치 기기, 화면 밖일 때는 무거운 효과를 끈다. */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const audio = $('#audio');

  document.documentElement.classList.add('fx-ready');

  // 1. 스크롤 진행 막대
  const bar = document.createElement('div');
  bar.className = 'fx-progress';
  bar.setAttribute('aria-hidden', 'true');
  document.body.append(bar);
  let ticking = false;
  addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      const max = document.documentElement.scrollHeight - innerHeight;
      bar.style.setProperty('--fx-scroll', max > 0 ? (scrollY / max).toFixed(4) : 0);
      ticking = false;
    });
  }, { passive: true });

  // 2. 히어로 음파 배경 (소리가 나면 더 크게 출렁임)
  const hero = $('.hero');
  if (hero && !reduce) {
    const cv = document.createElement('canvas');
    cv.className = 'fx-hero-canvas';
    cv.setAttribute('aria-hidden', 'true');
    hero.prepend(cv);
    const ctx = cv.getContext('2d');
    let w = 0, h = 0, visible = true, energy = 0.25;
    const size = () => {
      const r = cv.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
      w = r.width; h = r.height; cv.width = w * d; cv.height = h * d; ctx.setTransform(d, 0, 0, d, 0, 0);
    };
    size();
    addEventListener('resize', size);
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(hero);
    const lines = [
      { amp: 26, freq: 0.006, speed: 0.0009, color: 'rgba(255,121,79,.55)', width: 1.4 },
      { amp: 18, freq: 0.009, speed: -0.0013, color: 'rgba(255,181,154,.30)', width: 1 },
      { amp: 34, freq: 0.004, speed: 0.0006, color: 'rgba(170,189,146,.22)', width: 1 }
    ];
    const draw = (t) => {
      requestAnimationFrame(draw);
      if (!visible || document.hidden) return;
      const target = audio && !audio.paused ? 1 : 0.25;
      energy += (target - energy) * 0.04;
      ctx.clearRect(0, 0, w, h);
      for (const L of lines) {
        ctx.beginPath();
        ctx.lineWidth = L.width;
        ctx.strokeStyle = L.color;
        for (let x = 0; x <= w; x += 6) {
          const env = Math.sin((x / w) * Math.PI);                       // 가운데가 가장 크게
          const y = h * 0.9 + Math.sin(x * L.freq + t * L.speed) * L.amp * env * (0.6 + energy)
                  + Math.sin(x * L.freq * 2.3 - t * L.speed * 1.7) * L.amp * 0.35 * env * energy;
          x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.stroke();
      }
    };
    requestAnimationFrame(draw);

    // 마우스 따라오는 빛
    if (finePointer) {
      const glow = document.createElement('div');
      glow.className = 'fx-glow';
      glow.setAttribute('aria-hidden', 'true');
      hero.prepend(glow);
      hero.addEventListener('pointermove', (e) => {
        const r = hero.getBoundingClientRect();
        glow.style.setProperty('--fx-x', `${e.clientX - r.left}px`);
        glow.style.setProperty('--fx-y', `${e.clientY - r.top}px`);
      });
    }
  }

  // 3. 기울기 + 빛 반사 (프로필 사진, 대표 카드)
  function tilt(el, max) {
    if (reduce || !finePointer || el.dataset.fxTilt) return;
    el.dataset.fxTilt = '1';
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
      el.classList.add('fx-tilt');
      el.style.setProperty('--fx-ry', `${(px - 0.5) * max}deg`);
      el.style.setProperty('--fx-rx', `${(0.5 - py) * max}deg`);
      el.style.setProperty('--fx-gx', `${px * 100}%`);
      el.style.setProperty('--fx-gy', `${py * 100}%`);
    });
    el.addEventListener('pointerleave', () => {
      el.classList.remove('fx-tilt');
      el.style.removeProperty('--fx-rx');
      el.style.removeProperty('--fx-ry');
    });
  }
  const portrait = $('.portrait');
  if (portrait) {
    const glare = document.createElement('span');
    glare.className = 'fx-glare';
    glare.setAttribute('aria-hidden', 'true');
    portrait.append(glare);
    tilt(portrait, 8);
  }

  // 4. 스크롤 등장
  const io = reduce ? null : new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('fx-in'); io.unobserve(e.target); }
  }, { rootMargin: '0px 0px -8% 0px' });
  function reveal(nodes, step = 0.06) {
    if (!io) return;
    nodes.forEach((n, i) => {
      if (n.dataset.fxReveal) return;
      // 이미 화면 위쪽(지나온 곳)에 있으면 바로 보이게
      if (n.getBoundingClientRect().bottom < 0) return;
      n.dataset.fxReveal = '1';
      n.classList.add('fx-reveal');
      n.style.setProperty('--fx-delay', `${Math.min(i, 8) * step}s`);
      io.observe(n);
    });
  }
  reveal($$('.section-head, .credits-band .wrap, .about > *, .english-profile > *, .booking-layout > *, .contact .wrap > *, .accessibility-work'), 0.08);

  // 5. 버튼 물결
  document.addEventListener('pointerdown', (e) => {
    if (reduce) return;
    const b = e.target.closest('.primary, .secondary, .row-play, .round-play, .filter, .toggle, .growth-cta');
    if (!b) return;
    const r = b.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2.2;
    b.classList.add('fx-ripple-host');
    const s = document.createElement('span');
    s.className = 'fx-ripple';
    s.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left}px;top:${e.clientY - r.top}px`;
    b.append(s);
    setTimeout(() => s.remove(), 650);
  });

  // 6. 자석 버튼 (마우스 쪽으로 살짝 끌림)
  if (!reduce && finePointer) {
    $$('.hero .primary, .booking .primary').forEach((b) => {
      b.classList.add('fx-magnet');
      b.addEventListener('pointermove', (e) => {
        const r = b.getBoundingClientRect();
        b.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.18}px,${(e.clientY - r.top - r.height / 2) * 0.25}px)`;
      });
      b.addEventListener('pointerleave', () => { b.style.transform = ''; });
    });
  }

  // 7. 목록·카드가 다시 그려질 때마다 효과 다시 붙이기
  const EQ = '<span class="fx-eq" aria-hidden="true"><i></i><i></i><i></i><i></i></span>';
  function decorate() {
    $$('.row-title').forEach((t) => { if (!t.querySelector('.fx-eq')) t.insertAdjacentHTML('beforeend', EQ); });
    reveal($$('.sample-group > h3, .row, .group-more'), 0.03);
    reveal($$('.feature-card, .acting-card, .acting [class*="card"]'), 0.1);
    $$('.feature-card').forEach((c) => tilt(c, 10));
    syncPlaying();
  }
  let pending = false;
  new MutationObserver(() => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => { pending = false; decorate(); });
  }).observe(document.body, { childList: true, subtree: true });
  decorate();

  // 8. 재생 상태 → 이퀄라이저·플레이어 파형 춤
  function syncPlaying() {
    const live = audio && !audio.paused;
    $$('.row.active').forEach((r) => r.classList.toggle('fx-playing', live));
    $('#player')?.classList.toggle('fx-live', live);
  }
  if (audio) {
    audio.addEventListener('play', syncPlaying);
    audio.addEventListener('pause', syncPlaying);
    audio.addEventListener('ended', syncPlaying);
  }
  if (audio && !reduce) {
    let base = null, frame = 0;
    const dance = () => {
      requestAnimationFrame(dance);
      if (audio.paused || document.hidden) { if (base) restore(); return; }
      const bars = $$('#player-wave i');
      if (!bars.length) return;
      if (!base || base.length !== bars.length || base.src !== audio.src) {
        base = bars.map((b) => parseFloat(b.style.height) || 6);
        base.src = audio.src;
      }
      if (++frame % 3) return;                                   // 20fps면 충분
      const pct = audio.duration ? audio.currentTime / audio.duration : 0;
      const head = Math.floor(pct * bars.length);
      const t = audio.currentTime;
      bars.forEach((b, i) => {
        const near = Math.max(0, 1 - Math.abs(i - head) / 6);    // 재생 위치 근처가 크게 춤춤
        const wobble = 1 + near * (0.35 + 0.35 * Math.sin(t * 14 + i * 1.7));
        b.style.height = `${Math.min(26, base[i] * wobble)}px`;
        b.classList.toggle('fx-head', i === head);
      });
    };
    const restore = () => {
      $$('#player-wave i').forEach((b, i) => { if (base[i]) b.style.height = `${base[i]}px`; b.classList.remove('fx-head'); });
      base = null;
    };
    requestAnimationFrame(dance);
  }
})();
