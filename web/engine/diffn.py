"""두 엔진의 새 층 출력을 맞대어 본다."""
import json
import sys
from collections import Counter

a = json.load(open(sys.argv[1], encoding="utf-8"))
b = json.load(open(sys.argv[2], encoding="utf-8"))
cases = json.load(open(sys.argv[3], encoding="utf-8"))
assert len(a) == len(b) == len(cases)

kinds = Counter()
shown = 0
total = 0


def walk(x, y, path, case_i):
    global shown, total
    if isinstance(x, dict) and isinstance(y, dict):
        for k in sorted(set(x) | set(y)):
            walk(x.get(k, "<없음>"), y.get(k, "<없음>"), f"{path}.{k}", case_i)
        return
    if isinstance(x, list) and isinstance(y, list):
        if len(x) != len(y):
            total += 1
            kinds[f"{path}[길이]"] += 1
            if shown < 12:
                shown += 1
                print(f"[{case_i}] {path} 길이 py={len(x)} js={len(y)}")
            return
        for i, (xi, yi) in enumerate(zip(x, y)):
            walk(xi, yi, f"{path}[{i}]", case_i)
        return
    if x != y:
        total += 1
        kinds[path.split("[")[0]] += 1
        if shown < 12:
            shown += 1
            print(f"[{case_i}] {path}\n   py={x!r}\n   js={y!r}")


for i, (x, y) in enumerate(zip(a, b)):
    walk(x, y, "", i)

print(f"\n차트 {len(a)}개, 불일치 필드 {total}개, 종류 {len(kinds)}개")
for k, n in kinds.most_common(15):
    print(f"  {n:6}  {k}")
