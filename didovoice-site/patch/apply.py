"""didovoice 사이트 폴더(dist)에 Claude 수정 사항을 적용한다. 버전이 바뀌어도 동작한다.
사용: python apply.py <dist 폴더>      (같은 폴더에 두 번 실행해도 안전)
- 화면해설·광고·내레이션 목록 → 이미지 카드 (sample-cards.css + app.js 에 data-cat 한 곳)
- Instagram 출처 썸네일 → 보정본 (images/enhanced)
- 번호뿐인 제목 → 실제 제품·주제명, 톤 태그 추가 (이미 사람이 단 태그는 유지)
- 장르별 60초 데모릴 mp3 복사 (media/)
- 캐시 버전 +1
"""
import json, re, shutil, sys
from pathlib import Path
here = Path(__file__).resolve().parent
dist = Path(sys.argv[1]).resolve()
ch = json.loads((here / 'changes.json').read_text(encoding='utf-8'))
log = []

# 1) 파일 복사
# sample-cards.css: 사이트에 이미 있으면(다른 사람이 고쳤을 수 있음) 그대로 두고, 우리 구역만 교체
sc = dist / 'sample-cards.css'
if not sc.exists():
    shutil.copy2(here / 'sample-cards.css', sc)
css = re.sub(r'\n?/\* dido-patch:start.*?dido-patch:end \*/\n?', '\n', sc.read_text(encoding='utf-8'), flags=re.S)
sc.write_text(css.rstrip() + '\n\n' + (here / 'sample-cards-extra.css').read_text(encoding='utf-8'), encoding='utf-8')
shutil.copy2(here / 'a11y.js', dist / 'a11y.js')
for f in ('casting-pick.js', 'pick.js'):
    shutil.copy2(here / f, dist / f)
(dist / 'pick').mkdir(exist_ok=True); shutil.copy2(here / 'pick' / 'index.html', dist / 'pick' / 'index.html')
for sub in ('images/enhanced', 'images/brand', 'media'):
    (dist / sub).mkdir(parents=True, exist_ok=True)
    for f in (here / sub).iterdir():
        if f.is_dir(): shutil.copytree(f, dist / sub / f.name, dirs_exist_ok=True)
        else: shutil.copy2(f, dist / sub / f.name)

# 2) app.js: 그룹에 장르 표시 + samples.json 캐시 버전 +1
app = dist / 'app.js'; s = app.read_text(encoding='utf-8')
a = '<section class="sample-group" aria-label='
if a in s and 'data-cat="${esc(c)}"' not in s:
    s = s.replace(a, '<section class="sample-group" data-cat="${esc(c)}" aria-label=', 1); log.append('app.js data-cat 추가')
s, n = re.subn(r"samples\.json\?v=(\d+)", lambda m: f"samples.json?v={int(m.group(1))+1}", s, count=1)
app.write_text(s, encoding='utf-8')

# 3) index.html: 카드 스타일 연결 + app.js 캐시 버전 +1
ix = dist / 'index.html'; h = ix.read_text(encoding='utf-8')
h = re.sub(r'sample-cards\.css\?v=(\d+)', lambda m: f"sample-cards.css?v={int(m.group(1))+1}", h, count=1)
if 'sample-cards.css' not in h:
    h = re.sub(r'(<link rel="stylesheet" href="style\.css\?v=\d+">)', r'\1<link rel="stylesheet" href="sample-cards.css?v=1">', h, count=1); log.append('index.html 카드 스타일 연결')
h = re.sub(r'app\.js\?v=(\d+)', lambda m: f"app.js?v={int(m.group(1))+1}", h, count=1)
ix.write_text(h, encoding='utf-8')

# 3-1) 접근성: 화면낭독기 구역 이름 겹침·aside 위치 정리
s = app.read_text(encoding='utf-8')
old = '<section class="acting-group"${anchor} aria-label="${heading}">'
if old in s:
    s = s.replace(old, '<section class="acting-group"${anchor}>', 1); app.write_text(s, encoding='utf-8'); log.append('접근성: 캐릭터 구역 이름 겹침 해소')
h = ix.read_text(encoding='utf-8')
for cls, label in (('community-write', '글쓰기'), ('booking-payment', '결제 안내')):
    m = re.search(r'<aside class="' + cls + r'">(.*?)</aside>', h, flags=re.S)
    if m and '<aside' not in m.group(1):
        h = h.replace(m.group(0), f'<div class="{cls}" role="group" aria-label="{label}">' + m.group(1) + '</div>', 1); log.append(f'접근성: {label} 상자 구역 정리')
h = re.sub(r'<script src="a11y\.js\?v=\d+" defer></script>', '', h)
h = h.replace('</body>', '<script src="a11y.js?v=2" defer></script></body>', 1)
ix.write_text(h, encoding='utf-8')

# 3-2) 광고·화면해설·내레이션 카드가 이미지 없이 제목만 나오는 문제: brandImage 가 없으면 원래 이미지(image)를 쓴다
ap = dist / 'app.js'; a = ap.read_text(encoding='utf-8')
a2 = re.sub(r"const art=character\?\(sample\.actingImage\|\|sample\.image\):sample\.brandImage;",
            "const art=character?(sample.actingImage||sample.image):(sample.brandImage||sample.image);", a, count=1)
