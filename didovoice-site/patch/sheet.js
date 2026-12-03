/* sheet.js — 인쇄용 캐스팅 시트 (/sheet/?s=id,id&m=메모). 샘플마다 QR(→ 그 샘플만 담긴 /pick/), 전체 QR(→ /pick/ 전체). */
import qrcode from '/vendor/qrcode-2.0.4.mjs';
const SITE = 'https://didovoice.com';
const q = new URLSearchParams(location.search);
let ids = [...new Set((q.get('s') || '').split(','))].filter(Boolean).slice(0, 5);
if (!ids.length) { try { ids = (localStorage.getItem('didovoice-listening-list') || '').split(',').filter(Boolean).slice(0, 5); } catch {} }
const memo = (q.get('m') || '').slice(0, 140);
const $ = id => document.getElementById(id);
const svg = (url, cell) => { const c = qrcode(0, 'M'); c.addData(url); c.make(); return c.createSvgTag({ cellSize: cell, margin: 0, scalable: true, alt: '' }); };
const fmt = t => { t = Math.round(+t || 0); return t ? `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}` : ''; };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
$('sh-date').textContent = '· ' + new Date().toLocaleDateString('ko-KR');
if (memo) { $('sh-memo').hidden = false; $('sh-memo').textContent = memo; }
$('sh-print').addEventListener('click', () => window.print());

let all = [];
try { all = await (await fetch('/samples.json')).json(); } catch {}
const list = ids.map(id => all.find(s => s.id === id && s.src)).filter(Boolean);
const ol = $('sh-list');
if (!list.length) {
  ol.innerHTML = '<li class="sheet-empty">고른 샘플이 없습니다. <a href="/casting/">섭외 페이지</a>에서 "모아 듣기에 담기"로 최대 5개를 고른 뒤 다시 열어 주세요.</li>';
  $('sh-print').disabled = true;
} else {
  const allUrl = `${SITE}/pick/?s=${list.map(s => encodeURIComponent(s.id)).join(',')}` + (memo ? '&m=' + encodeURIComponent(memo) : '');
  $('sh-qr-all').innerHTML = svg(allUrl, 4);
  $('sh-qr-all').setAttribute('role', 'img'); $('sh-qr-all').setAttribute('aria-label', '전체 후보 듣기 QR 코드: ' + allUrl);
  $('sh-back').href = allUrl.replace(SITE, '');
  ol.innerHTML = list.map((s, i) => {
    const url = `${SITE}/pick/?s=${encodeURIComponent(s.id)}`;
    const tags = (s.tags || []).filter(t => !['Instagram', '캐릭터 연기'].includes(t)).slice(0, 4);
    const img = s.brandImage || s.actingImage || s.image;
    return `<li class="sheet-item">
      ${img ? `<img class="sheet-img" src="/${esc(img.replace(/^\//, ''))}" alt="">` : '<span class="sheet-img"></span>'}
      <div class="sheet-txt"><span class="sheet-no">${i + 1}</span><h2>${esc(s.title)}</h2>
       <p>${esc([s.role, s.category].filter(Boolean).join(' · '))} · ${fmt(s.duration)}</p>
       ${tags.length ? `<p class="sheet-tags">${tags.map(t => '#' + esc(t)).join(' ')}</p>` : ''}
       <p class="sheet-url">${esc(url.replace('https://', ''))}</p></div>
      <div class="sheet-qr" role="img" aria-label="${esc(i + 1 + '번 ' + s.title + ' 듣기 QR 코드')}">${svg(url, 3)}</div></li>`;
  }).join('');
}
