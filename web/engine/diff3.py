import json, sys, collections
a = json.load(open(sys.argv[1], encoding="utf-8"))
b = json.load(open(sys.argv[2], encoding="utf-8"))
cases = json.load(open(sys.argv[3], encoding="utf-8"))
assert len(a) == len(b)

counts = collections.Counter()
examples = {}

def walk(path, x, y, i):
    if type(x) is not type(y) and not (isinstance(x, (int, float)) and isinstance(y, (int, float))):
        rec(path, i, f"type {type(x).__name__} vs {type(y).__name__}", x, y); return
    if isinstance(x, dict):
        for k in sorted(set(x) | set(y)):
            if k not in x or k not in y:
                rec(path, i, f"key {k} missing", x.get(k), y.get(k))
            else:
                walk(path + "." + str(k), x[k], y[k], i)
    elif isinstance(x, list):
        if len(x) != len(y):
            rec(path, i, f"len {len(x)} vs {len(y)}", x, y); return
        for j, (p, q) in enumerate(zip(x, y)):
            walk(f"{path}[{j}]", p, q, i)
    elif isinstance(x, float) or isinstance(y, float):
        if abs((x or 0) - (y or 0)) > 1e-9:
            rec(path, i, "num", x, y)
    elif x != y:
        rec(path, i, "val", x, y)

def rec(path, i, why, x, y):
    key = path.split("[")[0] + " :: " + why if why.startswith(("type","len","key")) else path.split("[")[0]
    counts[key] += 1
    if key not in examples:
        examples[key] = (i, cases[i], repr(x)[:260], repr(y)[:260])

for i, (x, y) in enumerate(zip(a, b)):
    walk("", x, y, i)

total = sum(counts.values())
print(f"차트 {len(a)}개, 불일치 필드 {total}개, 종류 {len(counts)}개\n")
for k, n in counts.most_common(40):
    i, c, px, jx = examples[k]
    print(f"[{n:5d}] {k}")
    print(f"        사례 #{i} {c['y']}-{c['mo']:02d}-{c['d']:02d} {c['h']:02d}:{c['mi']:02d} "
          f"{'남' if c['male'] else '여'} {c['place']} {c['basis']} hour={c['hourKnown']}")
    print(f"        py: {px}")
    print(f"        js: {jx}")
