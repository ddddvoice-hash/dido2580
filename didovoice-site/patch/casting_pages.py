"""섭외 담당자(PD·기관·대행사)가 검색하는 말로 들어오는 페이지를 만든다. apply.py 가 호출.

- /casting/<slug>/ : 광고·화면해설·기업 내레이션·홈쇼핑·남자 성우 톤별
- /en/ , /ja/      : 해외 제작사용 (Korean voice actor / 韓国語ナレーター)
- /llms.txt, /rss.xml : AI 검색과 네이버 서치어드바이저용
- 홈: 섭외 목적별 링크, hreflang, Person 구조화 데이터 보강
Codex 가 만든 페이지(표식 없는 파일)는 덮어쓰지 않는다. 우리가 만든 파일만 다시 만든다.
"""
import json, html, re, datetime
from pathlib import Path

BASE = 'https://didovoice.com'
MARK = '<meta name="dido-gen" content="casting_pages">'
e = lambda s: html.escape(str(s or ''), quote=True)
EMAIL = 'cjhunters@naver.com'

COMMON_FAQ = [
    ('녹음 의뢰는 어떻게 하나요?',
     f'홈페이지 녹음 의뢰 양식이나 이메일({EMAIL})로 프로젝트명, 사용 매체, 분량, 희망 일정을 보내주시면 일정과 견적을 이메일로 안내드립니다. 대본이나 참고 영상을 함께 보내주시면 더 정확합니다.'),
    ('비용은 어떻게 정해지나요?',
     '사용 매체와 사용 기간, 분량에 따라 견적을 드립니다. 의뢰 양식에서 건당 또는 시간당 예산 범위를 적고 협의 여부를 표시할 수 있습니다.'),
    ('어떤 경력이 있나요?',
     '2010년 대원방송 공채 2기 성우로 입사해 2012년부터 프리랜서로 활동하고 있습니다. 데드 바이 데이라이트 트릭스터, 쿠키런: 킹덤 만쥬맛 쿠키 등 게임·애니메이션 배역과 광고, 방송 내레이션, 정부·공공기관 화면해설을 맡았습니다.'),
]

