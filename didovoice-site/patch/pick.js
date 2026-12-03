/* pick.js — /pick/?s=id1,id2&m=메모 : PD가 고른 샘플만 보여주는 검토용 페이지 */
(async () => {
  const q = new URLSearchParams(location.search);
  const lang = ['en', 'ja'].includes(q.get('lang')) ? q.get('lang') : 'ko';
  const L = {
    ko: { t: '캐스팅 후보 샘플', n: n => `캐스팅 후보 ${n}개`, sub: '김디도 · 대원방송 공채 2기', memo: '보낸 분의 메모', all: '▶ 전체 이어 듣기', stop: '■ 멈추기', book: '이 후보로 견적 요청', now: '재생 중', detail: '사이트에서 보기', empty: '선택된 샘플을 찾지 못했습니다. 링크가 잘렸을 수 있어요.', more: '다른 샘플 더 듣기', lead: '검토용으로 고른 음성 샘플입니다. 순서대로 들어보시고, 마음에 드는 샘플로 바로 견적을 요청할 수 있습니다.' },
    en: { t: 'Casting shortlist', n: n => `Casting shortlist · ${n}`, sub: 'Titus Kim · Korean voice actor', memo: 'Note from the sender', all: '▶ Play all', stop: '■ Stop', book: 'Request a quote', now: 'Now playing', detail: 'View on site', empty: 'No samples found. The link may be incomplete.', more: 'More samples', lead: 'Voice samples selected for your review. Play them in order and request a quote from here.' },
    ja: { t: 'キャスティング候補', n: n => `キャスティング候補 ${n}件`, sub: 'キム・ディド · Titus Kim', memo: '送信者からのメモ', all: '▶ 続けて再生', stop: '■ 停止', book: 'この候補で見積もり依頼', now: '再生中', detail: 'サイトで見る', empty: 'サンプルが見つかりません。リンクが途中で切れている可能性があります。', more: 'ほかのサンプル', lead: 'ご検討用に選んだ音声サンプルです。順番に聴いて、そのまま見積もりを依頼できます。' }
  }[lang];
  document.documentElement.lang = lang;
  const $ = id => document.getElementById(id);
  const ids = [...new Set((q.get('s') || q.get('listen') || '').split(','))].filter(Boolean).slice(0, 5);
  const memo = (q.get('m') || '').trim().slice(0, 120);
  $('pk-sub').textContent = L.sub; $('pk-lead').textContent = L.lead; $('pk-all').textContent = L.all; $('pk-book').textContent = L.book;
  $('pk-more2').textContent = L.more;
  if (memo) { const m = $('pk-memo'); m.hidden = false; m.innerHTML = '<span></span><p></p>'; m.firstChild.textContent = L.memo; m.lastChild.textContent = memo; }

  let list = [];
  try {
    const all = await (await fetch('/samples.json')).json();
    list = ids.map(id => all.find(s => s.id === id && s.src)).filter(Boolean);
  } catch {}
  const fmt = t => { t = Math.round(+t || 0); return t ? `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}` : ''; };
  const ol = $('pk-list'); ol.innerHTML = '';
  if (!list.length) {
    ol.innerHTML = `<li></li>`; ol.firstChild.textContent = L.empty;
    $('pk-all').hidden = true; $('pk-book').href = '/casting/';
    $('pk-title').firstChild.textContent = L.t;
    return;
  }
  const head = L.n(list.length);
  $('pk-title').firstChild.textContent = head;
  document.title = `${head} · ${lang === 'ko' ? '김디도 성우' : 'Titus Kim'}`;
  const book = new URL('/', location.origin); book.searchParams.set('listen', list.map(s => s.id).join(',')); book.hash = 'booking';
  $('pk-book').href = lang === 'ko' ? book.pathname + book.search + book.hash
    : `mailto:cjhunters@naver.com?subject=${encodeURIComponent('Korean voice-over inquiry')}&body=${encodeURIComponent(list.map((s, i) => `${i + 1}. ${s.title}${s.role ? ' · ' + s.role : ''}`).join('\n') + '\n' + location.href)}`;

  const sh = document.createElement('a');
  sh.href = '/sheet/?s=' + list.map(s => encodeURIComponent(s.id)).join(',') + (memo ? '&m=' + encodeURIComponent(memo) : '');
  sh.textContent = lang === 'ko' ? '인쇄용 캐스팅 시트' : lang === 'ja' ? '印刷用キャスティングシート' : 'Printable casting sheet';
  $('pk-book').after(sh);
  list.forEach((s, i) => {
    const li = document.createElement('li');
    li.className = 'voice-related pick-item';
    const tags = (s.tags || []).filter(t => !['Instagram', '캐릭터 연기'].includes(t)).slice(0, 3);
    li.innerHTML = `<h2><span class="pick-no">${i + 1}</span> <span class="pk-name"></span></h2>
      <p class="pick-meta"><span class="pk-role"></span> <span class="casting-duration">${fmt(s.duration)}</span></p>
      <p class="pick-tags"></p><audio controls preload="none"></audio>
      <div class="voice-actions"><a class="pk-detail"></a></div>`;
    li.querySelector('.pk-name').textContent = s.title;
    li.querySelector('.pk-role').textContent = s.role || s.category || '';
    li.querySelector('.pick-tags').textContent = tags.map(t => '#' + t).join(' ');
    const a = li.querySelector('audio'); a.src = '/' + s.src.replace(/^\//, ''); a.setAttribute('aria-label', `${i + 1}. ${s.title}`);
    const d = li.querySelector('.pk-detail'); d.href = `/?sample=${encodeURIComponent(s.id)}#samples`; d.textContent = L.detail;
    ol.append(li);
  });

  const audios = [...ol.querySelectorAll('audio')];
  let chain = false;
  const say = t => { $('pk-live').textContent = t; };
  audios.forEach((a, i) => {
    a.addEventListener('play', () => {
      audios.forEach(o => { if (o !== a) o.pause(); });
      ol.querySelectorAll('.pick-item').forEach((li, j) => li.classList.toggle('is-playing', j === i));
      say(`${L.now}: ${i + 1}. ${list[i].title}`);
    });
    a.addEventListener('ended', () => {
      if (chain && audios[i + 1]) { audios[i + 1].closest('li').scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); audios[i + 1].play(); }
      else { chain = false; $('pk-all').textContent = L.all; }
    });
  });
  $('pk-all').addEventListener('click', () => {
    if (chain) { chain = false; audios.forEach(a => a.pause()); $('pk-all').textContent = L.all; return; }
    chain = true; $('pk-all').textContent = L.stop;
    const start = audios.find(a => !a.ended && a.currentTime > 0 && a.currentTime < (a.duration || 1e9)) || audios[0];
    start.play();
  });
  if (lang !== 'ko') { $('pk-more').textContent = lang === 'en' ? 'English' : '日本語'; $('pk-more').href = `/${lang}/`; $('pk-more2').href = `/${lang}/`; }
})();
