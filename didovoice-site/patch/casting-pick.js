/* casting-pick.js — 섭외 페이지에서 샘플을 골라(최대 5개) 감독·클라이언트에게 보낼 공유 페이지(/pick/) 링크를 만든다.
   홈의 '모아 듣기'와 같은 저장소(localStorage didovoice-listening-list)를 써서 홈에서 담은 것도 이어진다. */
(() => {
  const KEY = 'didovoice-listening-list', MAX = 5, SITE = 'https://didovoice.com';
  const sections = [...document.querySelectorAll('.casting-demos > section, .casting-demos section.voice-related')];
  if (!sections.length) return;
  const T = document.documentElement.lang === 'en'
    ? { pick: 'Add to shortlist', picked: 'In shortlist ✓', bar: 'Shortlist', make: 'Share with director / client', memo: 'Note for the recipient (optional)', memoPh: 'e.g. 30s TV spot – options A/B', copyMsg: 'Copy message', copyLink: 'Copy link only', app: 'Send via app', mail: 'Email', preview: 'Preview', sheet: 'Printable sheet', clear: 'Clear', copied: 'Copied', limit: 'Up to 5 samples.', head: 'Titus Kim · Korean voice samples', count: n => `Titus Kim · Korean voice shortlist (${n})`, close: 'Close' }
    : document.documentElement.lang === 'ja'
    ? { pick: '候補に追加', picked: '候補に追加済み ✓', bar: '候補リスト', make: '監督・クライアントに共有', memo: '受け取る方へのメモ（任意）', memoPh: '例：30秒CM A/B案', copyMsg: 'メッセージをコピー', copyLink: 'リンクのみコピー', app: 'アプリで送る', mail: 'メール', preview: 'プレビュー', sheet: '印刷用シート', clear: '空にする', copied: 'コピーしました', limit: '最大5件まで追加できます。', head: 'キム・ディド（Titus Kim）音声サンプル', count: n => `キム・ディド 音声候補 ${n}件`, close: '閉じる' }
    : { pick: '모아 듣기에 담기', picked: '담음 ✓', bar: '모아 듣기', make: '감독·클라이언트에게 공유', memo: '받는 분께 남길 메모 (선택)', memoPh: '예: 30초 TVCM 후보 A/B', copyMsg: '메시지 복사', copyLink: '링크만 복사', app: '앱으로 보내기', mail: '메일로 보내기', preview: '미리보기', sheet: '인쇄용 시트', clear: '비우기', copied: '복사했습니다', limit: '최대 5개까지 담을 수 있습니다.', head: '김디도 성우 캐스팅 후보', count: n => `김디도 성우 캐스팅 후보 ${n}개`, close: '닫기' };

  const load = () => { try { return (localStorage.getItem(KEY) || '').split(',').filter(Boolean).slice(0, MAX); } catch { return []; } };
  const save = ids => { try { localStorage.setItem(KEY, ids.join(',')); } catch {} };
  let ids = load();
  const names = {};
  let catalog = null;

  // 각 샘플에 담기 버튼
  sections.forEach(sec => {
    const ref = sec.querySelector('a[href*="reference="]');
    const id = sec.dataset.sampleId || (ref && new URL(ref.href, SITE).searchParams.get('reference'));
    if (!id || !sec.querySelector('audio')) return;
    const label = sec.querySelector('p[id]');
    names[id] = (label ? label.firstChild.textContent : sec.querySelector('h2')?.textContent || id).trim();
    const dur = sec.querySelector('.casting-duration')?.textContent.trim();
    if (dur) names[id] += ` (${dur})`;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'pick-toggle'; b.dataset.pick = id;
    const actions = sec.querySelector('.voice-actions') || sec;
    actions.prepend(b);
  });

  // 아래 고정 바
  const bar = document.createElement('section');
  bar.className = 'pick-bar'; bar.setAttribute('aria-label', T.bar); bar.hidden = true;
  bar.innerHTML = `<div class="pick-bar-row"><strong class="pick-count"></strong><ol class="pick-names"></ol>
    <button type="button" class="pick-open" aria-expanded="false" aria-controls="pick-panel">${T.make}</button></div>
    <div id="pick-panel" class="pick-panel" hidden>
     <label for="pick-memo">${T.memo}</label><input id="pick-memo" maxlength="120" placeholder="${T.memoPh}" autocomplete="off">
     <div class="pick-actions">
      <button type="button" data-act="msg">${T.copyMsg}</button><button type="button" data-act="link">${T.copyLink}</button>
      ${navigator.share ? `<button type="button" data-act="app">${T.app}</button>` : ''}
      <a data-act="mail" href="#">${T.mail}</a><a data-act="preview" href="#" target="_blank" rel="noopener">${T.preview}</a><a data-act="sheet" href="#" target="_blank" rel="noopener">${T.sheet}</a>
      <button type="button" data-act="clear" class="pick-clear">${T.clear}</button>
     </div></div>
    <p class="pick-live" role="status" aria-live="polite"></p>`;
  document.body.append(bar);
  const $ = s => bar.querySelector(s);

  const url = () => {
    // 메신저에 붙여도 읽기 쉽게 쉼표는 그대로 둠 (?s=posco,adidas)
    const m = $('#pick-memo').value.trim(), lang = document.documentElement.lang;
    return SITE + '/pick/?s=' + ids.map(encodeURIComponent).join(',') + (m ? '&m=' + encodeURIComponent(m) : '') + (lang !== 'ko' ? '&lang=' + lang : '');
  };
  const message = () => {
    const m = $('#pick-memo').value.trim();
    return [T.count(ids.length), ...ids.map((id, i) => `${i + 1}. ${names[id] || id}`), m ? `— ${m}` : '', url()].filter(Boolean).join('\n');
  };
  const say = t => { const l = $('.pick-live'); l.textContent = ''; setTimeout(() => { l.textContent = t; }, 30); };
  const copy = async t => { try { await navigator.clipboard.writeText(t); say(T.copied); } catch { window.prompt(T.copyLink, t); } };

  async function fillNames() {
    if (ids.every(id => names[id]) || catalog) return;
    try {
      catalog = await (await fetch('/samples.json')).json();
      catalog.forEach(s => { if (ids.includes(s.id) && !names[s.id]) names[s.id] = [s.title, s.role].filter(Boolean).join(' · '); });
      render();
    } catch {}
  }

  function render() {
    document.querySelectorAll('[data-pick]').forEach(b => {
      const on = ids.includes(b.dataset.pick);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.textContent = on ? T.picked : '+ ' + T.pick;
    });
    bar.hidden = !ids.length;
    document.body.classList.toggle('has-pick-bar', !!ids.length);
    $('.pick-count').textContent = `${T.bar} ${ids.length}/${MAX}`;
    $('.pick-names').innerHTML = '';
    ids.forEach(id => { const li = document.createElement('li'); li.textContent = names[id] || '…'; $('.pick-names').append(li); });
    $('[data-act="mail"]').href = 'mailto:?subject=' + encodeURIComponent(`${T.head} ${ids.length}`) + '&body=' + encodeURIComponent(message());
    $('[data-act="preview"]').href = url();
    $('[data-act="sheet"]').href = url().replace('/pick/', '/sheet/');
    fillNames();
  }

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-pick]');
    if (!b) return;
    const id = b.dataset.pick;
    if (ids.includes(id)) ids = ids.filter(x => x !== id);
    else if (ids.length < MAX) ids.push(id);
    else { say(T.limit); return; }
    save(ids); render(); say(`${T.bar} ${ids.length}/${MAX}`);
  });
  $('.pick-open').addEventListener('click', e => {
    const open = $('#pick-panel').hidden;
    $('#pick-panel').hidden = !open; e.currentTarget.setAttribute('aria-expanded', String(open));
    if (open) $('#pick-memo').focus();
  });
  $('#pick-memo').addEventListener('input', render);
  bar.addEventListener('click', async e => {
    const a = e.target.closest('[data-act]');
    if (!a) return;
    const act = a.dataset.act;
    if (act === 'msg') copy(message());
    if (act === 'link') copy(url());
    if (act === 'app') { try { await navigator.share({ title: T.head, text: message().split('\n').slice(0, -1).join('\n'), url: url() }); } catch {} }
    if (act === 'clear') { ids = []; save(ids); render(); }
  });
  window.addEventListener('storage', e => { if (e.key === KEY) { ids = load(); render(); } });
  render();
})();
