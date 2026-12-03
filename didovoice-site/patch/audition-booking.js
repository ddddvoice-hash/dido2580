/* audition-booking.js — 홈 의뢰 양식에 한 줄 오디션 선택(문장·테이크·톤 메모)을 미리 적어 둔다. ?audition=<line>:<take>&note=... */
(async () => {
  const q = new URLSearchParams(location.search);
  const sel = q.get('audition');
  if (!sel) return;
  const [lineId, key] = sel.split(':');
  let data;
  try { data = await (await fetch('/auditions.json')).json(); } catch { return; }
  const line = data.lines.find(l => l.id === lineId);
  const take = line && line.takes.find(t => t.key === key && t.src);
  if (!take) return;
  const n = line.takes.filter(t => t.src).indexOf(take) + 1;
  const note = (q.get('note') || '').slice(0, 140);
  const text = [`[한 줄 오디션] “${line.line}”`, `원하는 톤: ${n}번 · ${take.label} (https://didovoice.com/${take.src})`, note ? `톤 메모: ${note}` : '', ''].filter((x, i, a) => x || i === a.length - 1).join('\n');
  const fill = () => {
    const ta = document.querySelector('#booking textarea[name="details"]');
    if (!ta) return false;
    if (!ta.value.includes('[한 줄 오디션]')) {
      ta.value = text + ta.value;
      ta.dispatchEvent(new Event('input', { bubbles: true }));
    }
    return true;
  };
  let tries = 0;
  const timer = setInterval(() => { if (fill() || ++tries > 20) clearInterval(timer); }, 250);
})();
