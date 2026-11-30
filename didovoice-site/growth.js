/* growth.js — 방문 → 체류 → 재방문 → 섭외 로 이어지게 하는 보조 기능
 * app.js 의 전역(current, samples, play, render)을 읽기만 하고, 기존 코드는 건드리지 않는다.
 * 1) 플레이어에 "이 목소리로 의뢰" 버튼 → 의뢰 양식에 들은 샘플 자동 입력
 * 2) 샘플 공유 링크(?s=샘플id) 복사 + 그 링크로 들어오면 해당 샘플로 안내
 * 3) 재방문자에게 "지난번 들으신 샘플" 이어듣기
 * 4) 서로 다른 샘플 3개를 들으면 한 번만 의뢰 안내
 * 5) GA4(gtag)가 설치되면 재생·공유·의뢰 이벤트 자동 전송
 */
(() => {
  'use strict';
  const STORE = 'didovoice:history';
  const NUDGE = 'didovoice:nudged';
  const $ = (s) => document.querySelector(s);

  const TEXT = {
    ko: { cta: '이 목소리로 의뢰', share: '링크 복사', copied: '이 샘플 링크를 복사했습니다', ref: '참고 샘플', welcome: '다시 오셨네요. 지난번 들으신 샘플', resume: '이어 듣기', dismiss: '닫기', nudge: '마음에 드는 톤이 있으셨나요? 들으신 샘플로 바로 견적을 요청해 보세요.', nudgeBtn: '견적 요청', shared: '공유받은 샘플', play: '재생' },
    en: { cta: 'Book this voice', share: 'Copy link', copied: 'Sample link copied', ref: 'Reference samples', welcome: 'Welcome back. Last time you listened to', resume: 'Resume', dismiss: 'Close', nudge: 'Found the tone you need? Request a quote with the samples you heard.', nudgeBtn: 'Get a quote', shared: 'Shared sample', play: 'Play' },
    ja: { cta: 'この声で依頼', share: 'リンクをコピー', copied: 'サンプルのリンクをコピーしました', ref: '参考サンプル', welcome: 'おかえりなさい。前回お聴きのサンプル', resume: '続きを聴く', dismiss: '閉じる', nudge: 'イメージに合う声は見つかりましたか？聴いたサンプルでそのまま見積もりを依頼できます。', nudgeBtn: '見積もり依頼', shared: '共有されたサンプル', play: '再生' }
  };
  const t = (k) => (TEXT[document.documentElement.lang] || (document.documentElement.lang === 'ko' ? TEXT.ko : TEXT.en))[k];

  const store = {
    get() { try { return JSON.parse(localStorage.getItem(STORE)) || []; } catch { return []; } },
    set(v) { try { localStorage.setItem(STORE, JSON.stringify(v.slice(0, 12))); } catch { /* private mode */ } },
    flag(k) { try { return localStorage.getItem(k); } catch { return '1'; } },
    mark(k) { try { localStorage.setItem(k, '1'); } catch { /* ignore */ } }
  };

  const track = (name, params = {}) => {
    if (typeof window.gtag === 'function') window.gtag('event', name, params);
  };
  const cur = () => { try { return current; } catch { return null; } };          // app.js 전역
  const list = () => { try { return samples; } catch { return []; } };
  const byId = (id) => list().find((s) => s.id === id);
  const label = (s) => {
    let title = s.title, role = s.role;
    try { title = titleIn(s) || title; } catch { /* app.js 없음 */ }
    try { role = (typeof roleIn === 'function' ? roleIn(s) : descriptorIn(s.role)) || role; } catch { /* ignore */ }
    return [title, role].filter(Boolean).join(' · ');
  };

  function toast(msg) {
    const el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('visible');
    setTimeout(() => el.classList.remove('visible'), 2600);
  }

  // ---------- 1) 의뢰 양식 자동 입력 ----------
  const TYPE = {
    '게임': 'character', '애니메이션·특촬': 'character', '캐릭터 연기': 'character',
    '광고': 'commercial', '방송 스팟': 'commercial', '홈쇼핑·인포머셜': 'commercial',
    '내레이션': 'narration', '화면해설': 'narration', 'ARS': 'narration'
  };
  let heard = [];   // 이번 방문에서 들은 샘플 id (중복 없이)

  function prefillBooking(source) {
    const form = $('#booking-form');
    if (!form) return;
    const refs = (heard.length ? heard : [cur()?.id]).map(byId).filter(Boolean).slice(0, 5);
    const details = form.elements.details;
    if (details && refs.length) {
      const block = `${t('ref')}:\n` + refs.map((s) => `- ${label(s)}`).join('\n');
      const old = details.value.replace(new RegExp(`^${t('ref')}:\\n(- .*\\n?)+\\n?`), '');
      details.value = `${block}\n\n${old}`.trimEnd() + '\n';
    }
    const type = form.elements.type;
    const main = refs[0] && TYPE[refs[0].category];
    if (type && main && !type.value) type.value = main;
    $('#booking').scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(() => (form.elements.project?.value ? details : form.elements.project)?.focus({ preventScroll: true }), 500);
    track('booking_intent', { source, sample_id: refs[0]?.id || '', samples_heard: heard.length });
  }

  // ---------- 2) 공유 링크 ----------
  async function shareCurrent() {
    const s = cur();
    if (!s) return;
    const url = new URL(location.origin + location.pathname);
    url.searchParams.set('s', s.id);
    const lang = new URLSearchParams(location.search).get('lang');
    if (lang) url.searchParams.set('lang', lang);
    try {
      if (navigator.share && matchMedia('(pointer:coarse)').matches) {
        await navigator.share({ title: `김디도 성우 · ${label(s)}`, url: url.href });
      } else {
        await navigator.clipboard.writeText(url.href);
        toast(t('copied'));
      }
      track('share_sample', { sample_id: s.id });
    } catch { /* 사용자가 공유 취소 */ }
  }

  function addPlayerButtons() {
    const extra = $('.player-extra');
    if (!extra || $('#growth-cta')) return;
    const share = document.createElement('button');
    share.id = 'growth-share';
    share.type = 'button';
    share.className = 'growth-share';
    share.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/></svg>';
    share.addEventListener('click', shareCurrent);
    const cta = document.createElement('button');
    cta.id = 'growth-cta';
    cta.type = 'button';
    cta.className = 'growth-cta';
    cta.addEventListener('click', () => prefillBooking('player'));
    extra.prepend(cta, share);
    relabel();
  }
  function relabel() {
    const cta = $('#growth-cta'), share = $('#growth-share');
    if (cta) cta.textContent = t('cta');
    if (share) { share.setAttribute('aria-label', t('share')); share.title = t('share'); }
  }

  // ---------- 3) 재방문 이어듣기 / 공유 링크 안내 ----------
  function banner(prefix, s, kind) {
    const lib = $('#samples');
    if (!lib || $('#growth-banner')) return;
    const box = document.createElement('div');
    box.id = 'growth-banner';
    box.className = 'growth-banner';
    box.innerHTML = `<span></span><button type="button" class="primary growth-resume"></button><button type="button" class="growth-dismiss" aria-label=""></button>`;
    box.querySelector('span').textContent = `${prefix}: ${label(s)}`;
    box.querySelector('.growth-resume').textContent = kind === 'shared' ? `▶ ${t('play')}` : `▶ ${t('resume')}`;
    box.querySelector('.growth-dismiss').textContent = '✕';
    box.querySelector('.growth-dismiss').setAttribute('aria-label', t('dismiss'));
    box.querySelector('.growth-resume').addEventListener('click', () => {
      play(s.id, list());
      box.remove();
      track(kind === 'shared' ? 'open_shared_sample' : 'resume_sample', { sample_id: s.id });
    });
    box.querySelector('.growth-dismiss').addEventListener('click', () => box.remove());
    lib.prepend(box);
  }

  function onCatalogReady() {
    addPlayerButtons();
    const shared = byId(new URLSearchParams(location.search).get('s'));
    if (shared) {
      banner(t('shared'), shared, 'shared');
      setTimeout(() => $('#samples').scrollIntoView({ behavior: 'smooth' }), 300);
      return;
    }
    const last = store.get().map(byId).find(Boolean);
    if (last) banner(t('welcome'), last, 'return');
  }

  // ---------- 4) 들은 기록 + 의뢰 안내 ----------
  function onPlay() {
    const s = cur();
    if (!s) return;
    if (!heard.includes(s.id)) heard.push(s.id);
    store.set([s.id, ...store.get().filter((id) => id !== s.id)]);
    track('play_sample', { sample_id: s.id, category: s.category });
    if (heard.length === 3 && !store.flag(NUDGE)) {
      store.mark(NUDGE);
      const el = $('#toast');
      if (el) {
        el.innerHTML = '';
        const msg = document.createElement('span');
        msg.textContent = t('nudge') + ' ';
        const go = document.createElement('button');
        go.type = 'button';
        go.className = 'growth-toast-btn';
        go.textContent = t('nudgeBtn') + ' →';
        go.addEventListener('click', () => { el.classList.remove('visible'); prefillBooking('nudge'); });
        el.append(msg, go);
        el.classList.add('visible', 'growth-toast');
        setTimeout(() => el.classList.remove('visible', 'growth-toast'), 9000);
      }
    }
  }

  // ---------- 5) 의뢰 제출 추적 ----------
  function watchBooking() {
    const form = $('#booking-form');
    if (!form) return;
    form.addEventListener('submit', () => track('booking_submit', { samples_heard: heard.length }), true);
    form.querySelectorAll('button').forEach((b) =>
      b.addEventListener('click', () => track('booking_action', { action: b.id || b.textContent.trim().slice(0, 20) })));
  }

  // ---------- 시작 ----------
  document.getElementById('audio')?.addEventListener('play', onPlay);
  document.getElementById('site-language')?.addEventListener('change', () => setTimeout(relabel, 0));
  watchBooking();
  let tries = 0;
  const wait = setInterval(() => {
    if (list().length || ++tries > 50) { clearInterval(wait); if (list().length) onCatalogReady(); }
  }, 100);
})();