PAGES = [
 dict(slug='commercial', h1='광고 성우 섭외', sub='TV CF · 유튜브 · 라디오 광고',
      title='광고 성우 섭외 | TV CF·유튜브·라디오 광고 내레이션 – 김디도 성우',
      desc='광고 성우를 찾는 제작사·대행사를 위한 김디도 성우 데모. 포스코, 닌텐도 스위치, 맥심, 아디다스, 요넥스 등 TVCM과 브랜드 광고를 바로 듣고 녹음을 의뢰하세요.',
      intro='브랜드의 무게를 싣는 중저음부터 밝고 경쾌한 제품 광고, 생활감 있는 라디오 CM, 사투리 더빙까지. 실제 방영된 광고 음성을 톤별로 모았습니다.',
      service='광고 내레이션', brief='commercial',
      fits=['TV CF·온에어 광고', '유튜브·SNS 프리롤 광고', '라디오 CM', '브랜드 캠페인 영상', '완구·게임 광고'],
      demos=[('posco', '단단하고 무게감 있는 기업 광고'), ('nintendo', '밝고 경쾌한 제품 광고'),
             ('maxim', '자연스럽고 편안한 청년 톤'), ('adidas', '호흡이 살아 있는 스포츠 광고'),
             ('ig-yonex-tennis', '스포츠 브랜드 캠페인'), ('asahi-shokusai', '15초 TVCM'),
             ('ig-CNwpsXaAQzW', '충청도 사투리 더빙'), ('local-radio-student', '라디오 CM')],
      faq=[('15초·30초 광고도 가능한가요?', '네. 15초, 30초 TVCM과 그보다 긴 브랜드 영상 모두 작업했습니다. 이 페이지의 아사히, 써머스비는 15초, 닌텐도 스위치와 포스코는 30초 광고입니다.')]),
 dict(slug='audio-description', h1='화면해설 성우 섭외', sub='정부·공공기관 배리어프리 영상',
      title='화면해설 성우 섭외 | 정부·공공기관 배리어프리 화면해설 – 김디도 성우',
      desc='보건복지부, 경찰청, 질병관리청, 행정안전부, 문화체육관광부 등 정부·공공기관 영상의 화면해설을 맡은 김디도 성우. 배리어프리 화면해설 샘플을 듣고 의뢰하세요.',
      intro='시각장애인이 영상의 장면을 이해할 수 있도록 화면 속 상황을 대사 사이에 또렷하고 담백하게 전달합니다. 정부 부처와 공공기관 영상, 방송 예능의 화면해설을 맡아 왔습니다.',
      service='화면해설 내레이션', brief='narration',
      fits=['정부·공공기관 홍보 영상', '공공정보·안전 안내 영상', '방송 프로그램 화면해설', '기업·기관 배리어프리 영상'],
      demos=[('ig-DXWug9_ErEL', '대한민국정부 영상'), ('ig-Deyidp5S7Js', '보건복지부'),
             ('ig-DXrW226kp8b', '행정안전부'), ('ig-DOIU59EEgLM', '해양경찰청 · 물놀이 안전'),
             ('local-daegu-police-fire-description', '대구경찰청 · 공공정보'), ('ig-4dvoice-kbs', 'KBS 예능 화면해설')],
      orgs=True,
      faq=[('화면해설 원고도 함께 맡길 수 있나요?', '화면해설 원고 검토 경험이 있습니다. 원고가 준비되지 않았다면 의뢰 시 함께 알려주세요. 범위와 일정을 확인해 안내드립니다.')]),
 dict(slug='corporate-narration', h1='기업 홍보영상·교육 내레이션 성우', sub='기업·브랜드 · 다큐 · 캠페인',
      title='기업 홍보영상·교육영상 내레이션 성우 섭외 – 김디도 성우',
      desc='기업 홍보영상, 제품 소개, 교육 영상, 다큐멘터리 내레이션 성우 김디도. 카카오게임즈, 캐논, MBC 다큐스페셜, YTN 캠페인 샘플을 듣고 녹음을 의뢰하세요.',
      intro='기업 소개와 제품 설명은 신뢰감 있게, 다큐멘터리와 캠페인은 차분하게, 서비스 소개는 다정하게. 영상의 목적에 맞춰 속도와 온도를 조절합니다.',
      service='기업·교육 내레이션', brief='narration',
      fits=['기업 홍보영상', '제품·서비스 소개 영상', '사내 교육·이러닝', '다큐멘터리', '공익 캠페인'],
      demos=[('kakaogames', '신뢰감 있는 기업 내레이션'), ('canon', '담백한 제품 소개'),
             ('mbc', '차분한 방송 다큐멘터리'), ('ytn', '메시지를 전하는 캠페인'),
             ('dad', '다정한 서비스 소개'), ('ig-DKPojYqvvdK', '기술 홍보 (ETRI)')],
      faq=[('긴 교육 영상도 녹음하나요?', '분량에 맞춰 일정을 잡습니다. 의뢰 시 대본 분량(글자 수 또는 영상 길이)을 알려주시면 녹음 일정과 견적을 안내드립니다.')]),
 dict(slug='infomercial', h1='홈쇼핑·인포머셜 성우 섭외', sub='보험 · 건강식품 · 생활용품',
      title='홈쇼핑·인포머셜 성우 섭외 | 보험·제품 소개 내레이션 – 김디도 성우',
      desc='홈쇼핑·인포머셜·보험 광고 성우 김디도. 흥국생명, 신협, 키움 에셋플래너, 파비스 등 제품 소개 내레이션과 약관 고지 샘플을 듣고 의뢰하세요.',
      intro='상품의 장점을 귀에 꽂히게 전달하는 제품 소개, 빠르고 정확해야 하는 약관 고지, 신뢰가 중요한 보험·금융 광고까지 60개가 넘는 샘플이 있습니다.',
      service='인포머셜 내레이션', brief='commercial',
      fits=['홈쇼핑 상품 소개', '보험·금융 인포머셜', '약관 고지 낭독', '건강식품·생활용품 광고'],
      demos=[('ig-DN-Qohmj0l8', '보험 인포머셜'), ('ig-DKPc1KevGA5', '신협 공제'),
             ('ig-DN-RY1qD7hf', '금융 상품 소개'), ('ig-DKPeP3YPqfZ', '빠르고 정확한 약관 고지'),
             ('ig-DKPWmxQPB6-', '생활가전 소개'), ('ig-DKPdbiTPAJs', '힘 있는 건강식품 소개')],
      faq=[('약관 고지만 따로 녹음할 수 있나요?', '네. 빠른 속도에서도 또렷하게 들리도록 읽는 약관 고지 샘플이 이 페이지에 있습니다.')]),
 dict(slug='male-voice', h1='남자 성우 섭외', sub='중저음 · 청년 · 코믹 · 악역 톤별 데모',
      title='남자 성우 섭외 | 중저음·청년·코믹·악역 톤별 샘플 – 김디도 성우',
      desc='남자 성우를 찾고 있다면 톤별로 들어보세요. 중저음 기업 광고, 친근한 청년, 차분한 다큐, 코믹 반전, 게임 악역, 사투리까지 김디도 성우의 음성 데모.',
      intro='원하는 목소리를 말로 설명하기 어렵다면 톤으로 고르세요. 같은 성우가 낼 수 있는 결이 얼마나 다른지 한 페이지에서 비교할 수 있습니다.',
      service='성우 녹음', brief='',
      fits=['광고·브랜드 영상', '게임·애니메이션 캐릭터', '내레이션·다큐', '화면해설'],
      demos=[('posco', '중저음 · 신뢰'), ('maxim', '청년 · 친근'), ('nintendo', '밝은 · 경쾌'),
             ('mbc', '차분한 · 다큐'), ('trickster', '게임 악역 · 광기'), ('manju', '느긋한 캐릭터'),
             ('local-steel-fleet-reversal', '진지함에서 코믹 반전'), ('ig-CNwpsXaAQzW', '충청도 사투리')],
      faq=[]),
]