a2 = a2.replace("${character?'':' sample-identity'}", "${character?'':(sample.brandImage?' sample-identity':' sample-photo')}", 1)
if a2 != a:
    ap.write_text(a2, encoding='utf-8'); log.append('카드 이미지 복구 (brandImage 없으면 원본 이미지)')

# 4) samples.json
sp = dist / 'samples.json'; d = json.loads(sp.read_text(encoding='utf-8'))
nt = ng = ni = 0
for x in d:
    i = x.get('id')
    if i in ch['titles'] and (re.search(r'샘플 · \d+$', x['title']) or x['title'] in ('https://golagola.co.kr/', '화면해설대한민국정부', 'etri', 'sk렌터카')):
        x['title'] = ch['titles'][i]; nt += 1
    own = [t for t in x.get('tags', []) if t not in ('Instagram', '캐릭터 연기')]
    if i in ch['tags'] and not own:
        x['tags'] = ch['tags'][i] + [t for t in x.get('tags', []) if t in ('Instagram', '캐릭터 연기')]; ng += 1
    if i in ch['enhanced'] and '/instagram/' in (x.get('image') or ''):
        x['image'] = ch['enhanced'][i]; ni += 1
no = 0
for x in d:
    o = dict(ch.get('overrides', {}).get(x.get('id')) or {})
    cond = o.pop('only_if_src', None)
    if cond and x.get('src') != cond: continue   # 이미 다른 사람이 바꿨으면 손대지 않음
    if o and any(x.get(k) != v for k, v in o.items()):
        x.update(o); no += 1
if no: log.append(f'음원 교체 {no}개 (요넥스 등)')
sp.write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
sys.path.insert(0, str(here))
from genre_pages import build
made, nv = build(dist)
log.append('장르별 페이지 ' + ', '.join(f'{t}({n})' for _, t, n in made) + f' · 작품별 페이지 {nv}개와 연결')
from casting_pages import build as build_casting
log.append('섭외 페이지 ' + ', '.join(build_casting(dist)) + ' · llms.txt · rss.xml · 홈 구조화 데이터')
# 섭외 페이지에 후보 담기 + 홈 '목록 공유'가 검토용 페이지(/pick/)로 가게
for f in list(dist.glob('casting/*/index.html')) + list(dist.glob('casting/index.html')) + [dist / 'en/index.html', dist / 'ja/index.html']:
    if f.exists():
        t = re.sub(r'<script src="/casting-pick\.js\?v=\d+" defer></script>', '', f.read_text(encoding='utf-8'))
        f.write_text(t.replace('</body>', '<script src="/casting-pick.js?v=1" defer></script></body>', 1), encoding='utf-8')
a = ap.read_text(encoding='utf-8')
a2 = a.replace(" const url=new URL('https://didovoice.com/');\n url.searchParams.set('listen',listeningIds.join(','));", " const url=new URL('https://didovoice.com/pick/');\n url.searchParams.set('s',listeningIds.join(','));", 1)
a2 = a2.replace(" url.hash='listening-list';\n if(navigator.share){", " if(navigator.share){", 1)
if a2 != a: ap.write_text(a2, encoding='utf-8'); log.append("홈 '목록 공유' → /pick/ 검토 페이지")
log.append('후보 담기·공유 페이지(/pick/)')
# 한 줄 오디션: 페이지·스크립트, 데이터(auditions.json)는 사이트에 있으면 없는 줄만 추가
for f in ('audition.js', 'audition-booking.js', 'script-tool.js', 'sheet.js'):
    shutil.copy2(here / f, dist / f)
for page in ('audition', 'script', 'sheet'):
    (dist / page).mkdir(exist_ok=True); shutil.copy2(here / page / 'index.html', dist / page / 'index.html')
log.append('대본 길이 계산기 /script/ · 캐스팅 시트 /sheet/')
mine = json.loads((here / 'auditions.json').read_text(encoding='utf-8'))
aj = dist / 'auditions.json'
try:
    cur = json.loads(aj.read_text(encoding='utf-8')) if aj.exists() else None
except ValueError:
    cur = None   # 깨진 파일이면 새로 씀
if cur:
    have = {l['id'] for l in cur.get('lines', [])}
    cur.setdefault('lines', []).extend(l for l in mine['lines'] if l['id'] not in have); cur.setdefault('weekly', mine['weekly'])
else:
    cur = mine
aj.write_text(json.dumps(cur, ensure_ascii=False, indent=1), encoding='utf-8')
h = re.sub(r'<script src="audition-booking\.js\?v=\d+" defer></script>', '', ix.read_text(encoding='utf-8'))
ix.write_text(h.replace('</body>', '<script src="audition-booking.js?v=2" defer></script></body>', 1), encoding='utf-8')
log.append('한 줄 오디션 /audition/ (공개 ' + str(sum(1 for l in cur['lines'] if l.get('status') == 'live')) + '줄)')
print(*log, f'제목 {nt}개 · 태그 {ng}개 · 썸네일 {ni}개 적용 (샘플 {len(d)}개)', sep='\n')
