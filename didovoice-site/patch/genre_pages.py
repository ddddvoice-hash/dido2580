"""samples.json 으로 장르별 검색용 페이지(/genre/<slug>/)와 sitemap 을 만든다. apply.py 가 호출."""
import json, html, re
from pathlib import Path

GENRES = [
 ('game', ['게임', '캐릭터 연기 데모'], '게임 성우 김디도', '게임 캐릭터 보이스 샘플',
  '게임 캐릭터의 광기, 코믹, 카리스마를 오가는 김디도 성우의 게임·캐릭터 연기 샘플입니다.'),
 ('animation', ['애니메이션', '외화 더빙'], '애니메이션·더빙 성우 김디도', '애니메이션·외화 더빙 샘플',
  '애니메이션과 외화 더빙에서 맡은 배역들의 목소리를 한곳에서 들을 수 있습니다.'),
 ('tokusatsu', ['특촬'], '특촬 더빙 성우 김디도', '파워레인저·가면라이더 더빙 샘플',
  '파워레인저와 가면라이더 시리즈 등 특촬물 더빙 샘플입니다.'),
 ('commercial', ['광고', '방송 스팟'], '광고 성우 김디도', 'TVCM·브랜드 광고·방송 스팟 샘플',
  'TV 광고와 브랜드 캠페인, 방송 스팟 내레이션 샘플입니다.'),
 ('narration', ['내레이션', '낭독·ASMR'], '내레이션 성우 김디도', '다큐·기업 홍보·교육 내레이션 샘플',
  '다큐멘터리, 기업 홍보, 교육 영상 내레이션 샘플입니다.'),
 ('audio-description', ['화면해설'], '화면해설 성우 김디도', '정부·공공기관 배리어프리 화면해설 샘플',
  '정부 부처와 공공기관 영상의 배리어프리 화면해설 내레이션 샘플입니다.'),
 ('infomercial', ['홈쇼핑·인포머셜', 'ARS'], '홈쇼핑·인포머셜 성우 김디도', '홈쇼핑·인포머셜·ARS 안내 음성 샘플',
  '홈쇼핑과 인포머셜 상품 소개, 전화 안내(ARS) 음성 샘플입니다.'),
]
BASE = 'https://didovoice.com'
e = lambda s: html.escape(str(s or ''), quote=True)
OWN = ('Instagram', '캐릭터 연기')