EN = dict(
    title='Korean Voice Actor Titus Kim | Korean Voice-over for Games, Ads & Narration',
    desc='Titus Kim (김디도) is a Korean male voice actor: The Trickster in Dead by Daylight, Manju Cookie in CookieRun: Kingdom, Korean TV commercials, corporate narration and audio description. Listen and request a quote.',
    h1='Korean Voice Actor', sub='Titus Kim · 김디도',
    intro='Native Korean voice-over for game localization, animation dubbing, commercials, corporate narration and audio description. Selected through Daewon Broadcasting’s second public voice-actor recruitment in 2010; freelance since 2012.',
    demos=[('trickster', 'Game villain — Dead by Daylight, The Trickster'), ('manju', 'Game character — CookieRun: Kingdom, Manju Cookie'),
           ('nintendo', 'TV commercial — Nintendo Switch'), ('posco', 'Corporate TV commercial — POSCO'),
           ('kakaogames', 'Corporate narration — Kakao Games'), ('ig-DXWug9_ErEL', 'Audio description — Korean government video')],
    faq=[('How do I book a Korean voice-over?', f'Email {EMAIL} with the project name, media and usage period, script length and deadline. You will get a schedule and quote by email. Budgets can be proposed in USD, EUR, JPY and other currencies.'),
         ('What kind of Korean voice work do you do?', 'Game and animation character voices, Korean dubbing, TV and online commercials, corporate and e-learning narration, and audio description for accessible video.')],
)
JA = dict(
    title='韓国語ナレーター・声優 キム・ディド（Titus Kim）| 韓国語ナレーション・吹き替え',
    desc='韓国語ナレーション・ゲーム吹き替えの男性声優キム・ディド（Titus Kim）。Dead by Daylight トリックスター、クッキーラン：キングダム 饅頭クッキー、韓国のテレビCM。サンプルを聴いて依頼できます。',
    h1='韓国語ナレーター・声優', sub='キム・ディド · Titus Kim',
    intro='ゲームのローカライズ、アニメ吹き替え、テレビCM、企業ナレーション、音声解説（バリアフリー）の韓国語収録。2010年、大元放送の第2期公募声優として入社し、2012年からフリーランスで活動しています。',
    demos=[('trickster', 'ゲームの悪役 · Dead by Daylight トリックスター'), ('manju', 'ゲームキャラクター · クッキーラン：キングダム'),
           ('asahi-shokusai', 'テレビCM · アサヒ食彩（韓国版）'), ('nintendo', 'テレビCM · Nintendo Switch'),
           ('kakaogames', '企業ナレーション · カカオゲームズ'), ('ig-DXWug9_ErEL', '音声解説 · 韓国政府の映像')],
    faq=[('依頼方法は？', f'メール（{EMAIL}）でプロジェクト名、使用媒体と期間、原稿の分量、納期をお送りください。日程とお見積もりをメールでご案内します。予算は円（JPY）でもご提示いただけます。')],
)

