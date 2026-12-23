# -*- coding: utf-8 -*-
"""아티팩트 한 벌을 바깥에 올릴 수 있는 쪽으로 뽑는다.

  python3 build-standalone.py                 → standalone.html (모두 안에)
  python3 build-standalone.py <주소앞머리>     → ../hosted/index.html (짐은 바깥에)


아티팩트 안에서는 로그인한 사람만 산신령에게 여쭐 수 있다. 로그인 없이
여쭈려면 모델을 내주는 자리가 따로 있어야 하므로, 그런 곳(WeInc)에 올릴
수 있도록 바깥 파일을 모두 안으로 들여 한 장으로 만든다.

손으로 옮기지 않는다. 원본을 고치면 여기서 다시 뽑으면 된다.
"""
import base64, io, json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
def rd(n):   return io.open(os.path.join(HERE, n), encoding="utf-8").read()
def b64(n):
    with open(os.path.join(HERE, n), "rb") as f:
        return "data:image/jpeg;base64," + base64.b64encode(f.read()).decode("ascii")

def sub(s, old, new, n=1):
    assert s.count(old) == n, "%d != %d : %r" % (s.count(old), n, old[:70])
    return s.replace(old, new)

src = rd("index.html")

# ① 만세력 표를 안으로. 밖에서 읽어 오던 자리를 이미 가진 값으로 바꾼다.
src = sub(src, '''  fetch("manse.json").then(function (r) {
    if (!r.ok) throw new Error("HTTP " + r.status);
    return r.json();
  }).then(function (data) {''',
'''  Promise.resolve(globalThis.__MANSE__).then(function (data) {''')

# ② 엔진도 안으로.
src = sub(src, '<script src="engine.js"></script>', "")

# ③ 그림 두 장은 자리만 잡아 둔다 — 아래에서 벌에 맞게 채운다.
src = src.replace("banner.jpg", "__BANNER__")
src = src.replace("dosa.jpg", "__DOSA__")

# ④ 여쭙는 길. 아티팩트의 claude.use("sample") 은 그곳에서만 있다.
#    올린 쪽에서는 window.claude.stream / complete 가 그 자리를 대신하고,
#    값은 쪽 주인이 치르므로 보는 사람은 로그인할 일이 없다.
#    언제 들어오는지 모르므로 부팅 때 정하지 않고, 누를 때 본다.
src = sub(src, """  (function () {
    if (typeof claude === "undefined" || !claude || typeof claude.use !== "function") return;
    SAMPLE_DONE = false;
    claude.use("sample").then(function (s) {
      SAMPLE = s || null; SAMPLE_DONE = true;
      SAMPLE_WAIT.splice(0).forEach(function (fn) { fn(); });
    }, function () {
      SAMPLE = null; SAMPLE_DONE = true;
      SAMPLE_WAIT.splice(0).forEach(function (fn) { fn(); });
    });
    claude.use("downloads").then(function (d) {
      SAVER = d || null;
      SAVER_WAIT.splice(0).forEach(function (fn) { fn(); });
    }, function () { SAVER = null; });
  })();""",
"""  /* 올린 쪽에서는 주인 몫으로 답을 받아 오므로 보는 사람이 로그인하지
     않는다. 그 자리가 언제 들어오는지 모르니 부팅 때 정하지 않고, 부를 때
     본다. 모양은 아티팩트의 sample 과 맞추어 두어 아래 코드가 그대로 돈다. */
  function LIVE() {
    var c = globalThis.claude;
    if (!c) return null;
    if (typeof c.stream === "function" || typeof c.complete === "function") return c;
    return null;
  }
  SAMPLE = function (msgs, opts) {
    var c = LIVE();
    if (!c) return Promise.reject({ code: "not_granted", message: "" });
    var onText = opts && opts.onText, seen = "";
    if (typeof c.stream === "function") {
      return new Promise(function (ok, no) {
        c.stream(msgs, function (piece, soFar) {
          seen = soFar || (seen + (piece || ""));
          if (onText) { try { onText({ text: seen }); } catch (e) {} }
        }, { model: "sonnet" }).then(function (res) {
          var t = (typeof res === "string" && res) || (res && res.text) || seen;
          if (t) ok({ text: t }); else no({ code: "empty", message: "" });
        }, function (e) {
          if (seen) ok({ text: seen });
          else no({ code: "failed", message: (e && e.message) || "" });
        });
      });
    }
    return Promise.resolve(c.complete(msgs, { model: "sonnet" })).then(function (res) {
      return { text: (typeof res === "string" ? res : (res && res.text)) || "" };
    });
  };""")

