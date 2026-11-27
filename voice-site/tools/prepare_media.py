"""원본 녹음 폴더에서 사이트용 음원·썸네일·파형(samples.json)을 만듭니다.

사용법 (Windows PowerShell 예시):
    python voice-site/tools/prepare_media.py "C:/Users/.../MYBOX" --portrait "work/library/다운로드 (11).jpeg" --resume "work/library/Titus-Kim-Resume.pdf"

필요: ffmpeg, ffprobe (PATH 에 있어야 함)
샘플 목록(파일명 매칭 키 포함)은 아래 ROWS 에서 수정합니다.
"""
from __future__ import annotations

import argparse
import array
import concurrent.futures
import json
import math
import shutil
import subprocess
import sys
from pathlib import Path

SITE = Path(__file__).resolve().parent.parent
MEDIA_EXT = {'.mp4', '.mov', '.mkv', '.webm', '.m4v', '.avi', '.mp3', '.wav', '.m4a', '.aac', '.flac', '.ogg'}
MAX_SEC = 60

# id, 파일명 일부(매칭 키), 장르, 작품명, 배역/용도, 톤(쉼표 구분), 대표 샘플 여부
ROWS = [
    ('trickster', '데바데-K-POP', '게임', 'Dead by Daylight', '트릭스터 · 학지운', '강렬한,광기,캐릭터', True),
    ('manju', '만쥬맛 쿠키', '게임', '쿠키런: 킹덤', '만쥬맛 쿠키', '개성 있는,코믹,캐릭터', True),
    ('tuxedo', '턱시도가면 (', '애니·특촬', '달의 요정 세일러문', '턱시도 가면', '부드러운,로맨틱,청년', True),
    ('buggy', '미치광이 30대', '애니·특촬', '원피스', '버기', '광기,코믹,악역', False),
    ('shinchan', '【짱구는 못말려】', '애니·특촬', '짱구는 못말려', '어른 맹구', '캐릭터,코믹', False),
    ('warrior', '강인한 전사', '게임', '카오스 온라인', '강인한 전사', '강렬한,중저음,전사', False),
    ('monster', '괴물 (하스스톤)', '게임', '하스스톤', '괴물 캐릭터', '괴물,거친,강렬한', False),
    ('ranger', '파워레인져.mp4', '애니·특촬', '파워레인저', '특촬 캐릭터 더빙', '청년,캐릭터,액션', False),
    ('fairytail', '묵직하고 압도적인', '애니·특촬', '페어리 테일', '묵직하고 압도적인 캐릭터', '중저음,강렬한,카리스마', False),
    ('nintendo', '닌텐도 스위치 TVCM', '광고', 'Nintendo Switch', 'TVCM', '밝은,경쾌한,친근한', True),
    ('somersby', '싱그러운 느낌', '광고', '써머스비', 'TVCM', '싱그러운,밝은,자연스러운', False),
    ('adidas', '호흡이 가쁜 젊은', '광고', '아디다스', '스포츠 광고', '에너지,호흡,청년', False),
    ('maxim', 'Young N Natural', '광고', '맥심', 'TVCM', '자연스러운,청년,편안한', False),
    ('posco', '히말라야 정상의', '광고', '포스코', 'TVCM', '단단한,결의,중저음', False),
    ('toyota', '토요타.mp4', '광고', '토요타', 'TVCM', '광고,브랜드', False),
    ('pokemon', '포켓몬 놀이공원 Ver.1', '광고', '포켓몬 놀이공원', '피카츄 롤러코스터 TVCM', '밝은,경쾌한,장난감', False),
    ('mbc', 'MBC 다큐스페셜', '내레이션', 'MBC 다큐스페셜', '방송 다큐멘터리', '차분한,신뢰감,다큐', True),
    ('kakaogames', '젊고 신뢰감 있는', '내레이션', '카카오게임즈', '기업·브랜드 내레이션', '청년,신뢰감,또렷한', False),
    ('canon', '편안하고 내츄럴 (캐논).', '내레이션', '캐논', '제품 소개 내레이션', '편안한,자연스러운,담백한', False),
    ('dad', '다정한 NA 아빠랑', '내레이션', '아빠랑', '서비스 소개', '다정한,따뜻한,친근한', False),
    ('ytn', 'YTN 캠페인', '내레이션', 'YTN 캠페인', '캠페인 내레이션', '차분한,메시지,신뢰감', False),
    ('disney', '모험을 떠나는 느낌', '방송 스팟', '디즈니 주니어', '모험을 떠나는 느낌', '모험,경쾌한,에너지', False),
    ('disney-play', '발랄한 애니메이션', '방송 스팟', '디즈니 주니어', '발랄한 애니메이션 스팟', '발랄한,친근한,밝은', False),
    ('baemin', '배달의 민족.mp4', 'ARS', '배달의민족', '전화 안내 음성', '친근한,또렷한,안내', False),
]