ORG_RE = re.compile(r'^(대한민국\s?정부|보건복지부|경찰청|질병관리청|행정안전부|문화체육관광부|산림청|기획재정부|기획예산처|해양경찰청|기후에너지환경부|금융위원회|방송미디어통신위원회|대구경찰청)')


def _fmt(t):
    t = round(float(t or 0))
    return f'{t // 60}:{t % 60:02d}' if t else ''


def _ld(obj):
    return '<script type="application/ld+json">' + json.dumps(obj, ensure_ascii=False).replace('<', '\\u003c') + '</script>'


def _person():
    return {'@type': 'Person', '@id': BASE + '/#person', 'name': '김디도', 'alternateName': ['Titus Kim', '김중원'], 'jobTitle': '성우', 'url': BASE + '/'}


def _write(path: Path, text: str):
    if path.exists() and MARK not in path.read_text(encoding='utf-8'):
        return False  # 다른 사람이 만든 파일: 건드리지 않음
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding='utf-8')
    return True


def _page(lang, url, title, desc, h1, sub, intro, body, ld, alt=None, nav=''):
    hreflang = ''
    if alt:
        hreflang = ''.join(f'<link rel="alternate" hreflang="{k}" href="{v}">' for k, v in alt.items())
    loc = {'ko': 'ko_KR', 'en': 'en_US', 'ja': 'ja_JP'}[lang]
    home = {'ko': '김디도 성우 <span>Titus Kim</span>', 'en': 'Titus Kim <span>Korean voice actor</span>', 'ja': 'キム・ディド <span>Titus Kim</span>'}[lang]
    return f'''<!doctype html>
<html lang="{lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
{MARK}
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="{url}">{hreflang}
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/voice-pages.css?v=3">
<link rel="stylesheet" href="/sample-cards.css?v=5">
<meta property="og:type" content="website"><meta property="og:locale" content="{loc}">
<meta property="og:site_name" content="김디도 성우 · Titus Kim">
<meta property="og:title" content="{e(title)}"><meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{url}"><meta property="og:image" content="{BASE}/images/portrait.jpg">
<meta name="twitter:card" content="summary_large_image">
{''.join(_ld(x) for x in ld)}
<script src="/visitor-stats.js" defer></script>
</head>
<body>
<header class="page-nav"><a href="/">{home}</a>{nav}</header>
<main class="voice-directory casting-landing">
 <h1>{e(h1)}<span>{e(sub)}</span></h1>
 <p>{e(intro)}</p>
{body}
</main>
<footer><a href="/visitor-privacy.html">방문 통계 설정</a></footer>
<script>
document.querySelectorAll('.casting-demos audio').forEach(a=>a.addEventListener('play',()=>document.querySelectorAll('.casting-demos audio').forEach(o=>{{if(o!==a)o.pause()}})));
</script>
</body>
</html>
'''