BASE = sys.argv[1].rstrip("/") + "/" if len(sys.argv) > 1 else None

head = src[:src.index("<style>")].replace(
    '<meta name="claude:viewport-fit-sides" content="cover">\n', "")
rest = src[src.index("<style>"):]

if BASE:                      # 짐은 바깥에서 — 쪽만 가볍게 올린다
    rest = rest.replace("__BANNER__", BASE + "banner.jpg").replace("__DOSA__", BASE + "dosa.jpg")
    carry = ('<script src="%sengine.js"></script>\n'
             '<script>globalThis.__MANSE__ = fetch("%smanse.json").then(function (r) {\n'
             '  if (!r.ok) throw new Error("HTTP " + r.status);\n'
             '  return r.json();\n'
             '});</script>' % (BASE, BASE))
    out_path = os.path.join(HERE, "..", "hosted", "index.html")
else:                         # 모두 안에 — 한 장으로 선다
    rest = rest.replace("__BANNER__", b64("banner.jpg")).replace("__DOSA__", b64("dosa.jpg"))
    carry = ("<script>globalThis.__MANSE__ = %s;</script>\n<script>\n%s\n</script>"
             % (json.dumps(json.loads(rd("manse.json")), ensure_ascii=False,
                           separators=(",", ":")), rd("engine.js")))
    out_path = os.path.join(HERE, "standalone.html")

out = u"""<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
%s
%s
</head>
<body>
%s
</body>
</html>
""" % (head, carry, rest)

out_path = os.path.abspath(out_path)
io.open(out_path, "w", encoding="utf-8").write(out)
print("%s — %d KB" % (out_path, os.path.getsize(out_path) // 1024))

# ── 올릴 쪽은 한 번 더 줄인다 ──────────────────────────────────────
# 주석과 여백이 절반 가까이다. 쪽을 올릴 때는 글자 수가 곧 짐이라서
# esbuild 로 본문 글을 건드리지 않고 코드만 줄인다.
if BASE:
    import re, subprocess, tempfile
    def squeeze(text, loader):
        with tempfile.NamedTemporaryFile("w", suffix="." + loader,
                                         encoding="utf-8", delete=False) as f:
            f.write(text); tmp = f.name
        r = subprocess.run(["npx", "--yes", "esbuild", tmp, "--minify",
                            "--charset=utf8"], capture_output=True)
        os.unlink(tmp)
        if r.returncode:
            sys.stderr.write(r.stderr.decode("utf-8", "replace"))
            raise SystemExit("줄이지 못했다")
        return r.stdout.decode("utf-8")

    whole = io.open(out_path, encoding="utf-8").read()
    for tag, loader in (("style", "css"), ("script", "js")):
        pat = re.compile(r"<%s>(.*?)</%s>" % (tag, tag), re.S)
        def one(m):
            inner = m.group(1)
            if not inner.strip():
                return m.group(0)
            return "<%s>%s</%s>" % (tag, squeeze(inner, loader).strip(), tag)
        whole = pat.sub(one, whole)
    io.open(out_path, "w", encoding="utf-8").write(whole)
    print("줄인 뒤 — %d KB" % (os.path.getsize(out_path) // 1024))
