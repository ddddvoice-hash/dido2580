"""dist/samples.json 의 썸네일을 새 카드 이미지로 교체합니다.
사용: python apply_cards.py <dist 폴더 경로>
- images/cards/*.webp 를 dist/images/cards/ 로 복사
- card-map.json 의 id 와 일치하는 샘플만 image 경로를 바꿈 (다른 샘플·새로 추가된 샘플은 그대로)
"""
import json, shutil, sys
from pathlib import Path
here = Path(__file__).resolve().parent
dist = Path(sys.argv[1]).resolve()
(dist / 'images' / 'cards').mkdir(parents=True, exist_ok=True)
for f in (here / 'images' / 'cards').glob('*.webp'):
    shutil.copy2(f, dist / 'images' / 'cards' / f.name)
m = json.loads((here / 'card-map.json').read_text(encoding='utf-8'))
sp = dist / 'samples.json'
data = json.loads(sp.read_text(encoding='utf-8'))
n = 0
for s in data:
    if s.get('id') in m:
        s['image'] = m[s['id']]; n += 1
sp.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
print(f'{n}개 썸네일 교체, 카드 {len(m)}개 복사. samples.json 캐시 버전(?v=)을 올려 주세요.')