def _demos(d, vmap, demos, lang):
    out, objs = [], []
    lab = {'ko': ('이 샘플로 녹음 문의', '작품 상세 · 자막', '바로 듣기'),
           'en': ('Request a quote with this sample', 'Details', 'Listen'),
           'ja': ('このサンプルで依頼', '詳細', '聴く')}[lang]
    for sid, label in demos:
        s = d.get(sid)
        if not s or not s.get('src'):
            continue
        name = s['title'] + (' · ' + s['role'] if s.get('role') else '')
        hid = 'c-' + re.sub(r'[^a-zA-Z0-9_-]', '', sid)
        src = '/' + s['src'].lstrip('/')
        links = f'<a href="/?reference={e(sid)}#booking">{lab[0]}</a>' if lang == 'ko' else f'<a href="mailto:{EMAIL}?subject={e("Korean voice-over inquiry – " + s["title"])}">{lab[0]}</a>'
        if lang == 'ko' and vmap.get(sid):
            links += f'<a href="{vmap[sid]}">{lab[1]}</a>'
        out.append(f'''  <section class="voice-related" data-sample-id="{e(sid)}">
   <h2>{e(label)}</h2>
   <p id="{hid}">{e(name)} <span class="casting-duration">{_fmt(s.get("duration"))}</span></p>
   <audio controls preload="none" src="{e(src)}" aria-labelledby="{hid}"></audio>
   <div class="voice-actions">{links}</div>
  </section>''')
        o = {'@type': 'AudioObject', 'name': name, 'description': label, 'contentUrl': BASE + src, 'encodingFormat': 'audio/mpeg', 'inLanguage': 'ko'}
        if s.get('duration'):
            t = round(float(s['duration']))
            o['duration'] = f'PT{t // 60}M{t % 60}S'
        objs.append(o)
    return ' <div class="casting-demos">\n' + '\n'.join(out) + '\n </div>', objs


def _faq(faq, title):
    if not faq:
        return '', None
    items = ''.join(f'<details><summary>{e(q)}</summary><p>{e(a)}</p></details>' for q, a in faq)
    ld = {'@context': 'https://schema.org', '@type': 'FAQPage', 'mainEntity': [
        {'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': a}} for q, a in faq]}
    return f' <section class="voice-related casting-faq"><h2>{e(title)}</h2>{items}</section>', ld


