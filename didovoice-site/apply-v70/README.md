# didovoice.com v70 적용본 — 배포 전 확인용

2026-12-01 기준 공개 사이트(v69)를 그대로 받아 아래만 바꿨습니다. **배포하지 않았습니다.**

## 바뀐 파일
| 파일 | 변경 |
|---|---|
| `index.html` | `sample-cards.css` 연결 1줄 추가, `app.js?v=69→70` |
| `app.js` | 샘플 그룹에 `data-cat` 속성 추가(1곳), `samples.json?v=69→70` |
| `sample-cards.css` | **새 파일** — 화면해설·광고·내레이션 목록을 캐릭터 섹션 같은 이미지 카드로 |
| `samples.json` | Instagram 출처 썸네일 130개 → 보정본, 제목 4건 수정 (샘플 수 변화 없음) |
| `images/enhanced/*.webp` | **새 폴더** — 보정 썸네일 130장 |

자세한 변경: `코드변경.diff`, `samples-변경.txt` / 화면: `미리보기/`

## 적용 방법
이 폴더의 파일을 사이트 폴더(dist)에 같은 경로로 덮어쓴 뒤 Sites 에서 배포.
되돌리기: `sample-cards.css` 링크 줄만 지우면 목록이 원래 모양으로, `samples.json` 을 이전 것으로 돌리면 썸네일이 원래대로.

## 적용 안 한 것
- 공식 로고 SVG(위키미디어): 이 작업 환경에서 다운로드가 차단돼 미적용. 주소는 `../thumbnail-v2/official-logos.json`.
- 캐릭터 섹션의 세로 카드 이미지는 잘릴 수 있어 건드리지 않음.
- 제목 5건 중 `ig-CUueStqJCiY`(캐논 내레이션)는 v69 에서 이미 빠져 있어 해당 없음.
