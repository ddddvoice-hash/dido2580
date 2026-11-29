# didovoice.com 수정 — Codex에 그대로 붙여넣을 지시문

이 폴더의 파일 4개는 2026-11-28 기준 didovoice.com 실서버 파일에 아래 수정을 반영한 것입니다.
`index.html`, `style.css`, `app.js`, `samples.json` 을 프로젝트의 `dist/` 같은 이름 파일에 덮어쓰고 배포하면 됩니다.
(음원·이미지·다른 js 파일은 건드리지 않았습니다.)

---

## 붙여넣기용 지시문 (A: 이미 반영된 수정 — 파일 덮어쓰기)

```
dist 폴더에서 다음을 수정하고 배포해줘.

1. samples.json 제목 수정
   - id "ig-DKPZXQ4v-of": "https://golagola.co.kr/" → "golagola"
   - id "ig-Dd9L0ISSR5G": "화면해설대한민국정부" → "대한민국정부 화면해설"
   - id "ig-DEUrMuiy5zh": "etri" → "ETRI"
   - id "ig-C3m3fqhL9S4": "sk렌터카" → "SK렌터카"
   - id "ig-CUueStqJCiY": "캐논 내레이션" → "캐논 · 02"
2. style.css 맨 끝에 추가:
   @media (max-width:1100px){.portrait-side{display:none}}
   (사진 오른쪽 세로 글씨 "성우 김디도"가 태블릿·모바일에서 화면 끝에 붙는 문제)
3. 캐시 갱신: app.js의 samples.json?v=15 → v=16,
   index.html의 style.css?v=16 → v=17, app.js?v=18 → v=19
```

## 붙여넣기용 지시문 (B: 결정·자료가 필요한 수정)

```
4. www.didovoice.com 이 502 오류로 열리지 않음.
   도메인 DNS에 www CNAME(또는 리다이렉트)을 추가해서 didovoice.com 으로 연결해줘.

5. 녹음 의뢰 양식이 mailto 방식이라 PC에 메일 앱이 없으면 의뢰가 전송되지 않음.
   양식 제출을 Formspree(또는 Tally/구글폼) 같은 서버 접수 방식으로 바꾸고,
   접수되면 cjhunters@naver.com 으로 알림이 오게 해줘. 실패 시 지금의 '복사' 방식을 대체 수단으로 유지.

6. 샘플 162개 중 137개가 Instagram 링크라 사이트 안에서 재생되지 않음.
   각 장르별 대표 3~5개부터 mp3(최대 60초)로 변환해 media/ 에 넣고
   samples.json 에 src, duration, wave 를 채워서 사이트 안에서 재생되게 해줘.

7. 이름이 번호뿐인 샘플("홈쇼핑·인포머셜 샘플 · 01~40", "광고 샘플 · 01~05",
   "기타 영상 샘플 · 01~02", "내레이션 샘플 · 01~02")은 작품/제품명으로 바꾸거나,
   알 수 없으면 목록에서 숨겨줘.
```

## 직접 해 주셔야 하는 것
- 6번: Instagram 릴스 원본 영상 파일 (또는 다운로드 권한)
- 7번: 번호만 붙은 샘플들의 실제 작품·제품명
- 5번: Formspree 등 양식 서비스 가입 (무료 플랜 가능)