def build(dist: Path):
    d = {s['id']: s for s in json.loads((dist / 'samples.json').read_text(encoding='utf-8'))}
    vmap = {}
    if (dist / 'voices').exists():
        for vp in (dist / 'voices').glob('*/index.html'):
            for sid in re.findall(r'data-sample-id="([^"]+)"', vp.read_text(encoding='utf-8')):
                vmap.setdefault(sid, f'/voices/{vp.parent.name}/')
    made, urls = [], []
    alt = {'ko': BASE + '/', 'en': BASE + '/en/', 'ja': BASE + '/ja/', 'x-default': BASE + '/'}

    # 화면해설 기관 목록 (샘플 제목에서)
    orgs = []
    for s in d.values():
        if s.get('category') == '화면해설':
            m = ORG_RE.match(s.get('title', ''))
            if m and m.group(1).replace(' ', '') not in [o.replace(' ', '') for o in orgs]:
                orgs.append(m.group(1))

    others_all = [(p['slug'], p['h1']) for p in PAGES] + [('game-dubbing', '게임·더빙 성우 섭외'), ('narration-accessibility', '공공기관·방송 내레이션 성우')]
    for p in PAGES:
        url = f'{BASE}/casting/{p["slug"]}/'
        demos, objs = _demos(d, vmap, p['demos'], 'ko')
        fits = ''.join(f'<li>{e(x)}</li>' for x in p['fits'])
        body = f' <p class="voice-actions"><a class="action" href="/?brief={p["brief"]}#booking">녹음 견적 요청</a><a href="mailto:{EMAIL}">{EMAIL}</a></p>\n'
        body += f' <section class="voice-related"><h2>이런 작업에 맞습니다</h2><ul>{fits}</ul></section>\n' + demos + '\n'
        if p.get('orgs') and orgs:
            body += f' <section class="voice-related"><h2>화면해설을 맡은 기관</h2><p>{e(" · ".join(orgs))}</p><p><a href="/genre/audio-description/">화면해설 샘플 전체 보기</a></p></section>\n'
        faq_html, faq_ld = _faq(p['faq'] + COMMON_FAQ, '자주 묻는 질문')
        body += faq_html + '\n'
        body += ' <nav class="voice-related" aria-label="다른 섭외 페이지"><h2>목적별 성우 데모</h2><ul>' + ''.join(
            f'<li><a href="/casting/{s}/">{e(h)}</a></li>' for s, h in others_all if s != p['slug']) + '<li><a href="/en/" lang="en">Korean voice actor (English)</a></li></ul></nav>'
        ld = [{'@context': 'https://schema.org', '@type': 'Service', 'name': f'{p["service"]} · 김디도 성우', 'serviceType': p['service'],
               'description': p['desc'], 'url': url, 'areaServed': 'KR', 'availableLanguage': 'ko',
               'provider': _person(), 'audience': {'@type': 'BusinessAudience', 'name': '제작사·광고대행사·공공기관'},
               'subjectOf': objs},
              {'@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': [
                  {'@type': 'ListItem', 'position': 1, 'name': '김디도 성우', 'item': BASE + '/'},
                  {'@type': 'ListItem', 'position': 2, 'name': '성우 섭외', 'item': BASE + '/casting/'},
                  {'@type': 'ListItem', 'position': 3, 'name': p['h1'], 'item': url}]}]
        if faq_ld:
            ld.append(faq_ld)
        page = _page('ko', url, p['title'], p['desc'], p['h1'], p['sub'], p['intro'], body, ld,
                     nav='<a href="/casting/">성우 섭외</a>')
        if _write(dist / 'casting' / p['slug'] / 'index.html', page):
            made.append(f'casting/{p["slug"]}')
        urls.append(url)

    for lang, c in (('en', EN), ('ja', JA)):
        url = f'{BASE}/{lang}/'
        demos, objs = _demos(d, vmap, c['demos'], lang)
        cta = {'en': ('Request a quote', 'Korean site'), 'ja': ('お問い合わせ', '韓国語サイト')}[lang]
        body = f' <p class="voice-actions"><a class="action" href="mailto:{EMAIL}">{cta[0]}: {EMAIL}</a><a href="/" lang="ko">{cta[1]}</a></p>\n' + demos + '\n'
        faq_html, faq_ld = _faq(c['faq'], {'en': 'FAQ', 'ja': 'よくある質問'}[lang])
        body += faq_html
        person = dict(_person(), description=c['intro'], knowsLanguage=['ko', 'en'], image=BASE + '/images/portrait.jpg')
        ld = [{'@context': 'https://schema.org', '@type': 'ProfilePage', 'url': url, 'inLanguage': lang, 'name': c['title'], 'mainEntity': person},
              {'@context': 'https://schema.org', '@type': 'Service', 'name': c['h1'], 'serviceType': 'Korean voice-over', 'url': url,
               'provider': _person(), 'areaServed': 'Worldwide', 'availableLanguage': 'ko', 'subjectOf': objs}]
        if faq_ld:
            ld.append(faq_ld)
        page = _page(lang, url, c['title'], c['desc'], c['h1'], c['sub'], c['intro'], body, ld, alt=alt,
                     nav=f'<a href="/" lang="ko">한국어</a><a href="/{"ja" if lang == "en" else "en"}/">{"日本語" if lang == "en" else "English"}</a>')
        if _write(dist / lang / 'index.html', page):
            made.append(lang)
        urls.append(url)

    urls += [BASE + '/audition/', BASE + '/script/']
    _home(dist, alt)
    _hub(dist)
    _sitemap(dist, urls)
    _llms(dist, d, orgs)
    _rss(dist)
    return made