def build(dist: Path):
    d = json.loads((dist / 'samples.json').read_text(encoding='utf-8'))
    # Codex가 만든 작품별 페이지(/voices/<slug>/)를 샘플 id 로 찾아 연결
    vmap = {}
    if (dist / 'voices').exists():
        for vp in (dist / 'voices').glob('*/index.html'):
            for sid in re.findall(r'data-sample-id="([^"]+)"', vp.read_text(encoding='utf-8')):
                vmap.setdefault(sid, f'/voices/{vp.parent.name}/')
    made = []
    for slug, cats, h1, sub, intro in GENRES:
        items = [s for s in d if s.get('category') in cats and not re.search(r'샘플 · \d+$', s.get('title', ''))]
        if not items: continue
        items.sort(key=lambda s: (not s.get('src'), not s.get('featured')))
        names = []
        for s in items:
            n = s['title'].split(' · ')[0]
            if n not in names: names.append(n)
        top = ', '.join(names[:8])
        title = f'{h1} | {sub}'
        desc = f'{intro} {top} 등 {len(items)}개 샘플. 대원방송 공채 2기 김디도 성우(Titus Kim).'
        li = []
        for s in items:
            tags = [t for t in s.get('tags', []) if t not in OWN][:3]
            role = s.get('role') or ''
            link = vmap.get(s['id']) or f'/?sample={e(s["id"])}#samples'
            listen = '<span class="g-play">▶ 바로 듣기</span>' if s.get('src') else '<span class="g-ext">원본 영상</span>'
            li.append(f'<li><a href="{link}"><strong>{e(s["title"])}</strong>'
                      + (f' <span>{e(role)}</span>' if role and role != s['title'] else '')
                      + (f' <em>{e(" · ".join(tags))}</em>' if tags else '') + f' {listen}</a></li>')
        ld = {'@context': 'https://schema.org', '@type': 'CollectionPage', 'name': title, 'description': desc,
              'url': f'{BASE}/genre/{slug}/', 'inLanguage': 'ko',
              'about': {'@type': 'Person', 'name': '김디도', 'alternateName': 'Titus Kim', 'jobTitle': '성우', 'url': BASE + '/'},
              'mainEntity': {'@type': 'ItemList', 'numberOfItems': len(items), 'itemListElement': [
                  {'@type': 'ListItem', 'position': i + 1, 'item': {'@type': 'AudioObject', 'name': s['title'] + (' · ' + s['role'] if s.get('role') else ''),
                   **({'contentUrl': f'{BASE}/{s["src"]}', 'encodingFormat': 'audio/mpeg'} if s.get('src') else {'url': s.get('instagram') or s.get('externalUrl') or BASE})}}
                  for i, s in enumerate(items[:100])]}}
        others = ''.join(f'<li><a href="/genre/{g[0]}/">{e(g[2])}</a></li>' for g in GENRES if g[0] != slug)
        page = f'''<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="{BASE}/genre/{slug}/">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/voice-pages.css?v=1">
<link rel="stylesheet" href="/sample-cards.css?v=3">
<meta property="og:type" content="website"><meta property="og:locale" content="ko_KR">
<meta property="og:site_name" content="김디도 성우 · Titus Kim">
<meta property="og:title" content="{e(title)}"><meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{BASE}/genre/{slug}/"><meta property="og:image" content="{BASE}/images/portrait.jpg">
<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False).replace("<", "\\u003c")}</script>
</head>
<body>
<header class="page-nav"><a href="/">김디도 성우 <span>Titus Kim</span></a><a href="/?filter=audio#samples">전체 음성 샘플</a></header>
<main class="genre-page">
 <p class="voice-category">김디도 성우 · {e(sub)}</p>
 <h1>{e(h1)}</h1>
 <p class="genre-intro">{e(intro)} 대표 작품: {e(top)}. 샘플 {len(items)}개.</p>
 <p class="voice-actions"><a class="action" href="/#booking">녹음 문의하기</a> <a href="/?filter=audio#samples">홈페이지에서 전체 듣기</a></p>
 <ul class="genre-list">{''.join(li)}</ul>
 <nav class="genre-others" aria-label="다른 장르"><h2>다른 장르</h2><ul>{others}</ul></nav>
</main>
<footer>작품과 캐릭터의 권리는 각 권리자에게 있습니다.</footer>
</body>
</html>
'''
        out = dist / 'genre' / slug; out.mkdir(parents=True, exist_ok=True)
        (out / 'index.html').write_text(page, encoding='utf-8')
        made.append((slug, h1, len(items)))
    # sitemap: 기존 주소 유지 + 장르 페이지 추가
    sm = dist / 'sitemap.xml'
    locs = re.findall(r'<loc>([^<]+)</loc>', sm.read_text(encoding='utf-8')) if sm.exists() else [BASE + '/']
    for slug, *_ in made:
        u = f'{BASE}/genre/{slug}/'
        if u not in locs: locs.append(u)
    sm.write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
                  + ''.join(f'  <url><loc>{u}</loc></url>\n' for u in locs) + '</urlset>\n', encoding='utf-8')
    # 첫 화면에서 장르 페이지로 가는 링크 (검색엔진이 따라갈 수 있게, 실제로 보이는 링크)
    ix = dist / 'index.html'; h = ix.read_text(encoding='utf-8')
    nav = '<nav class="genre-index" aria-label="장르별 샘플"><h2>장르별 샘플</h2><ul>' + ''.join(f'<li><a href="/genre/{s}/">{e(t)} <span>{n}</span></a></li>' for s, t, n in made) + '</ul></nav>'
    h = re.sub(r'<nav class="genre-index".*?</nav>', '', h, flags=re.S)
    h = h.replace('</main>', nav + '</main>', 1) if '</main>' in h else h
    ix.write_text(h, encoding='utf-8')
    return made, len(vmap)
