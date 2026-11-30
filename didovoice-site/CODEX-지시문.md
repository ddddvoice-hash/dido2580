# didovoice.com — 원인과 Codex 지시문 (2026-11-30 갱신)

## 원인: 배포는 되고 있는데, 도메인이 옛 버전을 가리키고 있음

| 주소 | 버전 | 샘플 수 | 상태 |
|---|---|---|---|
| `d.tituskim.chatgpt.site` (Codex 최신 배포) | v22 | 171개 (하스스톤 라카니슈·촛불수염, 페어리 테일 히비키, 세일러문 레온 등 추가) | 최신 |
| `didovoice.com` | v16·v18 | 162개 | **예전 버전에 멈춰 있음** |
| `titus-kim-voice-studio.tituskim.chatgpt.site` | — | — | `d.tituskim.chatgpt.site` 로 이동(307) |

즉 Codex에서 배포하면 **chatgpt.site 에만 올라가고 didovoice.com 은 따라오지 않습니다.**
didovoice.com 은 Cloudflare를 거쳐 예전에 올린 사본을 계속 보여주고 있습니다.
그래서 "배포해줘"를 해도 didovoice.com 은 바뀌지 않았고, 승인창 문제도 아니었습니다.

> ⚠️ 이전에 드린 수정 파일(v16 기반)을 그대로 덮어쓰면 Codex가 추가한 샘플 9개가 사라집니다.
> 이 폴더의 파일은 **최신 v22 기준으로 다시 만든 것(v23)** 이니 이것만 쓰세요.

---

## 지시문 1 — 도메인 연결 (가장 먼저)

```
didovoice.com 이 최신 배포(d.tituskim.chatgpt.site, v22)가 아니라
예전 버전(style.css?v=16, 샘플 162개)을 보여주고 있어.
1. 이 sites 프로젝트(appgprj_6b0921bb46fc81918c728a867c1ee885)에 커스텀 도메인
   didovoice.com 과 www.didovoice.com 이 연결돼 있는지 확인하고, 안 돼 있으면 연결해줘.
2. 연결에 필요한 DNS 레코드(CNAME/A/TXT)를 알려줘. 내가 도메인 업체(Cloudflare)에서 바꿀게.
3. 지금 didovoice.com 이 어디(어느 프로젝트/호스팅)를 가리키는지도 알려줘.
```

## 지시문 2 — 내용 수정 (최신 v22 기준)

```
dist 에서 다음을 수정하고 배포해줘.
1. samples.json 제목 수정
   - id "ig-DKPZXQ4v-of": "https://golagola.co.kr/" → "golagola"
   - id "ig-Dd9L0ISSR5G": "화면해설대한민국정부" → "대한민국정부 화면해설"
   - id "ig-DEUrMuiy5zh": "etri" → "ETRI"
   - id "ig-C3m3fqhL9S4": "sk렌터카" → "SK렌터카"
   - id "ig-CUueStqJCiY": "캐논 내레이션" → "캐논 · 02"
2. style.css 맨 끝에 추가:
   @media (max-width:1100px){.portrait-side{display:none}}
3. 캐시 갱신: app.js 의 samples.json?v=22 → v=23,
   index.html 의 style.css?v=22 → v=23, app.js?v=22 → v=23
```
(또는 이 폴더의 `index.html`, `style.css`, `app.js`, `samples.json` 4개로 덮어써도 같습니다.)

## 지시문 2-1 — 섭외 전환 기능 추가 (growth.js)

```
이 파일(growth.js)을 dist/growth.js 로 추가하고,
index.html 의 booking.js 스크립트 태그 바로 뒤에
<script src="growth.js?v=1" defer></script> 를 넣어줘.
style.css 맨 끝에는 아래 CSS를 추가해줘. 그리고 배포해줘.
(growth.js 내용과 CSS는 Claude가 준 didovoice-site 폴더의 파일 그대로)
```
기능: 플레이어 "이 목소리로 의뢰" 버튼(들은 샘플 자동 입력), 샘플 링크 공유(`?s=샘플id`),
재방문 이어듣기, 3개 청취 시 1회 의뢰 안내, GA4 이벤트. 자세한 내용은 `성장전략.md`.
※ 이 폴더의 `index.html`·`style.css` 에는 이미 반영돼 있으니, 4개 파일 + `growth.js` 로 덮어쓰면 한 번에 끝납니다.

## 지시문 2-2 — 시각 효과 (effects.js / effects.css)

```
effects.js 와 effects.css 를 dist 에 추가하고,
index.html 의 style.css 링크 뒤에 <link rel="stylesheet" href="effects.css?v=1">,
growth.js 스크립트 뒤에 <script src="effects.js?v=1" defer></script> 를 넣고 배포해줘.
```
효과: 히어로 등장 애니메이션·강조 단어 빛 흐름·소리에 반응하는 음파 배경·마우스 따라오는 빛,
사진/대표 카드 3D 기울기와 빛 반사, 스크롤 등장, 재생 중 이퀄라이저·맥동 링, 버튼 물결·자석 효과,
플레이어 파형 춤, 상단 스크롤 진행 막대. '동작 줄이기' 설정 사용자와 터치 기기에서는 무거운 효과가 꺼집니다.
문제가 생기면 두 줄만 지우면 원래대로 돌아갑니다.

### 한 번에 끝내기
이 폴더의 `index.html`, `style.css`, `app.js`, `samples.json`, `growth.js`, `effects.js`, `effects.css`
7개를 dist 에 덮어쓰고 배포하면 지시문 2 · 2-1 · 2-2 가 모두 반영됩니다.

## 지시문 3 — 다음 개선 (자료·결정 필요)

```
4. 녹음 의뢰 양식이 mailto 방식이라 메일 앱이 없으면 전송 안 됨.
   Formspree(또는 Tally/구글폼) 서버 접수로 바꾸고 cjhunters@naver.com 으로 알림.
5. Instagram/YouTube 링크 샘플(146개)은 사이트 안에서 재생 안 됨.
   장르별 대표 3~5개부터 mp3(최대 60초)로 바꿔 사이트 안에서 재생되게 해줘.
6. "홈쇼핑·인포머셜 샘플 · 01~40" 처럼 번호만 있는 샘플은 제품명으로 바꾸거나 숨겨줘.
```

## 배포 후 확인
배포가 끝나면 Claude에게 "확인해줘"라고 하면 didovoice.com 에서
`style.css?v=23`, 샘플 171개, 제목 5건이 반영됐는지 바로 점검합니다.