def _home(dist, alt):
    ix = dist / 'index.html'
    h = ix.read_text(encoding='utf-8')
    if 'hreflang="en"' not in h:
        tags = ''.join(f'<link rel="alternate" hreflang="{k}" href="{v}">' for k, v in alt.items())
        h = h.replace('</head>', tags + '\n</head>', 1)
    # 제목: 이름 + 섭외 검색어. Codex 가 바꾼 제목이면 건드리지 않음
    h = h.replace('<title>김디도 성우 공식 홈페이지 | 음성 샘플 · 프로필 · 녹음 의뢰</title>',
                  '<title>김디도 성우 | 게임·광고·내레이션·화면해설 성우 섭외 · 음성 샘플</title>', 1)
    # Person 보강
    def fix(m):
        try:
            data = json.loads(m.group(2))
        except Exception:
            return m.group(0)
        for n in data.get('@graph', []) if isinstance(data, dict) else []:
            if n.get('@type') == 'Person':
                n.setdefault('knowsLanguage', ['ko'])
                n.setdefault('knowsAbout', ['성우', '게임 더빙', '애니메이션 더빙', '광고 내레이션', '기업 홍보영상 내레이션', '화면해설', '인포머셜', 'Korean voice-over'])
                n.setdefault('hasOccupation', {'@type': 'Occupation', 'name': '성우', 'alternateName': 'Voice actor', 'occupationLocation': {'@type': 'Country', 'name': '대한민국'}})
                n.setdefault('email', 'mailto:' + EMAIL)
                n.setdefault('gender', 'Male')
        return m.group(1) + json.dumps(data, ensure_ascii=False).replace('<', '\\u003c') + m.group(3)
    h = re.sub(r'(<script type="application/ld\+json">)(.*?#person.*?)(</script>)', fix, h, count=1, flags=re.S)
    nav = ('<nav class="genre-index casting-index" aria-label="섭외 목적별 성우 데모"><h2>섭외 목적별 데모</h2><ul>'
           + ''.join(f'<li><a href="/casting/{p["slug"]}/">{e(p["h1"])}</a></li>' for p in PAGES)
           + '<li><a href="/casting/game-dubbing/">게임·더빙 성우 섭외</a></li>'
           + '<li><a href="/audition/">한 줄 오디션 · 같은 문장 다른 연기</a></li>'
           + '<li><a href="/script/">대본 길이 계산기</a></li>'
           + '<li><a href="/en/" lang="en">Korean voice actor</a></li><li><a href="/ja/" lang="ja">韓国語ナレーター</a></li></ul></nav>')
    h = re.sub(r'<nav class="genre-index casting-index".*?</nav>', '', h, flags=re.S)
    if '<nav class="genre-index"' in h:
        h = h.replace('<nav class="genre-index"', nav + '<nav class="genre-index"', 1)
    else:
        h = h.replace('</main>', nav + '</main>', 1)
    ix.write_text(h, encoding='utf-8')


def _hub(dist):
    hub = dist / 'casting' / 'index.html'
    if not hub.exists():
        return
    h = hub.read_text(encoding='utf-8')
    h = re.sub(r'<nav class="voice-related casting-more".*?</nav>', '', h, flags=re.S)
    nav = ('<nav class="voice-related casting-more" aria-label="목적별 성우 섭외"><h2>목적별 성우 섭외</h2><ul>'
           + ''.join(f'<li><a href="/casting/{p["slug"]}/">{e(p["title"].split(" – ")[0])}</a></li>' for p in PAGES)
           + '<li><a href="/audition/">한 줄 오디션 · 같은 문장 다른 연기</a></li>'
           + '<li><a href="/script/">대본 길이 계산기</a></li>'
           + '<li><a href="/en/" lang="en">Korean voice actor (English)</a></li><li><a href="/ja/" lang="ja">韓国語ナレーター・声優（日本語）</a></li></ul></nav>')
    h = h.replace('</main>', nav + '\n</main>', 1)
    hub.write_text(h, encoding='utf-8')


