/* a11y.js — 접근성 보조 (기존 코드를 바꾸지 않고 얹음)
   1) 재생이 시작되면 "재생 중: 작품 · 배역"을 화면낭독기에 알리고, 재생/일시정지 버튼 이름에 제목을 붙인다.
   2) 좁은 화면에서 하단 플레이어가 재생 중인 항목을 가리면 항목이 보이도록 스크롤한다.
   3) 첫 화면 미리보기의 불필요한 실시간 알림을 끈다(재생 정보와 헷갈림 방지). */
(() => {
  const $ = (s) => document.querySelector(s);
  const audio = $('#audio');
  if (!audio) return;
  const live = document.createElement('p');
  live.className = 'a11y-live';
  live.setAttribute('aria-live', 'polite');
  live.setAttribute('role', 'status');
  document.body.append(live);
  const nowText = () => [$('#now-title')?.textContent, $('#now-role')?.textContent].filter(Boolean).join(' · ').trim();
  let last = '';
  function announce(kind) {
    const t = nowText();
    if (!t) return;
    const msg = (kind === 'pause' ? '일시정지: ' : '재생 중: ') + t;
    if (msg === last) return;
    last = msg; live.textContent = msg;
    labelToggle();
  }
  // 재생/일시정지 버튼 이름에 제목을 붙인다 (사이트 코드가 이름을 바꿀 때마다 다시 붙임)
  const tg = $('#toggle');
  function labelToggle() {
    const t = $('#now-title')?.textContent?.trim();
    const cur = tg?.getAttribute('aria-label') || '';
    if (tg && t && !cur.includes(t)) tg.setAttribute('aria-label', cur + ' · ' + t);
  }
  if (tg) new MutationObserver(labelToggle).observe(tg, { attributes: true, attributeFilter: ['aria-label'] });
  function keepVisible() {
    const pl = $('#player'), row = document.querySelector('.row.active');
    if (!pl || pl.hidden || !row) return;
    const top = pl.getBoundingClientRect().top, r = row.getBoundingClientRect();
    if (r.bottom <= top - 8) return;
    // 항목 전체가 들어가면 전체를, 안 들어가면 제목·버튼이 있는 윗부분이 보이게
    const room = top - 8, by = r.height <= room ? r.bottom - room : r.top - 12;
    window.scrollBy({ top: by, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  audio.addEventListener('play', () => { announce('play'); setTimeout(keepVisible, 250); });
  audio.addEventListener('pause', () => { if (!audio.ended) announce('pause'); });
  const hp = document.querySelector('.home-preview [aria-live]');
  if (hp) hp.removeAttribute('aria-live');
})();
