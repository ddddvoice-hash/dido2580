# Claude 수정 사항 패치 (버전 상관없이 적용)

사이트가 계속 바뀌어도(v73, v74 …) 그대로 적용되는 스크립트입니다. 파일을 통째로 덮어쓰지 않고 필요한 부분만 바꿉니다.

## 적용 (PC의 Claude Code 또는 Codex에 붙여넣기)
```
저장소 ddddvoice-hash/dido2580 (브랜치 ccr-26d7fd38-fcn429) 의 didovoice-site/patch 폴더를 받아서
python apply.py <사이트 dist 폴더> 를 실행하고, 결과를 미리보기로 확인한 뒤 Sites 로 배포해줘.
```

## 하는 일
- 화면해설·광고·내레이션 목록 → 이미지 카드 (`sample-cards.css`, app.js 한 곳에 `data-cat`)
- Instagram 출처 썸네일 130장 → 보정본 (`images/enhanced/`)
- 번호뿐이던 제목 48개 → 실제 제품·주제명 (음성 받아쓰기로 확인)
- 톤 태그 94개 추가 — 이미 태그가 있는 샘플은 건드리지 않음
- 장르별 60초 데모릴 4개 → `media/`
- 캐시 버전 +1

두 번 실행해도 중복 적용되지 않습니다. v73 공개본으로 시험: 제목 48 · 태그 94 · 썸네일 130 적용, 화면 오류 없음.

## 2026-12-03 추가 (섭외 검색)
- 섭외 목적별 페이지 5개 `/casting/{commercial,audio-description,corporate-narration,infomercial,male-voice}/` + `/en/`, `/ja/` (`casting_pages.py`)
  - Codex가 만든 페이지(`/casting/`, `game-dubbing`, `narration-accessibility`)는 덮어쓰지 않고, `/casting/` 에 링크만 추가
- 홈: 제목·섭외 링크 줄·hreflang·인물 구조화 데이터 보강 / `llms.txt`, `rss.xml`, sitemap 수정일
- 카드 이미지 복구: app.js 가 `brandImage` 만 보던 것을 `brandImage || image` 로 (카드 186개가 제목만 나오던 문제)
- `sample-cards.css` 는 더 이상 통째로 덮어쓰지 않음: 사이트에 있는 파일 끝의 `dido-patch` 구역만 `sample-cards-extra.css` 로 교체

## 2026-12-03 추가 (샘플 골라 공유)
- 섭외 페이지에 `모아 듣기에 담기` + 아래 공유 바(메모·메시지 복사·메일·미리보기) — `casting-pick.js`
- 검토 전용 페이지 `/pick/?s=id,id&m=메모` (고른 샘플만, 이어 듣기, 견적 요청) — `pick/index.html`, `pick.js`
- 홈 '목록 공유'도 `/pick/` 로

## 2026-12-03 추가 (한 줄 오디션)
- `/audition/` PD 모드(테이크 비교·선택·톤 메모·감독에게 보내기·그 톤으로 의뢰), 받는 사람 화면, 팬 모드 `?mode=fan`
- 데이터 `auditions.json` (사이트에 있으면 없는 문장만 추가), 테이크 음성 `media/audition/`
- 홈 의뢰 양식에 선택 테이크 자동 입력 `audition-booking.js` (`?audition=<문장>:<테이크>&note=`)

## 2026-12-03 추가 (대본 계산기 · 캐스팅 시트)
- `/script/` 대본 길이 계산기: 김디도 실제 녹음 70여 개에서 잰 말 속도로 읽는 시간, 15·20·30·60초 맞춤, 분야·분위기 추정, 어울리는 샘플 3개, "이 대본으로 견적 요청"(의뢰 양식에 계산 결과·대본 자동 입력). 대본은 서버로 보내지 않음
- `/sheet/` 인쇄용 캐스팅 시트(A4): 고른 샘플마다 QR, 전체 듣기 QR, 메모. /pick/·섭외 페이지 공유 바에서 연결
- `audition-booking.js` v2: 대본 계산 결과 입력, `brief=commercial|other` 작업 유형 선택(app.js 는 character·narration 만 처리)