def _sitemap(dist, urls):
    sm = dist / 'sitemap.xml'
    locs = re.findall(r'<loc>([^<]+)</loc>', sm.read_text(encoding='utf-8')) if sm.exists() else [BASE + '/']
    for u in urls:
        if u not in locs:
            locs.append(u)
    today = datetime.date.today().isoformat()
    sm.write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
                  + ''.join(f'  <url><loc>{u}</loc><lastmod>{today}</lastmod></url>\n' for u in locs) + '</urlset>\n', encoding='utf-8')


def _llms(dist, d, orgs):
    n = sum(1 for s in d.values() if s.get('src'))
    lines = ['# 김디도 성우 (Titus Kim) · didovoice.com', '',
             '> 대원방송 공채 2기(2010) 출신 한국어 남자 성우. 2012년부터 프리랜서. 게임·애니메이션 더빙, 광고, 기업·방송 내레이션, 정부·공공기관 화면해설, 홈쇼핑·인포머셜.',
             f'> Korean male voice actor. {n}+ voice samples. Booking: {EMAIL}', '',
             '## 대표 작품', '- 데드 바이 데이라이트 · 트릭스터(학지운)', '- 쿠키런: 킹덤 · 만쥬맛 쿠키', '- 세일러문 · 턱시도 가면 (대원방송 더빙)',
             '- 파워레인저 다이노소울 · 소울블루', '- 광고: 포스코, 닌텐도 스위치, 맥심, 아디다스, 요넥스, 아사히', '- 내레이션: MBC 다큐스페셜, YTN 캠페인, 카카오게임즈, 캐논',
             '- 화면해설: ' + ', '.join(orgs), '',
             '## 섭외 목적별 페이지']
    lines += [f'- [{p["h1"]}]({BASE}/casting/{p["slug"]}/): {p["desc"]}' for p in PAGES]
    lines += [f'- [게임·더빙 성우 섭외]({BASE}/casting/game-dubbing/)', f'- [Korean voice actor (English)]({BASE}/en/)', f'- [韓国語ナレーター (日本語)]({BASE}/ja/)', '',
              '## 샘플', f'- [작품별 음성 샘플]({BASE}/voices/)', f'- [장르별 샘플: 게임]({BASE}/genre/game/), [광고]({BASE}/genre/commercial/), [내레이션]({BASE}/genre/narration/), [화면해설]({BASE}/genre/audio-description/)', '',
              '## 녹음 의뢰', f'- 홈페이지 녹음 의뢰 양식: {BASE}/#booking', f'- 이메일: {EMAIL}', '- 사용 매체·기간·분량·일정을 보내면 일정과 견적을 이메일로 안내.']
    (dist / 'llms.txt').write_text('\n'.join(lines) + '\n', encoding='utf-8')


def _rss(dist):
    """네이버 서치어드바이저에 제출할 RSS. 섭외·작품·장르 페이지를 글처럼 나열."""
    items = []
    for f in sorted(dist.glob('casting/*/index.html')) + sorted(dist.glob('voices/*/index.html')) + sorted(dist.glob('genre/*/index.html')) + [dist / 'en/index.html']:
        if not f.exists():
            continue
        t = f.read_text(encoding='utf-8')
        ti = re.search(r'<title>(.*?)</title>', t, re.S)
        de = re.search(r'<meta name="description" content="([^"]*)"', t)
        if not ti:
            continue
        link = BASE + '/' + str(f.parent.relative_to(dist)).replace('\\', '/') + '/'
        items.append(f'<item><title>{ti.group(1).strip()}</title><link>{link}</link><guid>{link}</guid><description>{de.group(1) if de else ""}</description></item>')
    now = datetime.datetime.utcnow().strftime('%a, %d %b %Y %H:%M:%S +0000')
    (dist / 'rss.xml').write_text('<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>김디도 성우 · Titus Kim</title>'
                                  f'<link>{BASE}/</link><description>김디도 성우의 음성 샘플과 섭외 페이지</description><language>ko</language><lastBuildDate>{now}</lastBuildDate>'
                                  + ''.join(items) + '</channel></rss>\n', encoding='utf-8')
