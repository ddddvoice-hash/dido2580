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
