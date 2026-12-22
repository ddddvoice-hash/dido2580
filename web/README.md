# web — 아티팩트용 JS 포트

`saju/` 파이썬 패키지를 브라우저에서 그대로 돌리기 위한 포트입니다. 조선식
만세력 아티팩트가 이 엔진으로 명식을 세웁니다.

* `page/index.html` — 아티팩트 본문. `engine.js` 와 `manse.json` 을 함께 올립니다.
* `engine/engine-1..9.js` — 엔진. 이어 붙여 `engine.js` 로 만듭니다.
* `engine/dump.py` — 파이썬의 정적 표(절기·표준시 이력·오행·신살·나라…)를
  `tables.json` 으로 뜹니다. 아티팩트에는 `manse.json` 이라는 이름으로 올립니다.

## 만들기

```sh
python3 web/engine/dump.py web/page/manse.json
cat web/engine/engine-{1,2,3,4,5,6,7,8,9}.js > web/page/engine.js
```

`manse.json` 과 `engine.js` 는 만들어지는 파일이라 저장소에 두지 않습니다.

## 두 엔진이 같은 답을 내는지 보기

파이썬이 기준이고, JS 가 거기에 맞춥니다. 같은 입력을 두 엔진에 넣고 필드를
하나하나 맞대어 봅니다.

```sh
# 명식·지표·여덟 영역·시기
python3 web/engine/runpy.py cases.json py.json
node     web/engine/runjs.js cases.json js.json
python3 web/engine/diff3.py py.json js.json cases.json

# 총평·지나온 대운·신년운세·가까이할 것·토정비결·궁합·음력
python3 web/engine/runpy2.py cases-n.json n-py.json
node     web/engine/runjs2.js cases-n.json n-js.json
python3 web/engine/diffn.py  n-py.json n-js.json cases-n.json

# 음력만 따로 (JS 안에서 설날·윤달·왕복을 본다)
node web/engine/lunartest.js
```

## 포트에서 특히 조심한 것

* **파이썬 3.12+ 의 `sum()`** 은 부동소수점에 Neumaier 보정합을 씁니다. 왼쪽부터
  순진하게 더하면 끝자리가 갈리므로 `psum()` 을 씁니다.
* **`round()` 와 `f"{x:.Nf}"`** 는 값의 정확한 2진 표현을 보고 동점일 때만 짝수
  쪽으로 갑니다. `toFixed` 는 올림 쪽이라 `pyround()` 로 맞춥니다. 페이지가
  따로 `Math.round` 를 쓰면 같은 점수가 56과 57로 갈립니다.
* **`%`** 는 파이썬에서 늘 0 이상이고 JS 에서는 부호를 따라갑니다.
* **표준시 전이 시각**은 정수 초까지 정확해야 합니다. 1초라도 늦게 적으면 JS 가
  그 틈을 '건너뛴 시각'으로 오해합니다. 실제로 1912-01-01 00:30(한국)에서
  대운수가 2.01 대신 2.00 으로 나왔습니다.
* **영역을 훑는 차례**가 총평에 들어갑니다. `all_domains()` 가 내놓는 차례를
  `DOMAIN_ORDER` 배열 순서로 그대로 지켜야 합니다.
