/* audition-booking.js — 홈 의뢰 양식 미리 채우기
   ?audition=<문장>:<테이크>&note=...  한 줄 오디션 선택
   ?script=1                           대본 계산기 결과(sessionStorage)
   ?brief=commercial|other             app.js 가 character·narration 만 고르므로 나머지 작업 유형도 선택 */
(async () => {
  const q = new URLSearchParams(location.search);
  const parts = [];
  const sel = q.get('audition');
  if (sel) {
    const [lineId, key] = sel.split(':');
    try {
      const data = await (await fetch('/auditions.json')).json();
      const line = data.lines.find(l => l.id === lineId);
      const take = line && line.takes.find(t => t.key === key && t.src);
      if (take) {
        const n = line.takes.filter(t => t.src).indexOf(take) + 1;
        const note = (q.get('note') || '').slice(0, 140);
        parts.push({ mark: '[한 줄 오디션]', text: [`[한 줄 오디션] “${line.line}”`, `원하는 톤: ${n}번 · ${take.label} (https://didovoice.com/${take.src})`, note ? `톤 메모: ${note}` : ''].filter(Boolean).join('\n') });
      }
    } catch {}
  }
  if (q.get('script') === '1') {
    try { const s = sessionStorage.getItem('didovoice-script-brief'); if (s) parts.push({ mark: '[대본 계산]', text: s }); } catch {}
  }
  const brief = q.get('brief');
  if (!parts.length && !['commercial', 'other'].includes(brief)) return;
  let tries = 0;
  const timer = setInterval(() => {
    const ta = document.querySelector('#booking textarea[name="details"]');
    const type = document.querySelector('#booking select[name="type"]');
    if (!ta && ++tries < 20) return;
    clearInterval(timer);
    if (!ta) return;
    if (type && !type.value && ['commercial', 'other'].includes(brief)) { type.value = brief; type.dispatchEvent(new Event('change', { bubbles: true })); }
    let add = parts.filter(p => !ta.value.includes(p.mark)).map(p => p.text).join('\n\n');
    if (add) {
      add = (add + '\n\n' + ta.value).slice(0, Number(ta.maxLength) > 0 ? ta.maxLength : 1200);
      ta.value = add; ta.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }, 250);
})();