def probe(args: list[str]) -> str:
    return subprocess.run(['ffprobe', '-v', 'error', *args], capture_output=True, text=True).stdout.strip()


def build(row, files: list[Path]) -> dict:
    sid, match, cat, title, role, tags, featured = row
    hits = [p for p in files if match in p.name]
    if not hits:
        raise FileNotFoundError(f'[{sid}] "{match}" 가 포함된 음원/영상 파일이 없습니다')
    if len(hits) > 1:
        print(f'  ! [{sid}] 매칭 {len(hits)}개 → {hits[0].name} 사용', file=sys.stderr)
    src = hits[0]

    raw = probe(['-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', str(src)])
    duration = float(raw) if raw and raw != 'N/A' else float(MAX_SEC)
    length = min(duration, MAX_SEC)

    dest = SITE / 'media' / f'{sid}.mp3'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(src), '-t', f'{length}', '-vn', '-ac', '2',
                    '-ar', '44100', '-b:a', '128k', str(dest)], check=True)

    image = None
    if probe(['-select_streams', 'v', '-show_entries', 'stream=index', '-of', 'csv=p=0', str(src)]):
        thumb = SITE / 'images' / f'{sid}.jpg'
        r = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{min(3, duration / 3)}', '-i', str(src),
                            '-frames:v', '1', '-vf', 'scale=640:-2', '-q:v', '4', str(thumb)])
        if r.returncode == 0 and thumb.exists():
            image = f'images/{sid}.jpg'

    pcm = subprocess.check_output(['ffmpeg', '-v', 'error', '-i', str(dest), '-ac', '1', '-ar', '4000', '-f', 'f32le', '-'])
    values = array.array('f', pcm)
    n = 64
    step = max(1, len(values) // n)
    peaks = []
    for i in range(n):
        chunk = values[i * step:(i + 1) * step]
        peaks.append(math.sqrt(sum(x * x for x in chunk) / len(chunk)) if chunk else 0.0)
    top = max(peaks) or 1

    return dict(id=sid, category=cat, title=title, role=role, tags=tags.split(','), featured=featured,
                src=f'media/{sid}.mp3', image=image, duration=round(length, 2), excerpt=duration > MAX_SEC,
                wave=[round(max(0.07, x / top), 3) for x in peaks], sourceFile=str(src))


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument('source', type=Path, help='원본 녹음 폴더 (예: .../MYBOX)')
    ap.add_argument('--portrait', type=Path, help='프로필 사진 → images/portrait.jpg')
    ap.add_argument('--resume', type=Path, help='프로필 PDF → Titus-Kim-Resume.pdf')
    a = ap.parse_args()

    for tool in ('ffmpeg', 'ffprobe'):
        if not shutil.which(tool):
            sys.exit(f'{tool} 를 찾을 수 없습니다. 설치 후 PATH 에 추가하세요.')
    for d in ('media', 'images'):
        (SITE / d).mkdir(parents=True, exist_ok=True)

    files = [p for p in a.source.rglob('*') if p.is_file() and p.suffix.lower() in MEDIA_EXT]
    print(f'원본 미디어 {len(files)}개 검색됨')

    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        futures = [pool.submit(build, row, files) for row in ROWS]
    samples, errors = [], []
    for row, fut in zip(ROWS, futures):
        try:
            samples.append(fut.result())
        except Exception as e:  # 하나가 실패해도 나머지는 계속 (목록에는 남겨 둠)
            errors.append(str(e))
            sid, _, cat, title, role, tags, featured = row
            samples.append(dict(id=sid, category=cat, title=title, role=role, tags=tags.split(','),
                                featured=featured, src=f'media/{sid}.mp3', image=None))

    # 원본 경로가 담긴 매핑은 공개 폴더 밖(tools/)에만 저장 — 배포 금지
    (SITE / 'tools' / 'source-map.local.json').write_text(json.dumps(samples, ensure_ascii=False, indent=2), encoding='utf-8')
    public = [{k: v for k, v in s.items() if k != 'sourceFile'} for s in samples]
    (SITE / 'samples.json').write_text(json.dumps(public, ensure_ascii=False), encoding='utf-8')

    if a.portrait:
        shutil.copy2(a.portrait, SITE / 'images' / 'portrait.jpg')
    if a.resume:
        shutil.copy2(a.resume, SITE / 'Titus-Kim-Resume.pdf')

    mb = sum(p.stat().st_size for p in (SITE / 'media').glob('*.mp3')) / 1e6
    print(json.dumps({'samples': len(samples), 'minutes': round(sum(s.get('duration', 0) for s in samples) / 60, 1),
                      'audio_mb': round(mb, 1), 'errors': errors}, ensure_ascii=False, indent=2))
    if errors:
        sys.exit(1)


if __name__ == '__main__':
    main()
