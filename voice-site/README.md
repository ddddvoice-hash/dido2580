# 성우 김디도 음성 샘플 사이트

정적 웹사이트입니다. 빌드 과정 없이 이 폴더를 그대로 아무 정적 호스팅(GitHub Pages, Netlify, Vercel, Cloudflare Pages 등)에 올리면 됩니다.

## 화면 구성
- **히어로**: 이름, 소개 한 줄, "대표 샘플 연속 재생", 프로필 PDF, 샘플 수·장르 수·총 재생시간
- **대표 샘플**: `featured: true` 인 샘플을 카드로 노출
- **전체 샘플**: 장르별 그룹 목록 + 장르 탭 / 톤 태그 / 검색 필터
- **파형**: 누른 지점부터 재생, 재생 진행이 파형에 표시
- **하단 플레이어**: 이전·다음, 탐색, 끝나면 다음 샘플 자동 재생 (스페이스: 재생/정지, ←/→: 5초 이동)
- 밝은/어두운 테마, 모바일 대응

## 파일
```
index.html  style.css  app.js
data.js            사이트 정보(연락처)와 기본 샘플 목록
samples.json       prepare_media.py 가 생성 — 있으면 data.js 목록보다 우선
media/<id>.mp3     샘플 음원 (최대 60초 발췌)
images/<id>.jpg    썸네일 (영상 원본일 때만) / images/portrait.jpg 프로필 사진
Titus-Kim-Resume.pdf
tools/prepare_media.py   원본 → 음원·썸네일·파형 변환
```

## 음원 넣기 (PC에서)
```powershell
python voice-site/tools/prepare_media.py "C:/Users/.../MYBOX" `
  --portrait "work/library/다운로드 (11).jpeg" `
  --resume "work/library/Titus-Kim-Resume.pdf"
```
ffmpeg/ffprobe 가 필요합니다. 매칭 실패한 항목은 마지막에 `errors` 로 출력됩니다.
`tools/source-map.local.json` 에는 원본 경로가 들어 있으니 배포·커밋하지 마세요.

## 미리보기
```
cd voice-site
python -m http.server 8000   # → http://localhost:8000
```
(파일을 더블클릭해 열어도 동작하지만, 그 경우 samples.json 대신 data.js 목록을 씁니다.)

## 수정
- 연락처: `data.js` 의 `SITE.contact` (비워 두면 표시 안 됨)
- 샘플 추가/순서/대표 여부: `tools/prepare_media.py` 의 `ROWS` (그리고 `data.js`)
