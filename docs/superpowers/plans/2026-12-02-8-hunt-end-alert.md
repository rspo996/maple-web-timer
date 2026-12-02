# 묶음 8: 재획 끝 알림 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 재물 획득의 비약·경험치 쿠폰 아이콘 중 하나라도 보이면 켜짐으로 보고 남은 시간을 세다가, 미리 알림("재획 곧 끝나요")과 끝 알림("재획 끝났어요")을 울리는 '재획' 대상을 더한다.

**Architecture:** 새 종류 `hunt`(`src/core/hunt.js`)가 버프의 감지·숫자 읽기·시간 세기(`stepDetector`, `stepCountdown`)를 그대로 쓰고, 작은 흰 숫자(남은 분) 읽기와 끝 판정만 더한다. 템플릿 매칭은 아이콘마다 "비교에서 뺄 자리"(`skip`)와 색 확인(`fill`)을 지닐 수 있게 넓혀, 재획비·경쿠를 10분 이상·미만 두 마스크로 찾는다. 내장 아이콘·글자 모양·기준값은 실제 화면 공유 프레임에서 뽑는다.

**Tech Stack:** Vite + React(JavaScript), `node --test`, ego-browser(브라우저 시나리오·프레임 모으기).

**스펙:** `docs/superpowers/specs/2026-12-02-8-hunt-end-alert-design.md`

---

## 진행 순서와 사용자 참여

- **1부(Task 1~5): 실제 프레임 없이.** 직접 등록으로 쓸 수 있는 재획 대상까지 만든다(노란 숫자 미리 알림 + 끝 알림). 작은 숫자 읽기와 내장 아이콘은 아직 없다.
- **2부(Task 6~12): 실제 프레임으로.** Task 6은 **사용자가 재획 한 번(약 33분) 동안 화면을 공유해 줘야** 한다. 그 전까지 2부는 멈춘다. 2부의 상수(작은 숫자 글자 모양, 내장 아이콘 그림, 뺄 자리, 기준값, 색)는 **이 계획에 적은 도구가 출력한 값을 그대로 넣는다.** 도구 코드와 받아들일 기준은 여기에 다 적었다.
- **3부(Task 13~15):** 브라우저 시나리오, 사용자와 실제 화면 확인, 문서·음성.

공통:
- 브랜치 `hunt-end-alert`(이미 만듦, 설계 문서 커밋 `30c3740`).
- 커밋 메시지는 한국어로 무엇을 왜 바꿨는지 쓰고, 끝에 빈 줄 뒤 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`을 붙인다.
- 단위 시험: `npm test`. 브라우저 시나리오: 다른 터미널에서 `npm run dev:test`를 띄운 뒤 `sh tests/browser/run.sh <이름...>`.
- `$SCRATCH`: 프레임을 둘 작업 폴더(저장소 밖, 예: 세션 scratchpad). 프레임은 저장소에 넣지 않는다.

## 파일 구조

| 파일 | 할 일 |
|---|---|
| `src/core/match.js` | `skipMask(w,h,skips)` 추가: 아이콘 크기 비율 사각형들을 뺀 마스크 |
| `src/core/hunt.js` (새 파일) | 종류 `hunt` 등록, `stepMinutes`, `HUNT_UNREAD_HOLD_MS` |
| `src/core/hooks.js` | `readBuffMinutes` 훅 자리 |
| `src/core/targets.js` | `HUNT_TPL_SKIPS`(재획 아이콘 마스크), `addKindTarget`·`normalizeTarget`이 종류의 `defaultPreset`을 채움, `PRESETS.hunt`(2부) |
| `src/core/detect-core.js` | `buffMinuteBlobs`, `ocrBuffMinutes`, `BUFF_MIN_GLYPHS`(2부) |
| `src/core/preset-data.js` | `PRESET_ICONS.huntPotion`, `PRESET_ICONS.huntCoupon`(2부) |
| `src/app/detect-run.js` | `loadTpl`의 `skip`, 후보별 `fill`, 같은 그림의 마스크 후보 구분(`vid`), `tplVariants`, `readBuffMinutes`(2부) |
| `src/app/boot.js`, `src/core/voice-phrases.js` | `hunt.js` 불러오기, 훅 꽂기 |
| `src/ui/Help.jsx` | 재획 안내 |
| `tests/sim.js` | 아이콘별 `skip`·`fill`(앱과 같게) |
| `tests/skip-mask.test.js`, `tests/hunt.test.js`, `tests/hunt-target.test.js`, `tests/hunt-live.test.js` (새 파일) | 시험 |
| `tests/browser/tools/collect-hunt.mjs` (새 파일) | 프레임 모으기(ego-browser) |
| `tests/tools/hunt-frames.mjs` (새 파일) | 프레임 도구: 보기·자르기·자리 찾기·읽기·정답·글자 모양·시험 데이터 |
| `tests/fixtures/hunt-live.js`, `tests/fixtures/hunt-bar-live.js`, `tests/fixtures/hunt-timeline.js` (새 파일, 2부) | 실제 화면 시험 데이터 |
| `tests/browser/hunt.mjs` (새 파일) | 브라우저 시나리오 |
| `PRODUCT.md` | 감지 대상 표, 알림 정책 예외, 확인한 사실 |

---

# 1부: 실제 프레임 없이

### Task 1: `skipMask` — 비교에서 뺄 사각형들

**Files:**
- Modify: `src/core/match.js` (`bandMask` 바로 아래, 27행 뒤)
- Test: `tests/skip-mask.test.js` (새 파일)

- [ ] **Step 1: 실패하는 시험 쓰기**

`tests/skip-mask.test.js`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { bandMask, skipMask } from '../src/core/match.js';

test('skipMask: 가로 전체 띠 하나는 bandMask와 같다', () => {
  assert.deepEqual(skipMask(32, 32, [[0, 0.27, 1, 0.78]]), bandMask(32, 32, 0.27, 0.78));
});

test('skipMask: 오른쪽 위 사분면을 빼면 그 픽셀만 0(픽셀 가운데가 사각형 안이면 뺀다)', () => {
  assert.deepEqual([...skipMask(4, 4, [[0.5, 0, 1, 0.5]])], [1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1]);
});

test('skipMask: 사각형 여러 개는 모두 뺀다', () => {
  assert.deepEqual([...skipMask(4, 2, [[0, 0, 0.25, 1], [0.75, 0, 1, 1]])], [0, 1, 1, 0, 0, 1, 1, 0]);
});
```

- [ ] **Step 2: 실패 확인**

Run: `node --test tests/skip-mask.test.js`
Expected: FAIL, `SyntaxError: The requested module '../src/core/match.js' does not provide an export named 'skipMask'`

- [ ] **Step 3: 구현**

`src/core/match.js`의 `bandMask` 줄 바로 아래에 추가:

```js
// 비교에서 뺄 사각형들(아이콘 크기 비율 [x0,y0,x1,y1])을 뺀 마스크(1=비교함). 픽셀 가운데가 사각형 안이면 뺀다.
// 재획(묶음 8): 버프 아이콘의 가운데 노란 숫자, 왼쪽 아래 작은 분 숫자, 경험치 쿠폰의 배수 글자(×4·×3)처럼 바뀌는 자리를 뺀다
export function skipMask(w, h, skips){ const m=new Uint8Array(w*h).fill(1);
  for(const [x0,y0,x1,y1] of skips) for(let y=0;y<h;y++){ const fy=(y+0.5)/h; if(fy<y0||fy>y1) continue;
    for(let x=0;x<w;x++){ const fx=(x+0.5)/w; if(fx>=x0&&fx<=x1) m[y*w+x]=0; } }
  return m; }
```

- [ ] **Step 4: 통과 확인**

Run: `node --test tests/skip-mask.test.js`
Expected: PASS 3

- [ ] **Step 5: 커밋**

```bash
git add src/core/match.js tests/skip-mask.test.js
git commit -m "템플릿 비교에서 뺄 사각형들을 받는 skipMask 추가(재획 아이콘의 바뀌는 숫자·배수 글자용)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: 아이콘마다 `skip`·`fill`, 같은 그림의 마스크 후보 구분(앱 감지 + 시험용 흉내)

앱의 `detectTemplate`은 node 시험에서 부르지 않으므로(`src/app`), 같은 규칙을 `tests/sim.js`에도 넣고 그쪽을 시험한다.

**Files:**
- Modify: `src/app/detect-run.js` (import 11행, `loadTpl` 24~36행, `measureIn` 64~76행, `detectTemplate` 87~133행)
- Modify: `tests/sim.js` (`iconGray`, `tplOf`, `detect`)
- Test: `tests/skip-mask.test.js`

- [ ] **Step 1: 실패하는 시험 쓰기**

`tests/skip-mask.test.js` 끝에 추가:

```js
import { detect } from './sim.js';

test('sim.detect: 아이콘의 skip(뺄 자리)을 빼고 재고, 찾은 결과에 아이콘(이름)이 붙는다', () => {
  const W = 120, H = 80, img = new Float32Array(W * H); let s = 7;
  for (let i = 0; i < img.length; i++) { s = (s * 1664525 + 1013904223) % 4294967296; img[i] = (s / 4294967296) * 255; }
  const ic = new Float32Array(30 * 30);
  for (let y = 0; y < 30; y++) for (let x = 0; x < 30; x++) ic[y * 30 + x] = img[(20 + y) * W + 50 + x];
  for (let y = 15; y < 30; y++) for (let x = 0; x < 30; x++) img[(20 + y) * W + 50 + x] = 255 - img[(20 + y) * W + 50 + x];   // 화면 쪽 아래 절반이 바뀜(숫자가 바뀐 것처럼)
  const plain = detect(img, W, H, [{ gray: ic, w: 30, h: 30, crop: 0, name: 'p' }], [1], null).best;
  const skipped = detect(img, W, H, [{ gray: ic, w: 30, h: 30, crop: 0, name: 'p', skip: [[0, 0.5, 1, 1]] }], [1], null).best;
  assert.ok(plain.score < 0.6, `뺄 자리 없이 ${plain.score}`);
  assert.ok(skipped.score > 0.99, `아래 절반을 빼면 ${skipped.score}`);
  assert.deepEqual([skipped.pos.x, skipped.pos.y, skipped.ig.name], [50, 20, 'p']);
});
```

- [ ] **Step 2: 실패 확인**

Run: `node --test tests/skip-mask.test.js`
Expected: FAIL, `아래 절반을 빼면 0.0…`(sim이 `skip`을 모름)

- [ ] **Step 3: `tests/sim.js` 고치기**

import 줄을 바꾼다:

```js
import { toGray, prepTemplate, matchTemplate, matchTemplateTop, bandMask, skipMask } from '../src/core/match.js';
```

`iconGray`를 바꾼다(아이콘의 `skip`·`fill`·`fillAt`·`name`을 그대로 지니게):

```js
export function iconGray(icon) {
  if (icon.gray) return icon;
  const d = decodePng(icon.url); return { ...icon, gray: toGray(d.px, d.W * d.H), w: d.W, h: d.H, crop: icon.crop || 0 };
}
```

`tplOf`를 바꾼다:

```js
function tplOf(ig, s, k, band) {
  const m = ig.crop, iw = ig.w - 2 * m, ih = ig.h - 2 * m, T = resize(cut(ig.gray, ig.w, { x: m, y: m, w: iw, h: ih }), iw, ih, s * k);
  // ig.skip(재획 아이콘): 아이콘 크기 비율 사각형들을 빼고 비교한다(detect-run.js loadTpl과 같게). band가 있으면 그 띠도 함께 뺀다
  const mask = ig.skip ? skipMask(T.w, T.h, band ? [[0, band[0], 1, band[1]], ...ig.skip] : ig.skip) : band ? bandMask(T.w, T.h, band[0], band[1]) : undefined;
  return prepTemplate(T.g, T.w, T.h, mask);
}
```

`detect` 안의 두 줄

```js
  const okAt = preset && preset.fill ? pos => fillOk(px, W, H, pos, preset.fill, preset.fillAt) : null;
  const at = (ig, s, r) => measureAt(img, W, H, ig, s, r, band, okAt);
```

을 아래로 바꾼다:

```js
  // 색 확인은 아이콘마다 정할 수 있다(재획: 재획비·경쿠). 없으면 내장 세트의 값(detect-run.js measureIn과 같게)
  const okFor = ig => { const f = ig.fill || (preset && preset.fill); return f ? pos => fillOk(px, W, H, pos, f, ig.fillAt || (preset && preset.fillAt)) : null; };
  const at = (ig, s, r) => measureAt(img, W, H, ig, s, r, band, okFor(ig));
```

- [ ] **Step 4: 통과 확인(기존 시험 포함)**

Run: `npm test`
Expected: 모두 PASS(새 시험 포함, 실패 0)

- [ ] **Step 5: `src/app/detect-run.js` 고치기**

11행 import에 `skipMask`를 더한다:

```js
import {bandMask,diamondMask,matchTemplate,matchTemplateTop,prepTemplate,skipMask,toGray} from '../core/match.js';
```

`loadTpl`의 키·마스크·원본 크기 템플릿 조건을 바꾼다. 바꾸기 전:

```js
  const s=t.s||1, key=t.url+"@"+s+(band?"#"+band.join(","):"")+(t.shape?"#"+t.shape:""); const ca=tplCache[key]; if(ca) return ca.ready?ca:null;
```
```js
    const maskOf=(w,h)=>t.shape==='diamond'?diamondMask(w,h):band?bandMask(w,h,band[0],band[1]):undefined;
```
```js
    if(band&&k<1){ const fw=Math.max(4,Math.round(iw*s)), fh=Math.max(4,Math.round(ih*s)); full=prepTemplate(draw(fw,fh),fw,fh,maskOf(fw,fh)); }
```

바꾼 뒤:

```js
  const sk=t.skip||null, s=t.s||1, key=t.url+"@"+s+(band?"#"+band.join(","):"")+(t.shape?"#"+t.shape:"")+(sk?"#"+JSON.stringify(sk):""); const ca=tplCache[key]; if(ca) return ca.ready?ca:null;
```
```js
    // skip(재획 아이콘): 아이콘 크기 비율 사각형 [x0,y0,x1,y1]들을 빼고 비교한다. band가 있으면 그 띠도 함께 뺀다
    const maskOf=(w,h)=>t.shape==='diamond'?diamondMask(w,h):sk?skipMask(w,h,band?[[0,band[0],1,band[1]],...sk]:sk):band?bandMask(w,h,band[0],band[1]):undefined;
```
```js
    if((band||sk)&&k<1){ const fw=Math.max(4,Math.round(iw*s)), fh=Math.max(4,Math.round(ih*s)); full=prepTemplate(draw(fw,fh),fw,fh,maskOf(fw,fh)); }
```

`measureIn`의 색 확인을 후보별로 바꾼다. 바꾸기 전:

```js
  const fill=P&&!t.tpl&&P.fill;
  if(!fill) return at(matchTemplate(gray,W,H,tp));
```
```js
  const [fx,fy]=P.fillAt||[0.5,0.5], ox=(c.w*(c.s||1)*fx-tp.m)*tp.k, oy=(c.h*(c.s||1)*fy-tp.m)*tp.k;
```
```js
  for(const m of matchTemplateTop(gray,W,H,tp,FILL_TOP,okSmall,!!P.fillOnly)){   // fillOnly(룬): 색이 맞는 자리만 잰다
    const o=at(m); if(!first) first=o;
    if(fillAt(source,o.pos,fill,P.fillAt&&P.fillAt[0],P.fillAt&&P.fillAt[1])&&(!best||o.score>best.score)) best=o;
  }
```

바꾼 뒤:

```js
  // 색 확인은 아이콘마다 정할 수 있다(재획: 재획비·경쿠, 묶음 8). 없으면 내장 세트의 값
  const fill=!t.tpl&&(c.fill||(P&&P.fill)), fillPt=c.fillAt||(P&&P.fillAt)||null, fillOnly=c.fillOnly??(P&&P.fillOnly);
  if(!fill) return at(matchTemplate(gray,W,H,tp));
```
```js
  const [fx,fy]=fillPt||[0.5,0.5], ox=(c.w*(c.s||1)*fx-tp.m)*tp.k, oy=(c.h*(c.s||1)*fy-tp.m)*tp.k;
```
```js
  for(const m of matchTemplateTop(gray,W,H,tp,FILL_TOP,okSmall,!!fillOnly)){   // fillOnly(룬): 색이 맞는 자리만 잰다
    const o=at(m); if(!first) first=o;
    if(fillAt(source,o.pos,fill,fx,fy)&&(!best||o.score>best.score)) best=o;
  }
```

`detectTemplate`에서 후보 만들기와 기억한 후보 비교를 바꾼다. 바꾸기 전:

```js
  const cands=t.tpl?[t.tpl]:P.icons.flatMap(p=>P.scales.map(s=>({...p,s})));
  const st=stateOf(t.id), sweep=!t.tpl&&P&&P.sweep;
  // 기억한 후보. 크기 맞추기로 고른 크기는 검색 크기 목록에 없으므로 아이콘에 그 크기를 붙여 만든다
  const remembered=()=>{ const p=sweep&&P.icons.find(p=>p.url===st.hit.url); return p?{...p,s:st.hit.s}:null; };
  const hit=st.hit&&(cands.find(x=>x.url===st.hit.url&&x.s===st.hit.s)||remembered());
```
```js
  const order=hit?[hit,...cands.filter(x=>!(x.url===hit.url&&x.s===hit.s))]:cands;
```
```js
  let tuned=!!(best&&st.hit&&st.hit.tuned&&best.t.url===st.hit.url&&best.t.s===st.hit.s);
```
```js
  if(best&&best.score>=t.threshold){ st.hit={url:best.t.url,s:best.t.s,tuned}; st.hitPos=best.pos; }
```

바꾼 뒤:

```js
  // 직접 등록한 아이콘도 종류가 마스크 후보 여럿으로 나눌 수 있다(재획: 10분 이상·미만, KINDS.hunt.tplVariants)
  const K=KINDS[t.kind], cands=t.tpl?(K&&K.tplVariants?K.tplVariants(t.tpl):[t.tpl]):P.icons.flatMap(p=>P.scales.map(s=>({...p,s})));
  const st=stateOf(t.id), sweep=!t.tpl&&P&&P.sweep;
  const ck=x=>x.url+'|'+(x.vid||'');   // 같은 그림을 다른 마스크로 쓰는 후보(vid)를 구분하는 키
  // 기억한 후보. 크기 맞추기로 고른 크기는 검색 크기 목록에 없으므로 아이콘에 그 크기를 붙여 만든다
  const remembered=()=>{ const p=sweep&&P.icons.find(p=>ck(p)===st.hit.key); return p?{...p,s:st.hit.s}:null; };
  const hit=st.hit&&(cands.find(x=>ck(x)===st.hit.key&&x.s===st.hit.s)||remembered());
```
```js
  const order=hit?[hit,...cands.filter(x=>!(ck(x)===ck(hit)&&x.s===hit.s))]:cands;
```
```js
  let tuned=!!(best&&st.hit&&st.hit.tuned&&ck(best.t)===st.hit.key&&best.t.s===st.hit.s);
```
```js
  if(best&&best.score>=t.threshold){ st.hit={key:ck(best.t),s:best.t.s,tuned}; st.hitPos=best.pos; }
```

- [ ] **Step 6: 다른 곳에서 `st.hit.url`을 쓰지 않는지 확인**

Run: `grep -rn "hit\.url" src tests`
Expected: 출력 없음

- [ ] **Step 7: 빌드·기존 브라우저 시나리오**

Run: `npm run build && npm test`
Expected: 빌드 성공, 시험 실패 0

다른 터미널에서 `npm run dev:test`를 띄운 뒤:
Run: `sh tests/browser/run.sh regression targets-ui cooldown perf`
Expected: 네 줄 모두 `RESULT N passed, 0 failed`

- [ ] **Step 8: 커밋**

```bash
git add src/app/detect-run.js tests/sim.js tests/skip-mask.test.js
git commit -m "아이콘마다 뺄 자리(skip)·색 확인(fill)을 두고, 같은 그림의 마스크 후보를 구분: 재획 아이콘을 10분 이상·미만으로 찾을 준비

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: 종류 `hunt` — 남은 시간 세기와 끝 판정

**Files:**
- Create: `src/core/hunt.js`
- Modify: `src/core/hooks.js` (`readBuffTimer` 줄 아래)
- Modify: `src/core/targets.js` (`PRESETS` 바로 위에 `HUNT_TPL_SKIPS`)
- Test: `tests/hunt.test.js` (새 파일)

`HUNT_TPL_SKIPS`(재획 아이콘의 마스크)는 `targets.js`에 둔다. `targets.js`가 `hunt.js`를 import하면 `targets.js`를 부르는 모든 시험에 `hunt` 종류가 등록돼 `tests/kinds.test.js:14`("종류는 buff·countdown·rune 셋")가 깨지기 때문이다. `hunt.js`가 `targets.js`에서 가져온다(`targets.js`는 `hunt.js`를 부르지 않으므로 순환 없음).

- [ ] **Step 1: 실패하는 시험 쓰기**

`tests/hunt.test.js`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { newState } from '../src/core/detect-core.js';
import { setHooks } from '../src/core/hooks.js';
import { KINDS, cardStatus } from '../src/core/kinds.js';
import { stepMinutes } from '../src/core/hunt.js';
import { HUNT_TPL_SKIPS, slotsOf } from '../src/core/targets.js';

const K = KINDS.hunt, ctx = { src: true, frame: { w: 1280, h: 720 } };
const mk = () => ({ id: 'u1', kind: 'hunt', name: '재획', sayName: null, preset: null, enabled: true, threshold: 0.8,
  area: { x: 0, y: 0, w: 100, h: 100 }, tpl: { url: 'x', w: 8, h: 8 }, frameW: 1280, frameH: 720, p: K.defaults() });
// 남은 시간 r초인 아이콘이 화면에 보이는 모습(스펙 2절): 10분 이상은 작은 숫자(분, 내림), 10분 미만은 노란 숫자(초, 올림), 0 이하는 없음
const face = (r, name) => r <= 0 ? { vis: false } : r >= 600 ? { vis: true, name, min: Math.floor(r / 60), yellow: null } : { vis: true, name, min: null, yellow: Math.ceil(r) };
// 재획 흉내: icons = [{name, end}](end: 시작부터 끝날 때까지 초). 감지는 앞의 아이콘이 있는 동안 그것을 보고, 사라지면 다음 것을 본다.
// 틱은 0.5초. armed: 꺼진 화면을 먼저 봐서 켜진 시각을 믿는 상태로 시작. from: 시작부터 몇 초 지난 때에 연결했는지
function hunt(icons, { armed = true, from = 0 } = {}) {
  const t = mk(), st = newState(); let now = 1_000_000, cur = { vis: false };
  setHooks({
    readBuffTimer: () => ({ rect: null, read: cur.yellow == null ? null : { value: cur.yellow, text: String(cur.yellow) } }),
    readBuffMinutes: () => ({ rect: null, read: cur.min == null ? null : { value: cur.min, text: String(cur.min) } }),
  });
  const tick = f => { cur = f; const det = { score: f.vis ? 0.95 : 0.1, pos: { x: 0, y: 0, w: 32, h: 32 }, t: { name: f.name } };
    const evs = K.step(t, st, det, null, now).filter(e => e === 'pre' || e === 'end'); now += 500; return evs; };
  if (armed) for (let i = 0; i < 4; i++) tick({ vis: false });
  const t0 = now - from * 1000, at = () => (now - t0) / 1000;
  const faceAt = e => { for (const ic of icons) if (ic.end - e > 0) return face(ic.end - e, ic.name); return { vis: false }; };
  return {
    t, st, at, now: () => now,
    // sec초 동안 돌리며 [이벤트, 시작부터 초]를 모은다. over(e)가 화면을 돌려주면 그것을 쓴다
    run(sec, over) { const out = [], stop = now + sec * 1000; while (now < stop) { const e = at(), f = (over && over(e)) || faceAt(e); for (const ev of tick(f)) out.push([ev, e]); } return out; },
  };
}

test('재획: 이벤트는 미리 알림(버프 비프, 묶기)과 끝(꺼짐 비프, 묶지 않음). 문구는 부를 이름으로, 소리 설정 칸 둘', () => {
  assert.deepEqual(K.events.map(e => [e.key, e.group, e.beep]), [['pre', 'pre', 'buff'], ['end', null, 'gone']]);
  const t = mk();
  assert.equal(K.events[0].msg(t, {}), '재획 곧 끝나요');
  assert.equal(K.events[1].msg(t, {}), '재획 끝났어요');
  assert.deepEqual(slotsOf([t], { manual: false }).filter(s => s.group === '재획').map(s => s.key), ['u1.pre', 'u1.end']);
});

test('재획비 하나(30분): 10초 전 미리 알림 한 번, 사라지면 끝 한 번(끝난 뒤 3.5초 안)', () => {
  const h = hunt([{ name: '재획비', end: 1800 }]);
  const evs = h.run(1810);
  assert.deepEqual(evs.map(e => e[0]), ['pre', 'end']);
  assert.ok(evs[0][1] >= 1789 && evs[0][1] <= 1791, `미리 알림 ${evs[0][1]}초`);
  assert.ok(evs[1][1] >= 1800 && evs[1][1] <= 1803.5, `끝 ${evs[1][1]}초`);
});

test('카드: 10분 이상은 "약 N분", 10분 미만은 "남은 시간 mm:ss"', () => {
  const h = hunt([{ name: '재획비', end: 1800 }]);
  h.run(30);                                                   // 남은 약 1770초 → 작은 숫자 29
  const a = cardStatus(h.t, h.st, h.now(), ctx);
  assert.equal(a.text, '약 29분');
  assert.match(a.sub, /재획비 아이콘/);
  h.run(1270);                                                 // 남은 약 500초 → 노란 숫자
  assert.match(cardStatus(h.t, h.st, h.now(), ctx).text, /^남은 시간 08:2\d$/);
});

test('재획비·경쿠를 같이(경쿠가 3초 늦게 끝남): 미리 알림 한 번, 끝은 둘 다 사라진 뒤 한 번', () => {
  const h = hunt([{ name: '재획비', end: 1800 }, { name: '경쿠', end: 1803 }]);
  const evs = h.run(1815);
  assert.deepEqual(evs.map(e => e[0]), ['pre', 'end']);
  assert.ok(evs[1][1] >= 1803, `끝 ${evs[1][1]}초`);
});

test('경쿠를 10분 늦게 켬: 미리 알림 두 번(스펙 4.4 한계), 끝은 한 번', () => {
  const h = hunt([{ name: '재획비', end: 1800 }, { name: '경쿠', end: 2400 }]);
  assert.deepEqual(h.run(2410).map(e => e[0]), ['pre', 'pre', 'end']);
});

test('25분 남았을 때 5초 동안 안 보여도 끝이 아니다(읽어 둔 분으로 계속 센다)', () => {
  const h = hunt([{ name: '재획비', end: 1800 }]);
  h.run(300);
  assert.deepEqual(h.run(5, () => ({ vis: false })), []);
  assert.deepEqual([h.st.present, h.st.held], [true, true]);
  assert.match(cardStatus(h.t, h.st, h.now(), ctx).sub, /안 보여요/);
  assert.deepEqual(h.run(1505).map(e => e[0]), ['pre', 'end']);
});

test('남은 시간을 한 번도 못 읽은 채 사라지면 마지막으로 본 뒤 10초가 지나야 끝(9초 안에 돌아오면 끝이 아님)', () => {
  const blank = { vis: true, name: '재획비', min: null, yellow: null };
  const h = hunt([]);
  h.run(5, () => blank);
  assert.deepEqual(h.run(9, () => ({ vis: false })), []);
  assert.match(cardStatus(h.t, h.st, h.now(), ctx).sub, /안 보여요/);
  h.run(3, () => blank);                                       // 돌아옴
  const e0 = h.at(), gone = h.run(11, () => ({ vis: false }));
  assert.deepEqual(gone.map(e => e[0]), ['end']);
  assert.ok(gone[0][1] - (e0 - 0.5) >= 10, `마지막으로 본 뒤 ${gone[0][1] - (e0 - 0.5)}초`);
});

test('10분 미만에서 노란 숫자를 한 틱 못 읽고 작은 숫자를 "10"으로 한 번 잘못 읽어도 받아들이지 않는다(끝·미리 알림이 밀리지 않음)', () => {
  const h = hunt([{ name: '재획비', end: 1800 }]);
  h.run(1795);                                                 // 남은 5초, 미리 알림은 이미 울림
  assert.deepEqual(h.run(0.5, () => ({ vis: true, name: '재획비', min: 10, yellow: null })), []);   // 한 틱 오독
  assert.equal(h.st.assumed, false);
  const evs = h.run(15);
  assert.deepEqual(evs.map(e => e[0]), ['end']);
  assert.ok(evs[0][1] <= 1803.5, `끝 ${evs[0][1]}초`);
});

test('묶기로 미리 당겨 알린 주기에도 끝 알림은 울린다', () => {
  const h = hunt([{ name: '재획비', end: 1800 }]);
  h.run(1780);                                                 // 남은 20초
  K.markPre(h.st, h.now());
  assert.deepEqual(h.run(30).map(e => e[0]), ['end']);
});

test('연결할 때 이미 켜져 있었어도(켜진 시각 모름) 미리 알림과 끝 알림이 울린다', () => {
  const h = hunt([{ name: '재획비', end: 1800 }], { armed: false, from: 1700 });
  assert.deepEqual(h.run(110).map(e => e[0]), ['pre', 'end']);
});

test('stepMinutes: 같은 분을 두 번 읽어야 받아들이고, 남은 시간을 [m분, m+1분) 안으로 맞춘다', () => {
  const st = newState(); st.present = true; st.alertedPre = true;
  stepMinutes(st, 29, 0);
  assert.equal(st.remain, null);                                            // 한 번만 읽음
  stepMinutes(st, 29, 500);
  assert.deepEqual([st.remain, st.remainAt, st.assumed, st.alertedPre], [29 * 60 + 59, 500, true, false]);
  stepMinutes(st, 28, 60_000); assert.equal(st.remainAt, 500);              // 바뀐 값은 다시 후보
  stepMinutes(st, 28, 60_500); assert.deepEqual([st.remain, st.remainAt], [28 * 60 + 59, 60_500]);   // 1799-60=1739 → [1680, 1739] 안
  stepMinutes(st, null, 61_000); assert.equal(st.remainAt, 60_500);         // 못 읽으면 그대로
  stepMinutes(st, 29, 70_000); stepMinutes(st, 29, 70_500);
  assert.equal(st.remain, 29 * 60);                                         // 1739-10=1729 < 1740 → 늘어남(새 비약)
});

test('직접 등록한 아이콘은 10분 이상(a)·미만(b) 두 마스크 후보로 찾는다', () => {
  const v = K.tplVariants({ url: 'u', w: 40, h: 40 });
  assert.deepEqual(v.map(x => [x.vid, x.url, x.skip]), [['a', 'u', HUNT_TPL_SKIPS.a], ['b', 'u', HUNT_TPL_SKIPS.b]]);
});
```

- [ ] **Step 2: 실패 확인**

Run: `node --test tests/hunt.test.js`
Expected: FAIL, `Cannot find module '…/src/core/hunt.js'`

- [ ] **Step 3: 훅 자리 추가**

`src/core/hooks.js`의 `readBuffTimer` 줄 아래에 추가:

```js
  readBuffMinutes:()=>null,       // 버프 아이콘 왼쪽 아래 작은 흰 숫자(남은 분) 읽기 (source, pos) → {rect, read:{value,text}|null} (묶음 8)
```

- [ ] **Step 4: 마스크 값 두기(`src/core/targets.js`)**

`src/core/targets.js`의 `export const PRESETS={` 줄 바로 위에:

```js
// 재획(묶음 8) 아이콘을 잴 때 뺄 자리(아이콘 크기 비율 [x0,y0,x1,y1]). a: 10분 이상(가운데 그림이 보이고 왼쪽 아래에 작은 분 숫자),
// b: 10분 미만(가운데가 노란 숫자). 둘 다 오른쪽 위 배수 글자(경쿠 ×4·×3)를 뺀다. 작은 숫자 자리는 2026-11-11 스크린샷 아이콘
// (tests/fixtures/buff-timers.js의 작은 흰 숫자)에서 높이 약 0.62~0.85, 너비 0~0.5였다. 직접 등록한 아이콘(KINDS.hunt.tplVariants)과 내장 아이콘이 같이 쓴다
export const HUNT_TPL_SKIPS={a:[[0,0.58,0.62,1],[0.55,0,1,0.38]], b:[[0,0.27,1,0.78],[0,0.58,0.62,1],[0.55,0,1,0.38]]};
```

- [ ] **Step 5: `src/core/hunt.js` 만들기**

```js
/* ===== 재획 (묶음 8, 2026-12-02): 재물 획득의 비약·경험치 쿠폰 아이콘 중 하나라도 보이면 켜짐, 보이던 것이 모두 사라지면 끝.
   남은 시간은 버프처럼 아이콘 숫자로 센다. 10분 미만은 가운데 노란 숫자(초, ocrBuffTimer), 10분 이상은 왼쪽 아래 작은 흰 숫자(분, ocrBuffMinutes).
   스펙: docs/superpowers/specs/2026-12-02-8-hunt-end-alert-design.md ===== */
import {HOLD_GRACE_MS,stepCountdown,stepDetector} from './detect-core.js';
import {hooks} from './hooks.js';
import {KINDS,NOT_SEEN,cfgView,commonStatus,leadField,markPreRemain,registerKind,remainOf,sayName} from './kinds.js';
import {HUNT_TPL_SKIPS} from './targets.js';
import {clampInt,fmt} from './util.js';

export const HUNT_UNREAD_HOLD_MS=10000;   // 남은 시간을 한 번도 못 읽은 채 안 보이면 마지막으로 본 뒤 이만큼 기다린 뒤 끝으로 본다(스펙 4.4)
// 작은 흰 숫자(남은 분 m)로 남은 시간을 추정한다. 같은 값을 두 번 연속 읽어야 받아들이고, 지금 세는 값을 [m분, m+1분) 안으로 맞춘다
// (메이플은 남은 분을 내림해 찍는다 [추정 → Task 7에서 확인]). 추정값(st.assumed)이라 노란 숫자를 확인하는 근거로 쓰지 않는다(stepCountdown).
// 10분 이상 남았으므로 미리 알림을 다시 울릴 수 있게 한다
export function stepMinutes(st,m,now){
  if(m==null) return;
  if(st.minCand!==m){ st.minCand=m; return; }
  const lo=m*60, hi=(m+1)*60-1, est=st.remain!=null?st.remain-(now-st.remainAt)/1000:null;
  st.remain=est==null?hi:Math.min(hi,Math.max(lo,est)); st.remainAt=now; st.assumed=true; st.cand=null;
  st.alertedPre=false; st.preMarkRemain=0;
}

registerKind('hunt',{
  label:'재획', menuLabel:'재획 (재획비·경쿠)', defaultName:'재획', defaultPreset:'hunt', maxInstances:1, trackSeen:true,
  timerBand:null,                                              // 비교에서 뺄 자리는 아이콘마다(skip) 정한다
  tplVariants:tpl=>Object.entries(HUNT_TPL_SKIPS).map(([vid,skip])=>({...tpl,vid,skip})),
  defaults:()=>({leadSec:10}),
  normalizeP:p=>({...p,leadSec:clampInt(p.leadSec,1,120,10)}),
  labels:()=>({area:'버프창 영역',icon:'재획비나 경험치 쿠폰 아이콘'}),
  events:[
    {key:'pre',label:'미리 알림',beep:'buff',group:'pre',msg:t=>`${sayName(t)} 곧 끝나요`},
    // 끝 알림(2026-12-02 사용자 결정): 이 대상만 '꺼짐 알림 없음'(2026-11-10)과 '미리 알림 뒤에는 끝날 때 다시 알리지 않음'(2026-11-09)의 예외
    {key:'end',label:'끝났을 때',beep:'gone',group:null,msg:t=>`${sayName(t)} 끝났어요`},
  ],
  step(t,st,det,source,now){
    const hit=det.score>=t.threshold; if(hit) st.lastHitAt=now;
    // 안 보여도 켜짐으로 두는 때: 읽어 둔 끝 시각 + 2초. 한 번도 못 읽었으면 마지막으로 본 때 + 10초(스펙 4.4)
    const holdUntil=!st.present?0:st.remain!=null?st.remainAt+st.remain*1000+HOLD_GRACE_MS:(st.lastHitAt??now)+HUNT_UNREAD_HOLD_MS;
    const was=st.present, evs=stepDetector(st,{...cfgView(t),holdUntil},hit,now);
    if(st.present) st.seen=true;
    if(hit) st.icon=(det.t&&det.t.name)||null;               // 지금 찾은 아이콘(내장 아이콘만 이름이 있다)
    const o=st.present&&hit?hooks.readBuffTimer(source,det.pos):null; if(o&&o.read){ st.lastText=o.read.text; st.minCand=null; }   // 노란 숫자를 읽었으면 분 후보를 비운다(10분 경계의 '10'이 남아 오독 한 번으로 받아들여지지 않게)
    if(st.present&&hit&&!(o&&o.read)){ const m=hooks.readBuffMinutes(source,det.pos); stepMinutes(st,m&&m.read?m.read.value:null,now); }
    // 30분 버프는 처음 20분 동안 노란 숫자가 없으므로 '숫자 못 읽음'은 쓰지 않는다(버프와 같다)
    evs.push(...stepCountdown(st,cfgView(t),o&&o.read?o.read.value:null,now).filter(e=>e!=='unread'));
    if(was&&!st.present){ evs.push('end'); st.minCand=null; st.icon=null; }
    return evs;
  },
  markPre:markPreRemain,
  remainSec:(t,st,now)=>remainOf(st,now),
  status(t,st,now,ctx){
    const c=commonStatus(KINDS.hunt,t,ctx); if(c) return c;
    if(!st.present&&!st.seen) return NOT_SEEN;
    if(!st.present) return {text:'꺼져 있음',cls:'off',sub:''};
    const icon=st.icon?`${st.icon} 아이콘`:'아이콘';
    if(st.remain==null) return {text:'켜짐',cls:'on',sub:st.held?'아이콘이 안 보여요 · 남은 시간을 몰라 10초 넘게 안 보이면 끝으로 봐요':`${icon} · 남은 시간 숫자를 아직 못 읽었어요`};
    const rem=st.remain-(now-st.remainAt)/1000;
    if(st.assumed) return {text:`약 ${Math.max(0,Math.floor(rem/60))}분`,cls:'on',sub:st.held?'아이콘이 안 보여요 · 읽어 둔 분으로 계속 세요':`${icon} · 작은 숫자로 분 단위만 알아요`};
    return {text:'남은 시간 '+fmt(rem),cls:rem<=t.p.leadSec?'alert':'on',sub:st.held?'아이콘이 안 보여요 · 읽어 둔 시간으로 계속 세요':`${icon} · 숫자 ${st.lastText}`};
  },
  cardFields:()=>[leadField],
});
```

- [ ] **Step 6: 통과 확인**

Run: `node --test tests/hunt.test.js`
Expected: PASS 11

시험이 실패하면 시험 기대값을 바꾸지 말고 원인부터 본다. 특히 `경쿠를 10분 늦게 켬`은 재획비가 끝난 뒤 경쿠의 노란 숫자(600 이하)를 두 번 읽어 받아들이고, 그 값이 미리 알림 초 + 5초보다 커서 새 주기로 보는 경로다(stepCountdown). 노란 숫자를 읽으면 분 후보(minCand)를 비운다(검토 2026-12-02).

- [ ] **Step 7: 전체 시험**

Run: `npm test`
Expected: 실패 0(`tests/kinds.test.js`의 "세 종류" 시험은 `hunt.js`를 불러오지 않는 별도 프로세스라 그대로 통과)

- [ ] **Step 8: 커밋**

```bash
git add src/core/hunt.js src/core/hooks.js src/core/targets.js tests/hunt.test.js
git commit -m "재획 종류 추가: 재획비·경쿠 중 하나라도 보이면 켜짐, 작은 숫자(분)·노란 숫자(초)로 세고, 둘 다 사라지면 끝 알림

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: 대상 추가가 종류의 기본 내장 아이콘(`defaultPreset`)을 채움

**Files:**
- Modify: `src/core/targets.js` (`normalizeTarget` 53~54행, `addKindTarget` 150~159행)
- Test: `tests/hunt-target.test.js` (새 파일)

- [ ] **Step 1: 실패하는 시험 쓰기**

`tests/hunt-target.test.js`(시험용 종류를 등록하므로 다른 시험과 프로세스를 나눈다):

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerKind } from '../src/core/kinds.js';
import { addKindTarget, normalizeTarget } from '../src/core/targets.js';
import '../src/core/hunt.js';

// 내장 아이콘이 있는 preset(sol)을 기본으로 쓰는 시험용 종류
registerKind('presetProbe', { label: '시험', menuLabel: '시험', defaultName: '시험', defaultPreset: 'sol', maxInstances: 1 });
const emptyStore = () => ({ ver: 2, seq: 0, targets: [], group: { on: false, windowSec: 10 } });

test('addKindTarget: 종류의 defaultPreset(내장 아이콘이 있을 때만)을 채우고 개수 상한을 지킨다', () => {
  const s = emptyStore();
  assert.equal(addKindTarget(s, 'presetProbe').target.preset, 'sol');
  assert.equal(addKindTarget(s, 'presetProbe').ok, false);
});

test('normalizeTarget: 저장된 대상에 preset이 없으면 종류의 defaultPreset을 채운다(직접 등록한 아이콘은 그대로)', () => {
  assert.equal(normalizeTarget({ id: 'u3', kind: 'presetProbe', name: '시험', p: {} }).preset, 'sol');
  const r = normalizeTarget({ id: 'u4', kind: 'presetProbe', name: '시험', tpl: { url: 'data:x', w: 8, h: 8 }, p: {} });
  assert.deepEqual([r.preset, r.tpl.url], ['sol', 'data:x']);
});

test('재획: 이름 "재획", 1개까지', () => {
  const s = emptyStore(), r = addKindTarget(s, 'hunt');
  assert.deepEqual([r.ok, r.target.name, r.target.kind, r.target.p.leadSec], [true, '재획', 'hunt', 10]);
  assert.equal(addKindTarget(s, 'hunt').ok, false);
});

test('재획 대상이 저장소 불러오기·설정 백업 왕복을 지나도 그대로(미리 알림 초 포함)', () => {
  const s = emptyStore(), t = addKindTarget(s, 'hunt').target; t.p.leadSec = 30;
  const again = normalizeStore(JSON.parse(JSON.stringify(s))).targets[0];
  assert.deepEqual([again.kind, again.name, again.p.leadSec, again.enabled], ['hunt', '재획', 30, true]);
  const v = validateBackup(JSON.parse(JSON.stringify(buildBackup({ targets: s }, new Date(2026, 11, 2)))));
  const b = v.groups.targets.targets[0];
  assert.deepEqual([v.ok, b.kind, b.name, b.p.leadSec], [true, 'hunt', '재획', 30]);
});
```

import 줄을 아래로 바꾼다(위 시험 파일 맨 위):

```js
import { buildBackup, validateBackup } from '../src/core/backup-core.js';
import { registerKind } from '../src/core/kinds.js';
import { addKindTarget, normalizeStore, normalizeTarget } from '../src/core/targets.js';
import '../src/core/hunt.js';
```

- [ ] **Step 2: 실패 확인**

Run: `node --test tests/hunt-target.test.js`
Expected: FAIL, 첫 시험에서 `null !== 'sol'`

- [ ] **Step 3: 구현**

`src/core/targets.js`의 `normalizeTarget`에서

```js
  if(!o.preset&&BUILTIN[o.id]&&BUILTIN[o.id].preset) o.preset=BUILTIN[o.id].preset;   // 내장 아이콘이 나중에 생긴 내장 대상(룬, 2026-11-10). 직접 등록한 아이콘(tpl)이 있으면 그것이 우선
```

바로 아래에 추가:

```js
  const kd=KINDS[o.kind]; if(!o.preset&&kd&&kd.defaultPreset&&PRESETS[kd.defaultPreset]) o.preset=kd.defaultPreset;   // 내장 아이콘이 나중에 생긴 종류(재획, 2026-12-02). 직접 등록한 아이콘이 있으면 그것이 우선
```

`addKindTarget`의 마지막 줄

```js
  const t=newTarget(makeId(store),kind,name,k.defaultThreshold!=null?{threshold:k.defaultThreshold}:undefined); store.targets.push(t); return {ok:true,target:t};
```

을 바꾼다:

```js
  const extra={}; if(k.defaultThreshold!=null) extra.threshold=k.defaultThreshold;
  if(k.defaultPreset&&PRESETS[k.defaultPreset]) extra.preset=k.defaultPreset;   // 내장 아이콘이 있으면 등록 없이 자동 검색(재획)
  const t=newTarget(makeId(store),kind,name,extra); store.targets.push(t); return {ok:true,target:t};
```

- [ ] **Step 4: 통과 확인**

Run: `node --test tests/hunt-target.test.js && npm test`
Expected: PASS 4, 전체 실패 0

- [ ] **Step 5: 커밋**

```bash
git add src/core/targets.js tests/hunt-target.test.js
git commit -m "대상 추가·불러오기가 종류의 기본 내장 아이콘(defaultPreset)을 채우게: 재획은 내장 아이콘이 생기면 등록 없이 찾는다

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: 앱에 붙이기 — 종류 불러오기, 도움말, 직접 등록 확인

**Files:**
- Modify: `src/app/boot.js:3` (import 한 줄)
- Modify: `src/core/voice-phrases.js:4` (import 한 줄)
- Modify: `src/ui/Help.jsx:69-77`

- [ ] **Step 1: 종류 불러오기**

`src/app/boot.js`의 `import '../core/cooldown.js';` 아래에:

```js
import '../core/hunt.js';          // KINDS.hunt(재획, 묶음 8)
```

`src/core/voice-phrases.js`의 `import {IDLE_ALERTS} from './idle.js';` 아래에:

```js
import './hunt.js';                                      // 재획 종류 등록(설정 백업에 재획 대상이 있으면 문구를 만든다)
```

- [ ] **Step 2: 도움말**

`src/ui/Help.jsx`에서

```jsx
              )를 읽어 미리 알려요. 30분짜리처럼 긴 버프는 그 숫자가 보이기 시작한 뒤부터 세요.
            </li>
```

를 아래로 바꾼다:

```jsx
              )를 읽어 미리 알려요. 30분짜리처럼 긴 버프는 10분 미만이 되어 노란 숫자가 보인 뒤부터 세요.
            </li>
            <li>
              <b>재획</b>
              은 “+ 대상 추가 → 다른 알림”에서 만들어요. 재물 획득의 비약이나 경험치 쿠폰 아이콘이 하나라도 보이면 켜짐이고, 끝나기 전에 “재획 곧 끝나요”, 둘 다 사라지면 “재획 끝났어요”라고 알려요.
            </li>
```

- [ ] **Step 3: 빌드·시험**

Run: `npm run build && npm test`
Expected: 빌드 성공, 실패 0

- [ ] **Step 4: 브라우저 시나리오(메뉴 목록이 바뀐 영향)**

Run: `sh tests/browser/run.sh targets-ui cooldown idle backup voice`
Expected: 모두 `0 failed`. 실패하면 메뉴 버튼 개수나 문구 목록을 정확히 비교하는 검사인지 보고, 그렇다면 '재획 (재획비·경쿠)'가 더해진 목록으로 기대값을 고친다(동작이 바뀐 것이 아니라 메뉴가 늘어난 것만 반영).

- [ ] **Step 5: 개발 서버에서 직접 등록 흐름 눈으로 확인**

Run: `npm run dev`(8765) → 브라우저에서 열고 "스크린샷 불러오기"로 재획비가 보이는 게임 스크린샷을 연다(사용자가 보낸 그림을 써도 된다) → "+ 대상 추가 → 다른 알림 → 재획 (재획비·경쿠)".
Expected:
- 내장 아이콘이 아직 없으므로 등록 배너 `재획 ① 버프창 영역을 넉넉하게 드래그하세요`가 뜬다.
- ① 버프창 → ② 재획비 아이콘을 드래그하면 카드가 `켜짐` 또는 `약 N분`이 아니라(작은 숫자 읽기 전) `켜짐 · 남은 시간 숫자를 아직 못 읽었어요`가 된다.
- 소리 설정에 `재획 · 미리 알림`, `재획 · 끝났을 때` 두 칸이 보인다.

- [ ] **Step 6: 커밋**

```bash
git add src/app/boot.js src/core/voice-phrases.js src/ui/Help.jsx
git commit -m "재획 대상을 대상 추가 메뉴에 붙이고 도움말에 안내(내장 아이콘 전에는 직접 등록)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

# 2부: 실제 프레임으로

### Task 6: 재획 한 번 동안 프레임 모으기 (사용자 참여)

**Files:**
- Create: `tests/browser/tools/collect-hunt.mjs`

- [ ] **Step 1: 모으기 스크립트 쓰기**

`tests/browser/tools/collect-hunt.mjs`(run.sh는 `tests/browser/*.mjs`만 돌리므로 하위 폴더에 둔다):

```js
// 재획 프레임 모으기(묶음 8 계획 Task 6). 먼저 `npm run dev:test`를 띄우고:
//   OUT=$SCRATCH/hunt-frames; sed "s|__OUT__|$OUT|;s|__MIN__|33|" tests/browser/tools/collect-hunt.mjs | ego-browser nodejs
// ego lite 창에서 "게임 화면 연결"을 눌러 메이플 창을 고르면, 앱이 받는 프레임에서 버프창 쪽(오른쪽 45%·위 22%)을 1초마다 PNG로 저장한다.
// 파일 이름은 찍은 시각(ms)이라 여러 번 나눠 돌려도 이어 붙는다. 앱의 감지 틱과 겹쳐 프레임을 못 받은 초는 건너뛰고 센다
import fs from "node:fs/promises";
const OUT = "__OUT__", MIN = +"__MIN__", BASE = "http://127.0.0.1:8766/index.html";
await fs.mkdir(OUT, { recursive: true });
const task = await taskSpace("hunt-collect"), page = task.page("p1");
const here = await page.evaluate(() => location.href).catch(() => "");
if (!here.startsWith(BASE)) await page.goto(BASE);
console.log("ego lite 창에서 '게임 화면 연결'을 눌러 메이플 창을 골라 주세요");
for (let i = 0; !(await page.evaluate(() => !!src && src.type === "stream")); i++) {
  if (i > 600) throw new Error("10분 동안 연결이 없어 멈춤");
  await page.waitForTimeout(1000);
}
const end = Date.now() + MIN * 60000; let n = 0, miss = 0;
while (Date.now() < end) {
  const t0 = Date.now();
  const r = await page.evaluate(async () => {
    try {
      const g = await grab(), s = g.frame && frameCopy(g.frame); if (!s) return null;
      const [w, h] = dims(s), x = Math.round(w * 0.55), cw = w - x, ch = Math.round(h * 0.22);
      const c = document.createElement("canvas"); c.width = cw; c.height = ch; c.getContext("2d").drawImage(s, x, 0, cw, ch, 0, 0, cw, ch);
      return { t: Date.now(), w, h, x, hidden: document.hidden, png: c.toDataURL("image/png").split(",")[1] };
    } catch (e) { return null; }
  });
  if (r) {
    await fs.writeFile(`${OUT}/${r.t}.png`, Buffer.from(r.png, "base64"));
    await fs.appendFile(`${OUT}/log.jsonl`, JSON.stringify({ t: r.t, w: r.w, h: r.h, x: r.x, hidden: r.hidden }) + "\n"); n++;
  } else miss++;
  await page.waitForTimeout(Math.max(0, 1000 - (Date.now() - t0)));
}
console.log(`RESULT ${n}장 저장, 못 받은 초 ${miss}`);
```

- [ ] **Step 2: 커밋(도구만)**

```bash
git add tests/browser/tools/collect-hunt.mjs
git commit -m "재획 프레임 모으기 도구: 화면 공유 중 버프창 쪽을 1초마다 PNG로 저장

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

- [ ] **Step 3: 사용자와 모으기**

사용자에게 부탁한다(이 단계는 사용자가 있어야 한다):
1. 재획비·경쿠를 아직 켜지 않은 상태에서 시작한다(첫 1분은 "재획 없는 화면").
2. 스크립트를 돌리고, ego lite 창에서 "게임 화면 연결" → 메이플 창.
3. 재획비와 경쿠(×4)를 켜고 평소처럼 사냥한다. 끝난 뒤 1분 더 둔다.
4. 가능하면 다른 날 ×3 경쿠로 짧게(켠 뒤 2분, 10분 미만 구간 2분) 한 번 더.

`ego-browser nodejs`가 긴 스크립트를 끊으면 `__MIN__`을 10으로 바꿔 여러 번 돌린다(파일 이름이 시각이라 이어진다).

Expected: `$SCRATCH/hunt-frames`에 PNG 약 2000장과 `log.jsonl`. `RESULT`의 못 받은 초가 전체의 5% 아래.

---

### Task 7: 프레임 도구와 확인할 사실

**Files:**
- Create: `tests/tools/hunt-frames.mjs`

- [ ] **Step 1: 도구 쓰기**

`tests/tools/hunt-frames.mjs`:

```js
// 재획 프레임 도구(묶음 8 계획 Task 7~11). DIR = 모은 프레임 폴더(<시각ms>.png + log.jsonl).
//   node tests/tools/hunt-frames.mjs view  FRAME.png x y w h k OUT.png   확대 그림(눈으로 보기)
//   node tests/tools/hunt-frames.mjs cut   FRAME.png x y w h OUT.png     원본 크기로 자르기(템플릿)
//   node tests/tools/hunt-frames.mjs track DIR NAME TPL.png              프레임마다 아이콘 자리 → DIR/track-NAME.json
//   node tests/tools/hunt-frames.mjs ocr   DIR NAME                      자리마다 숫자 읽기 → DIR/ocr-NAME.json
//   node tests/tools/hunt-frames.mjs truth DIR NAME                      노란 숫자로 끝 시각 → DIR/truth-NAME.json, 분이 바뀌는 프레임
//   node tests/tools/hunt-frames.mjs glyphs DIR NAME                     작은 흰 숫자 글자 모양 → BUFF_MIN_GLYPHS
//   node tests/tools/hunt-frames.mjs fixture DIR OUT.js NAME...          아이콘 조각 시험 데이터
//   node tests/tools/hunt-frames.mjs bars  DIR OUT.js T1,T2,... N1,N2,...  버프창 조각 시험 데이터(T=재획 있음, N=없음)
//   node tests/tools/hunt-frames.mjs score DIR                           내장 아이콘(PRESETS.hunt) 일치도: 재획 있는/없는 프레임
//   node tests/tools/hunt-frames.mjs timeline DIR OUT.js NAME...         프레임마다 감지·읽은 값 시험 데이터
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { decodePng } from '../png.js';
import { detect } from '../sim.js';
import { toGray, prepTemplate, matchTemplate, skipMask } from '../../src/core/match.js';
import * as D from '../../src/core/detect-core.js';
import { PRESETS } from '../../src/core/targets.js';

const [cmd, ...a] = process.argv.slice(2);
const load = f => decodePng(fs.readFileSync(f));
const frames = dir => fs.readdirSync(dir).filter(f => /^\d+\.png$/.test(f)).sort().map(f => ({ t: +f.slice(0, -4), file: path.join(dir, f) }));
const json = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const crop = (d, x, y, w, h) => { const o = new Uint8ClampedArray(w * h * 4); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const s = ((y + j) * d.W + x + i) * 4, q = (j * w + i) * 4; for (let c = 0; c < 4; c++) o[q + c] = d.px[s + c]; } return o; };
const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc = b => { let c = -1; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
function png(px, W, H) {
  const raw = Buffer.alloc((W * 4 + 1) * H); for (let y = 0; y < H; y++) Buffer.from(px.buffer, px.byteOffset + y * W * 4, W * 4).copy(raw, y * (W * 4 + 1) + 1);
  const chunk = (type, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(type), d]), c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(W, 0); ih.writeUInt32BE(H, 4); ih[8] = 8; ih[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const rgbB64 = (px, w, h) => { const rgb = Buffer.alloc(w * h * 3); for (let i = 0; i < w * h; i++) { rgb[i * 3] = px[i * 4]; rgb[i * 3 + 1] = px[i * 4 + 1]; rgb[i * 3 + 2] = px[i * 4 + 2]; } return zlib.brotliCompressSync(rgb).toString('base64'); };
const RGBA_OF = `export function rgbaOf(o){ const rgb=zlib.brotliDecompressSync(Buffer.from(o.rgb,'base64')), px=new Uint8ClampedArray(o.w*o.h*4); for(let i=0,j=0;i<o.w*o.h;i++,j+=3){ px[i*4]=rgb[j]; px[i*4+1]=rgb[j+1]; px[i*4+2]=rgb[j+2]; px[i*4+3]=255; } return px; }\n`;
// 자리 찾기용 마스크: 가운데 노란 숫자 띠와 왼쪽 아래 작은 숫자 자리를 빼고 잰다(10분 이상·미만 모두에 맞게)
const TRACK_SKIP = [[0, 0.27, 1, 0.78], [0, 0.55, 0.7, 1]], TRACK_MIN = 0.8;
const remainOf = (E, t) => (E - t) / 1000;

if (cmd === 'view' || cmd === 'cut') {
  const [f, x, y, w, h, k, out] = cmd === 'view' ? a : [...a.slice(0, 5), '1', a[5]];
  const d = load(f), K = +k, px = crop(d, +x, +y, +w, +h), W = +w * K, H = +h * K, o = new Uint8ClampedArray(W * H * 4);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const s = (Math.floor(j / K) * +w + Math.floor(i / K)) * 4, q = (j * W + i) * 4; for (let c = 0; c < 4; c++) o[q + c] = px[s + c]; }
  fs.writeFileSync(out, png(o, W, H)); console.log(`${out} ${W}×${H}`);
}

if (cmd === 'track') {
  const [dir, name, tplFile] = a, T = load(tplFile), tg = prepTemplate(toGray(T.px, T.W * T.H), T.W, T.H, skipMask(T.W, T.H, TRACK_SKIP));
  const out = []; let last = null;
  for (const f of frames(dir)) {
    const d = load(f.file), g = toGray(d.px, d.W * d.H);
    const search = r => { const sub = new Float32Array(r.w * r.h); for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) sub[y * r.w + x] = g[(r.y + y) * d.W + r.x + x]; const m = matchTemplate(sub, r.w, r.h, tg); return { score: m.score, x: r.x + m.x, y: r.y + m.y }; };
    let m = null;
    if (last) { const R = 60, x0 = Math.max(0, last.x - R), y0 = Math.max(0, last.y - R); m = search({ x: x0, y: y0, w: Math.min(d.W, last.x + T.W + R) - x0, h: Math.min(d.H, last.y + T.H + R) - y0 }); }
    if (!m || m.score < TRACK_MIN) m = search({ x: 0, y: 0, w: d.W, h: d.H });
    if (m.score >= TRACK_MIN) last = m;
    out.push({ t: f.t, score: +m.score.toFixed(3), x: m.x, y: m.y, w: T.W, h: T.H });
  }
  fs.writeFileSync(path.join(dir, `track-${name}.json`), JSON.stringify(out));
  const on = out.filter(o => o.score >= TRACK_MIN);
  console.log(`${name}: ${out.length}장 중 ${on.length}장 찾음(${TRACK_MIN} 이상). 처음 ${on.length && new Date(on[0].t).toISOString()}, 마지막 ${on.length && new Date(on[on.length - 1].t).toISOString()}`);
}

if (cmd === 'ocr') {
  const [dir, name] = a, tr = json(path.join(dir, `track-${name}.json`));
  const out = tr.map(o => {
    if (o.score < TRACK_MIN) return { t: o.t, vis: false };
    const px = crop(load(path.join(dir, `${o.t}.png`)), o.x, o.y, o.w, o.h), y = D.ocrBuffTimer(px, o.w, o.h), m = D.ocrBuffMinutes ? D.ocrBuffMinutes(px, o.w, o.h) : null;
    return { t: o.t, vis: true, yellow: y && y.value, ytext: y && y.text, min: m && m.value };
  });
  fs.writeFileSync(path.join(dir, `ocr-${name}.json`), JSON.stringify(out));
  console.log(`${name}: 보임 ${out.filter(o => o.vis).length}장, 노란 숫자 ${out.filter(o => o.yellow != null).length}장, 작은 숫자 ${out.filter(o => o.min != null).length}장`);
}

// 노란 숫자(초)를 읽은 프레임마다 끝 시각 = 찍힌 시각 + 값 - 0.5초(남은 초를 올림해 찍는다고 보고 가운데). 가운데값을 끝 시각으로 쓴다
if (cmd === 'truth') {
  const [dir, name] = a, oc = json(path.join(dir, `ocr-${name}.json`));
  const ends = oc.filter(o => o.yellow != null).map(o => o.t + (o.yellow - 0.5) * 1000).sort((p, q) => p - q);
  if (!ends.length) { console.log('노란 숫자를 읽은 프레임이 없어요'); process.exit(1); }
  const E = ends[ends.length >> 1], off = ends.filter(e => Math.abs(e - E) > 1500).length;
  fs.writeFileSync(path.join(dir, `truth-${name}.json`), JSON.stringify({ end: E }));
  console.log(`${name}: 끝 시각 ${new Date(E).toISOString()} (읽은 ${ends.length}장 중 1.5초 넘게 어긋난 것 ${off}장)`);
  const vis = oc.filter(o => o.vis);   // 남은 분(내림)이 바뀌는 앞뒤 프레임: view로 열어 작은 숫자가 언제 바뀌는지 눈으로 본다
  for (let i = 1; i < vis.length; i++) { const r0 = remainOf(E, vis[i - 1].t), r1 = remainOf(E, vis[i].t);
    if (r1 >= 540 && Math.floor(r0 / 60) !== Math.floor(r1 / 60)) console.log(`  남은 ${r0.toFixed(1)}s → ${r1.toFixed(1)}s : ${vis[i - 1].t}.png → ${vis[i].t}.png`); }
}

// 작은 흰 숫자 글자 모양: 끝 시각으로 구한 남은 분(내림)을 정답으로, 숫자 덩어리 둘(십의 자리, 일의 자리)을 모은다. 분이 바뀌는 앞뒤 1초는 뺀다
if (cmd === 'glyphs') {
  const [dir, name] = a, tr = json(path.join(dir, `track-${name}.json`)), { end: E } = json(path.join(dir, `truth-${name}.json`));
  const shapes = {}, heights = {}; let used = 0, skipped = 0;
  for (const o of tr) {
    const r = remainOf(E, o.t); if (o.score < TRACK_MIN || r < 602 || r % 60 < 1 || r % 60 > 59) continue;
    const px = crop(load(path.join(dir, `${o.t}.png`)), o.x, o.y, o.w, o.h), blobs = D.buffMinuteBlobs(px, o.w, o.h), truth = String(Math.floor(r / 60));
    for (const b of blobs) { const k = (b.h / o.h).toFixed(2); heights[k] = (heights[k] || 0) + 1; }
    if (blobs.length !== 2) { skipped++; continue; }
    blobs.forEach((b, i) => { const rows = []; for (let y = 0; y < b.h; y++) { let s = ''; for (let x = 0; x < b.w; x++) s += b.on(x, y) ? '#' : '.'; rows.push(s); }
      const key = rows.join(' '); (shapes[truth[i]] ||= {})[key] = (shapes[truth[i]][key] || 0) + 1; });
    used++;
  }
  console.log(`쓴 프레임 ${used}장, 덩어리가 둘이 아니라 뺀 프레임 ${skipped}장. 덩어리 높이/아이콘 높이 분포 ${JSON.stringify(heights)}`);
  const keep = {};
  for (const [ch, m] of Object.entries(shapes).sort()) { const tot = Object.values(m).reduce((p, q) => p + q, 0);
    keep[ch] = Object.entries(m).filter(([, n]) => n >= Math.max(2, 0.05 * tot)).sort((p, q) => q[1] - p[1]).map(([k]) => k);
    console.log(`'${ch}': ${tot}번, 모양 ${Object.keys(m).length}가지 → ${keep[ch].length}가지 남김`); }
  console.log('export const BUFF_MIN_GLYPHS=' + JSON.stringify(keep).replace(/"/g, "'") + ';');
}

// 아이콘 조각 시험 데이터: 아이콘마다 분 값마다 2장(10분 이상), 노란 숫자 약 30장 + 마지막 12초, 사라진 뒤 그 자리 10장. r: 남은 초(끝 시각에서 계산)
if (cmd === 'fixture') {
  const [dir, out, ...names] = a, items = [];
  for (const name of names) {
    const tr = json(path.join(dir, `track-${name}.json`)), { end: E } = json(path.join(dir, `truth-${name}.json`)), on = tr.filter(o => o.score >= TRACK_MIN), pick = new Set();
    const byMin = {}; for (const o of on) { const r = remainOf(E, o.t); if (r >= 602 && r % 60 >= 1 && r % 60 <= 59) (byMin[Math.floor(r / 60)] ||= []).push(o); }
    for (const l of Object.values(byMin)) { pick.add(l[0]); pick.add(l[l.length >> 1]); }
    const ys = on.filter(o => { const r = remainOf(E, o.t); return r > 0.5 && r < 598; }), step = Math.max(1, Math.floor(ys.length / 30));
    ys.forEach((o, i) => { if (i % step === 0 || remainOf(E, o.t) < 12) pick.add(o); });
    const last = on[on.length - 1];
    for (const o of [...pick].sort((p, q) => p.t - q.t)) items.push({ name, t: o.t, w: o.w, h: o.h, r: +remainOf(E, o.t).toFixed(2), gone: false, rgb: rgbB64(crop(load(path.join(dir, `${o.t}.png`)), o.x, o.y, o.w, o.h), o.w, o.h) });
    for (const o of tr.filter(o => o.t > E + 3000).slice(0, 10)) items.push({ name, t: o.t, w: last.w, h: last.h, r: null, gone: true, rgb: rgbB64(crop(load(path.join(dir, `${o.t}.png`)), last.x, last.y, last.w, last.h), last.w, last.h) });
  }
  fs.writeFileSync(out, `// 실제 화면 공유 프레임(${new Date(items[0].t).toISOString().slice(0, 10)})에서 자른 재획 아이콘 시험 데이터 ${items.length}장(tests/tools/hunt-frames.mjs fixture).\n// r: 남은 초(노란 숫자로 구한 끝 시각에서 계산). 10분 이상이면 작은 흰 숫자가 floor(r/60)이어야 한다. gone: 아이콘이 사라진 뒤 그 자리\nimport zlib from 'node:zlib';\nexport const HUNT_LIVE=${JSON.stringify(items)};\n${RGBA_OF}`);
  console.log(`${out}: ${items.length}장`);
}

// 버프창 조각 시험 데이터(내장 아이콘 찾기용): T=재획 아이콘이 있는 프레임 시각들, N=없는 프레임 시각들
if (cmd === 'bars') {
  const [dir, out, T, N] = a, items = [];
  for (const [list, has] of [[T, true], [N, false]]) for (const t of list.split(',')) { const d = load(path.join(dir, `${t}.png`)); items.push({ t: +t, has, w: d.W, h: d.H, rgb: rgbB64(d.px, d.W, d.H) }); }
  fs.writeFileSync(out, `// 실제 화면 공유 프레임에서 자른 버프창 쪽(화면 오른쪽 45%·위 22%) 시험 데이터 ${items.length}장(tests/tools/hunt-frames.mjs bars). has: 재획비·경쿠 아이콘이 있는지\nimport zlib from 'node:zlib';\nexport const HUNT_BARS=${JSON.stringify(items)};\n${RGBA_OF}`);
  console.log(`${out}: ${items.length}장`);
}

// 내장 아이콘 일치도: 프레임마다 sim.detect(앱과 같은 순서)로 가장 높은 점수. has는 track 결과(둘 중 하나라도 TRACK_MIN 이상)
if (cmd === 'score') {
  const [dir] = a, P = PRESETS.hunt, tracks = fs.readdirSync(dir).filter(f => /^track-.*\.json$/.test(f)).map(f => json(path.join(dir, f)));
  const has = t => tracks.some(tr => { const o = tr.find(o => o.t === t); return o && o.score >= TRACK_MIN; });
  const pos = [], neg = [];
  for (const [i, f] of frames(dir).entries()) { if (i % 5) continue;   // 다섯 장에 한 장
    const d = load(f.file), { best } = detect(toGray(d.px, d.W * d.H), d.W, d.H, P.icons, P.scales, null, { px: d.px });
    (has(f.t) ? pos : neg).push({ t: f.t, s: +best.score.toFixed(3), n: best.ig.name, vid: best.ig.vid }); }
  const lo = pos.reduce((m, o) => Math.min(m, o.s), 1), hi = neg.reduce((m, o) => Math.max(m, o.s), 0);
  console.log(`재획 있음 ${pos.length}장 최저 ${lo}, 없음 ${neg.length}장 최고 ${hi}`);
  console.log('있음 낮은 5장', pos.sort((p, q) => p.s - q.s).slice(0, 5), '없음 높은 5장', neg.sort((p, q) => q.s - p.s).slice(0, 5));
}

// 프레임마다 앱처럼 찾고(sim.detect, PRESETS.hunt) 찾은 자리에서 읽은 값. 시험은 이 값을 틱 순서로 hunt 종류에 넣는다
if (cmd === 'timeline') {
  const [dir, out, ...names] = a, P = PRESETS.hunt, ends = Object.fromEntries(names.map(n => [n, json(path.join(dir, `truth-${n}.json`)).end])), list = [];
  // 아이콘이 실제로 마지막으로 보인 때(clip한 track에서). 경쿠는 노란 숫자로 구한 끝보다 약 10초 늦게 사라졌다(2026-12-02)
  const lastSeen = Object.fromEntries(names.map(n => [n, Math.max(...json(path.join(dir, `track-${n}.json`)).filter(o => o.score >= TRACK_MIN).map(o => o.t))]));
  for (const f of frames(dir)) {
    const d = load(f.file), { best: b } = detect(toGray(d.px, d.W * d.H), d.W, d.H, P.icons, P.scales, null, { px: d.px });
    const x = Math.max(0, Math.round(b.pos.x)), y = Math.max(0, Math.round(b.pos.y)), w = Math.min(d.W - x, Math.round(b.pos.w)), h = Math.min(d.H - y, Math.round(b.pos.h)), px = crop(d, x, y, w, h);
    const yv = D.ocrBuffTimer(px, w, h), mv = D.ocrBuffMinutes(px, w, h);
    list.push({ t: f.t, s: +b.score.toFixed(3), n: b.ig.name, y: yv && yv.value, m: mv && mv.value });
  }
  fs.writeFileSync(out, `// 실제 재획 한 번(${new Date(list[0].t).toISOString().slice(0, 10)})의 프레임마다 내장 아이콘 일치도(s)·찾은 아이콘(n)·노란 숫자(y, 초)·작은 숫자(m, 분)(tests/tools/hunt-frames.mjs timeline).\n// ends: 아이콘마다 노란 숫자로 구한 끝 시각(ms), lastSeen: 아이콘이 마지막으로 보인 프레임 시각(ms)\nexport const HUNT_TIMELINE=${JSON.stringify({ ends, lastSeen, frames: list })};\n`);
  console.log(`${out}: ${list.length}프레임`);
}
```

`buffMinuteBlobs`·`ocrBuffMinutes`는 Task 9에서 생긴다. 그 전에는 `ocr`이 작은 숫자를 `null`로 두고, `glyphs`·`timeline`은 Task 9 뒤에 돌린다.

- [ ] **Step 2: 아이콘 자리 잡기와 템플릿 후보 자르기**

`$SCRATCH/hunt-frames`에서 재획비·경쿠를 켠 지 1분쯤 된 프레임(`F`)을 하나 고른다(`log.jsonl`의 시각으로).

Run: `node tests/tools/hunt-frames.mjs view $SCRATCH/hunt-frames/F.png 0 0 <조각 너비> <조각 높이> 2 $SCRATCH/view-bar.png`
그 그림을 열어 재획비(금색 병)와 경쿠(흰 단풍잎, 오른쪽 위 `×4`)의 상자(x, y, 크기)를 원본 좌표로 읽는다(테두리 1~2px 포함, 정사각형).

Run:
```bash
node tests/tools/hunt-frames.mjs cut $SCRATCH/hunt-frames/F.png XP YP SP SP $SCRATCH/tpl-potion.png
node tests/tools/hunt-frames.mjs cut $SCRATCH/hunt-frames/F.png XC YC SC SC $SCRATCH/tpl-coupon.png
node tests/tools/hunt-frames.mjs view $SCRATCH/tpl-potion.png 0 0 SP SP 8 $SCRATCH/view-potion.png
node tests/tools/hunt-frames.mjs view $SCRATCH/tpl-coupon.png 0 0 SC SC 8 $SCRATCH/view-coupon.png
```
Expected: 확대 그림에 아이콘 하나가 가장자리까지 꼭 맞고, 왼쪽 아래에 작은 흰 숫자가 보인다.

- [ ] **Step 3: 프레임마다 자리·숫자·끝 시각**

Run:
```bash
node tests/tools/hunt-frames.mjs track $SCRATCH/hunt-frames 재획비 $SCRATCH/tpl-potion.png
node tests/tools/hunt-frames.mjs track $SCRATCH/hunt-frames 경쿠 $SCRATCH/tpl-coupon.png
node tests/tools/hunt-frames.mjs ocr $SCRATCH/hunt-frames 재획비
node tests/tools/hunt-frames.mjs ocr $SCRATCH/hunt-frames 경쿠
node tests/tools/hunt-frames.mjs truth $SCRATCH/hunt-frames 재획비
node tests/tools/hunt-frames.mjs truth $SCRATCH/hunt-frames 경쿠
```
Expected:
- `track`: 켠 때부터 끝날 때까지 거의 모든 프레임을 찾고(약 1800장), 켜기 전·끝난 뒤는 못 찾는다. 못 찾은 구간이 재획 중간에 있으면 그 프레임을 `view`로 열어 이유(창이 가림, 자리 옮김)를 적어 둔다.
- `truth`: 끝 시각 하나와 "1.5초 넘게 어긋난 것"이 0~2장. 많으면 노란 숫자를 잘못 읽은 것이므로 그 프레임을 열어 본다(기존 `ocrBuffTimer`의 새 아이콘 바탕 문제).

- [ ] **Step 4: 사실 확인하고 적어 두기**

`truth`가 출력한 "분이 바뀌는 프레임" 앞뒤를 `view`(8배)로 열어 다음을 확인하고, 결과를 `$SCRATCH/hunt-facts.md`에 [확인]으로 적는다(15번 Task에서 PRODUCT.md로 옮긴다):
1. 작은 숫자 위치: 왼쪽 아래인가(스펙 2절의 사용자 말과 스크린샷 차이).
2. 내림인가: 남은 시간이 m분 0초를 지나는 프레임에서 `m`→`m-1`로 바뀌면 내림이다. 남은 m분 59초 근처에서 바뀌면 올림이다.
   - **올림이면** `src/core/hunt.js`의 `stepMinutes`에서 `const lo=m*60, hi=(m+1)*60-1`을 `const lo=(m-1)*60+1, hi=m*60`으로, `tests/hunt.test.js`의 `face`에서 `Math.floor(r / 60)`을 `Math.ceil(r / 60)`으로, 도구의 `Math.floor(r / 60)` 두 곳(`glyphs`, `fixture` 설명)을 `Math.ceil`로 바꾸고 `stepMinutes` 시험 기대값을 다시 계산해 고친다.
3. 10분 경계: 작은 `10`이 사라지고 노란 숫자가 처음 나올 때 노란 숫자가 `9:59`인지 `10:00`인지.
4. 10분 미만 아이콘이 어둡게 덮이는지(확대 그림 비교).
5. 끝나기 직전 깜빡임: 마지막 몇 초 동안 아이콘이 안 보이는 프레임이 있는지, 몇 초인지.

- [ ] **Step 5: 커밋(도구만)**

```bash
git add tests/tools/hunt-frames.mjs
git commit -m "재획 프레임 도구: 확대·자르기·자리 찾기·숫자 읽기·끝 시각·글자 모양·시험 데이터 만들기

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: 아이콘 조각 시험 데이터

**Files:**
- Create: `tests/fixtures/hunt-live.js`(도구 출력)

- [ ] **Step 1: 만들기**

Run: `node tests/tools/hunt-frames.mjs fixture $SCRATCH/hunt-frames tests/fixtures/hunt-live.js 재획비 경쿠`
Expected: 약 150~200장, 파일 1MB 아래(`ls -l tests/fixtures/hunt-live.js`). 1MB를 넘으면 `fixture`의 노란 숫자 표본 수(30)를 20으로 줄여 다시 만든다.

- [ ] **Step 2: 노란 숫자가 이 아이콘들에서도 맞게 읽히는지(기존 읽기) 시험 쓰기**

`tests/hunt-live.test.js`(새 파일):

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { ocrBuffTimer } from '../src/core/detect-core.js';
import { HUNT_LIVE, rgbaOf } from './fixtures/hunt-live.js';

const yellowOnes = HUNT_LIVE.filter(o => !o.gone && o.r < 598);

test('실제 화면 공유: 재획비·경쿠의 노란 숫자(10분 미만)를 남은 시간 ±1초로 읽고 틀린 값은 없다', () => {
  const bad = [], miss = [];
  for (const o of yellowOnes) { const r = ocrBuffTimer(rgbaOf(o), o.w, o.h); if (!r) miss.push(o.r); else if (Math.abs(r.value - o.r) > 1) bad.push([o.name, o.r, r.text]); }
  assert.deepEqual(bad, []);
  assert.ok(miss.length <= 0.05 * yellowOnes.length, `못 읽음 ${miss.length}/${yellowOnes.length}: ${miss}`);
});

test('실제 화면 공유: 10분 이상(작은 흰 숫자만 있는) 아이콘과 사라진 뒤 자리는 노란 숫자로 읽지 않는다', () => {
  for (const o of HUNT_LIVE.filter(o => o.gone || o.r >= 602)) assert.equal(ocrBuffTimer(rgbaOf(o), o.w, o.h), null, `${o.name} r=${o.r}`);
});
```

**구현 중 수정(2026-12-02):** 게임은 노란 숫자를 "5"까지만 찍고 마지막 몇 초는 숫자 없이 두며, 남은 초를 올림해 찍고, 끝 시각 추정에 ±0.6초 오차가 있다. 그래서 커밋한 시험은 노란 숫자 표본을 `4.5 ≤ r < 598`로, 맞게 읽음을 `읽은 값 - r`이 -0.5~+1.5초로 본다(`tests/hunt-live.test.js`).

- [ ] **Step 3: 돌리기**

Run: `node --test tests/hunt-live.test.js`
Expected: PASS 2. 실패하면 `bad`/`miss`의 프레임을 `view`로 열어 원인을 본다. 기존 `ocrBuffTimer`가 이 아이콘 바탕(금색 병의 노란빛)에서 숫자 아닌 노란 조각을 읽는 경우라면 `superpowers:systematic-debugging`으로 따로 고치고(별도 커밋), 이 계획은 그 뒤에 잇는다.

- [ ] **Step 4: 커밋**

```bash
git add tests/fixtures/hunt-live.js tests/hunt-live.test.js
git commit -m "재획 아이콘 실제 화면 공유 시험 데이터와 노란 숫자 읽기 시험

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: 작은 흰 숫자(남은 분) 읽기 `ocrBuffMinutes`

**Files:**
- Modify: `src/core/detect-core.js` (`ocrBuffTimer` 함수 뒤, `UNREAD_MS` 앞)
- Test: `tests/hunt-live.test.js`

- [ ] **Step 1: 실패하는 시험 쓰기**

`tests/hunt-live.test.js` 위 import를 바꾸고 시험을 더한다:

```js
import { ocrBuffMinutes, ocrBuffTimer } from '../src/core/detect-core.js';
```

```js
const minuteOnes = HUNT_LIVE.filter(o => !o.gone && o.r >= 602 && o.r % 60 >= 1 && o.r % 60 <= 59);

test('실제 화면 공유: 10분 이상 아이콘의 작은 흰 숫자를 남은 분으로 읽고 틀린 값은 없다', () => {
  const bad = [], miss = [];
  for (const o of minuteOnes) { const r = ocrBuffMinutes(rgbaOf(o), o.w, o.h), want = Math.floor(o.r / 60); if (!r) miss.push([o.name, want]); else if (r.value !== want) bad.push([o.name, want, r.text]); }
  assert.deepEqual(bad, []);
  assert.ok(miss.length <= 0.05 * minuteOnes.length, `못 읽음 ${miss.length}/${minuteOnes.length}: ${JSON.stringify(miss)}`);
});

test('실제 화면 공유: 10분 미만(노란 숫자) 아이콘과 사라진 뒤 자리는 분으로 읽지 않는다', () => {
  for (const o of HUNT_LIVE.filter(o => o.gone || o.r < 598)) assert.equal(ocrBuffMinutes(rgbaOf(o), o.w, o.h), null, `${o.name} r=${o.r}`);
});

test('2026-11-11 스크린샷의 작은 흰 숫자 아이콘("28"·"13"·"17")에서도 엉뚱한 값을 내지 않는다(읽거나 null)', async () => {
  const { BUFF_TIMERS, rgbaOf: rgba32 } = await import('./fixtures/buff-timers.js');
  for (const o of BUFF_TIMERS) { const r = ocrBuffMinutes(rgba32(o), 32, 32); if (r) assert.ok(r.value >= 10 && r.value <= 99, `(${o.x},${o.y}) ${r.text}`); }
});
```

- [ ] **Step 2: 실패 확인**

Run: `node --test tests/hunt-live.test.js`
Expected: FAIL, `does not provide an export named 'ocrBuffMinutes'`

- [ ] **Step 3: 덩어리 찾기와 빈 글자표로 구현**

`src/core/detect-core.js`의 `ocrBuffTimer` 함수가 끝난 뒤(`// 읽은 숫자로 남은 시간 갱신` 주석 위)에 추가:

```js
/* ===== 버프 아이콘 왼쪽 아래 작은 흰 숫자(남은 분) 읽기 (묶음 8, 2026-12-02) =====
   30분짜리 버프는 10분 넘게 남았으면 아이콘 왼쪽 아래에 검은 테두리의 작은 흰 숫자로 남은 분을 찍는다(10분 미만은 가운데 노란 숫자).
   노란 숫자보다 작은 다른 글꼴이라(2026-11-11 스크린샷에서 높이 약 6~8px) 글자 모양을 따로 둔다. 한 자리 숫자는 중첩 수일 수 있어 두 자리(10~99)만 받는다 */
export const BUFF_MIN_GLYPHS={};      // Task 9 Step 5에서 실제 화면 공유 프레임으로 채운다(tests/tools/hunt-frames.mjs glyphs)
const BM_REGION=[0,0.5,0.7,1];         // 찾을 자리(아이콘 크기 비율 [x0,y0,x1,y1])
const BM_LUMA=170, BM_SAT=70;          // 흰 글자 픽셀: 밝고 색이 거의 없다(2026-11-11 스크린샷의 작은 숫자)
const BM_H=[0.12,0.3];                 // 숫자 덩어리 높이 / 아이콘 높이
const BM_MAX_DIST=12;                  // 받아들일 글자 거리(glyphGrid 칸마다 덮인 비율 차의 합)
let BM_GRIDS=null;
const bmGrids=()=>BM_GRIDS||(BM_GRIDS=Object.entries(BUFF_MIN_GLYPHS).flatMap(([ch,list])=>list.map(s=>{ const rows=s.split(' '); return {ch,g:glyphGrid((x,y)=>rows[y][x]==='#',rows[0].length,rows.length)}; })));
// 아이콘 상자(RGBA, W×H)의 왼쪽 아래 자리에서 흰 글자 덩어리(8-연결) 중 숫자 높이인 것을 왼쪽부터. 각각 {w,h,on(x,y)}
export function buffMinuteBlobs(rgba,W,H){
  const x0=Math.floor(W*BM_REGION[0]), y0=Math.floor(H*BM_REGION[1]), w=Math.ceil(W*BM_REGION[2])-x0, h=Math.ceil(H*BM_REGION[3])-y0;
  const on=new Uint8Array(w*h), lab=new Int32Array(w*h).fill(-1), comps=[];
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){ const j=((y0+y)*W+x0+x)*4, r=rgba[j], g=rgba[j+1], b=rgba[j+2];
    on[y*w+x]=0.299*r+0.587*g+0.114*b>=BM_LUMA&&Math.max(r,g,b)-Math.min(r,g,b)<=BM_SAT?1:0; }
  for(let i=0;i<w*h;i++){ if(!on[i]||lab[i]>=0) continue;
    const c={l:w,r:-1,t:h,b:-1,px:[]}, st=[i]; lab[i]=comps.length;
    while(st.length){ const k=st.pop(), x=k%w, y=(k-x)/w; c.px.push(k); if(x<c.l)c.l=x; if(x>c.r)c.r=x; if(y<c.t)c.t=y; if(y>c.b)c.b=y;
      for(let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++){ const nx=x+dx, ny=y+dy; if(nx<0||ny<0||nx>=w||ny>=h) continue; const n=ny*w+nx; if(on[n]&&lab[n]<0){ lab[n]=comps.length; st.push(n); } } }
    comps.push(c); }
  return comps.filter(c=>{ const ch=c.b-c.t+1; return ch>=BM_H[0]*H&&ch<=BM_H[1]*H; }).sort((p,q)=>p.l-q.l)
    .map(c=>{ const set=new Set(c.px); return {w:c.r-c.l+1,h:c.b-c.t+1,on:(x,y)=>set.has((c.t+y)*w+c.l+x)}; });
}
// 남은 분을 읽어 {value(분), text} 반환. 숫자 덩어리가 둘이 아니거나 글자표와 멀면 null
export function ocrBuffMinutes(rgba,W,H){
  const blobs=buffMinuteBlobs(rgba,W,H); if(blobs.length!==2) return null;
  let text='';
  for(const b of blobs){ const g=glyphGrid(b.on,b.w,b.h); let best=null;
    for(const G of bmGrids()){ let d=0; for(let i=0;i<g.length;i++) d+=Math.abs(g[i]-G.g[i]); if(!best||d<best.d) best={d,ch:G.ch}; }
    if(!best||best.d>BM_MAX_DIST) return null; text+=best.ch; }
  return /^[1-9]\d$/.test(text)?{value:+text,text}:null;
}
```

- [ ] **Step 4: 아직 실패(글자표가 비어 있음) 확인**

Run: `node --test tests/hunt-live.test.js`
Expected: "작은 흰 숫자를 남은 분으로 읽고" 시험만 FAIL(못 읽음이 거의 전부), 나머지 PASS

- [ ] **Step 5: 글자 모양 뽑아 채우기**

Run: `node tests/tools/hunt-frames.mjs glyphs $SCRATCH/hunt-frames 재획비 && node tests/tools/hunt-frames.mjs glyphs $SCRATCH/hunt-frames 경쿠`
Expected:
- "덩어리가 둘이 아니라 뺀 프레임"이 쓴 프레임의 5% 아래. 많으면 "덩어리 높이 분포"를 보고 `BM_H`를, 덩어리가 아예 없으면 `view`로 숫자 자리를 열어 `BM_REGION`·`BM_LUMA`·`BM_SAT`를 고친 뒤 다시 돌린다.
- 숫자 0~9가 모두 나온다(십의 자리 1·2, 일의 자리 0~9).
- 마지막 줄에 `export const BUFF_MIN_GLYPHS={...};`

두 출력의 모양을 숫자별로 합쳐(같은 문자열은 한 번) `src/core/detect-core.js`의 `export const BUFF_MIN_GLYPHS={};` 줄을 그 값으로 바꾸고, 주석을 `// 실제 화면 공유(YYYY-MM-DD, 재획비·경쿠 N프레임)에서 뽑은 모양. 같은 숫자도 찍힌 자리에 따라 1px씩 달라 여러 모양을 둔다`로 바꾼다.

- [ ] **Step 6: 통과 확인**

Run: `node --test tests/hunt-live.test.js && npm test`
Expected: PASS 5, 전체 실패 0. 틀린 값(`bad`)이 있으면 그 숫자의 모양이 비슷한 다른 숫자와 가까운 것이므로 `BM_MAX_DIST`를 낮추거나(못 읽음 5% 안에서) 모양을 더한다. 틀린 값 0은 꼭 지킨다.

- [ ] **Step 7: 커밋**

```bash
git add src/core/detect-core.js tests/hunt-live.test.js
git commit -m "버프 아이콘 왼쪽 아래 작은 흰 숫자(남은 분) 읽기: 실제 화면 공유에서 뽑은 글자 모양, 두 자리만

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 10: 내장 아이콘(재획비·경쿠)과 기준값

**Task 7에서 확인한 것(2026-12-02 프레임, 실행 중 추가):**
- 템플릿: `$SCRATCH/tpl-potion.png`(프레임 `1796179935433.png`의 (528,137) 32×32), `$SCRATCH/tpl-coupon.png`((368,137) 32×32). 쿠폰은 **×3**이다([사용자]·[확인]). ×4 프레임은 없다.
- 배수 글자 자리는 비율 x 0.47~0.94, y 0.06~0.41. 지금 `HUNT_TPL_SKIPS`의 `[0.55,0,1,0.38]`은 '×'의 왼쪽 열을 남긴다 → **`[0.45,0,1,0.42]`로 넓힌다**(×4에도 맞게).
- 모서리가 둥글어 네 모서리 약 3×3px(비율 0.1)에 게임 화면이 들어온다. 모서리를 빼면 늦은 때 진짜 점수가 크게 오른다(재획비 0.678 → 0.978) → **네 모서리 `[0,0,0.1,0.1],[0.9,0,1,0.1],[0,0.9,0.1,1],[0.9,0.9,1,1]`도 뺀다.**
- 회색 덮개가 아래에서 경과 비율만큼 차오른다(10분에 한 번에 어두워지지 않음). 덮개 경계가 비교 영역을 지나는 동안 점수가 떨어진다. 그래서 a(10분 이상)·b(10분 미만)로 나누는 대신 b(노란 띠·작은 숫자·배수·모서리를 뺌) 하나만으로 충분한지 먼저 `score`로 본다.
- 회색 무늬 점수(b+모서리): 재획비 진짜 하위 5% 0.883~0.923, 다른 아이콘 최고 0.768 / 경쿠 진짜 0.916~0.927, 다른 아이콘 최고 **0.891**(1번째 줄 남색 스킬 아이콘, VIP 0.886, EXP+ 0.86). → **경쿠는 색 확인(`HUNT_FILL`)이 필요하다**(Step 5 규칙 2).
- 버프창 줄이 끝난 뒤 5~6줄로 늘어 맨 아래 줄이 창 높이의 약 0.295까지 내려온다 → `PRESETS.hunt.area` 높이를 0.3에서 **0.35**로.
- 보스 체력 막대가 생기면 버프창 전체가 37px 내려가고, 마우스를 버프 위에 두면 설명 창이 덮는다(12:11, 11:54). 이때 못 찾는 몇 초는 읽어 둔 시간으로 버틴다.
- `track`은 켜기 전·끝난 뒤에 다른 아이콘을 0.80~0.83으로 잡는다 → `clip`으로 진짜 구간만 남긴 track 파일을 쓴다(재획비 11:50:50.122~12:20:48.594, 경쿠 ~12:20:58.600). `score`의 "있음/없음"도 이 파일로 가른다.

**Files:**
- Modify: `src/core/preset-data.js` (`rune` 뒤)
- Modify: `src/core/targets.js` (`PRESETS`에 `hunt`, 필요하면 `HUNT_TPL_SKIPS`를 확인한 값으로)
- Modify: `src/core/hunt.js` (`defaultThreshold`)
- Create: `tests/fixtures/hunt-bar-live.js`(도구 출력)
- Test: `tests/hunt-live.test.js`, `tests/hunt-target.test.js`

- [ ] **Step 1: 아이콘 그림 넣기**

Task 7의 `tpl-potion.png`, `tpl-coupon.png`를 data URL로:

Run: `node -e "for(const f of process.argv.slice(1)) console.log(f, 'data:image/png;base64,'+require('fs').readFileSync(f).toString('base64'))" $SCRATCH/tpl-potion.png $SCRATCH/tpl-coupon.png`

`src/core/preset-data.js`의 `rune:[…],` 다음 줄에(각 `url`에 위 출력을 그대로):

```js
// 재획(묶음 8): 실제 화면 공유(2026-12-02, 메이플 창 1366×796, 아이콘 32px)에서 켠 지 1분쯤 된 아이콘을 테두리째 잘랐다. 왼쪽 아래 작은 숫자·경쿠의 배수 글자·둥근 모서리는 비교에서 뺀다(PRESETS.hunt)
huntPotion:'data:image/png;base64,…',   // 재물 획득의 비약(금색 병)
huntCoupon:'data:image/png;base64,…',   // 경험치 쿠폰 ×3(흰 단풍잎). ×4도 배수 글자만 다르다고 본다 [사용자, ×4는 미확인]
```

- [ ] **Step 2: `PRESETS.hunt` 넣기**

`src/core/targets.js`의 `PRESETS` 안, `rune:{…},` 뒤에:

```js
  // 재획(묶음 8): 재물 획득의 비약·경험치 쿠폰. 아이콘마다 10분 이상(a)·10분 미만(b) 두 마스크로 잰다(HUNT_TPL_SKIPS, src/core/hunt.js).
  // 검색 영역·배율·크기 맞추기는 솔 야누스와 같다(버프창 = 화면 오른쪽 위)
  hunt:{scales:[1,1.25,1.5], sweep:true, area:f=>({x:Math.round(f.w*0.35),y:0,w:Math.round(f.w*0.65),h:Math.round(f.h*0.3)}),
    get icons(){ return huntIcons||(huntIcons=[['재획비',PRESET_ICONS.huntPotion],['경쿠',PRESET_ICONS.huntCoupon]].flatMap(([name,url])=>Object.entries(HUNT_TPL_SKIPS).map(([vid,skip])=>({name,url,vid,skip,...(HUNT_FILL[name]||{})})))); }},
```

`PRESETS` 정의 바로 위에:

```js
let huntIcons=null;
// 재획 아이콘의 색 확인(Step 5에서 필요할 때만 채운다). 예: {재획비:{fillAt:[0.5,0.45],fill:(r,g,b)=>…}}
const HUNT_FILL={};
```

`HUNT_TPL_SKIPS`는 Task 3에서 같은 파일에 두었다. `targets.js`에 `hunt.js` import를 더하지 않는다(`tests/kinds.test.js`의 종류 목록 시험이 깨진다).

- [ ] **Step 3: 버프창 조각 시험 데이터**

`log.jsonl`과 `track-*.json`에서 고른다:
- 재획 있음(T) 4장: 켠 지 1분(둘 다 10분 이상), 25분 남음, 5분 남음(둘 다 노란 숫자), 재획비만 있는 프레임(없으면 경쿠만, 둘 다 같이 끝나면 생략하고 3장).
- 재획 없음(N) 3장: 켜기 전, 끝난 뒤 30초, 끝난 뒤 1분.

Run: `node tests/tools/hunt-frames.mjs bars $SCRATCH/hunt-frames tests/fixtures/hunt-bar-live.js T1,T2,T3,T4 N1,N2,N3`
Expected: 7장, 파일 1MB 아래.

- [ ] **Step 4: 찾기 시험 쓰기**

`tests/hunt-live.test.js`에 추가:

```js
import { detect } from './sim.js';
import { toGray } from '../src/core/match.js';
import { PRESETS } from '../src/core/targets.js';
import { HUNT_BARS, rgbaOf as barRgba } from './fixtures/hunt-bar-live.js';
import { JANUS_SHOTS, shotPx } from './fixtures/janus-shots.js';
import { BUFF_BAR, buffBarPx } from './fixtures/buff-bar-live.js';

const HUNT_THRESHOLD = 0.8;   // Step 5에서 정한 값으로 바꾼다(KINDS.hunt.defaultThreshold와 같게)
const huntBest = (px, W, H) => detect(toGray(px, W * H), W, H, PRESETS.hunt.icons, PRESETS.hunt.scales, null, { px }).best;

test('실제 화면 공유: 재획 아이콘이 있는 버프창에서는 기준값을 넘고, 없는 버프창에서는 못 넘는다', () => {
  for (const o of HUNT_BARS) { const b = huntBest(barRgba(o), o.w, o.h);
    if (o.has) assert.ok(b.score >= HUNT_THRESHOLD + 0.05, `있음 ${o.t}: ${b.score} ${b.ig.name}/${b.ig.vid}`);
    else assert.ok(b.score < HUNT_THRESHOLD - 0.1, `없음 ${o.t}: ${b.score} ${b.ig.name}/${b.ig.vid}`); }
});

test('다른 날 버프창(솔 야누스 스크린샷, 2026-11-15 화면 공유 버프창)에서 재획을 잡지 않는다', () => {
  for (const o of JANUS_SHOTS) assert.ok(huntBest(shotPx(o), o.w, o.h).score < HUNT_THRESHOLD - 0.1, `야누스 ${o.text}`);
  assert.ok(huntBest(buffBarPx(), BUFF_BAR.w, BUFF_BAR.h).score < HUNT_THRESHOLD - 0.1, '2026-11-15 버프창');
});
```

`tests/hunt-target.test.js`에 추가:

```js
test('재획: 내장 아이콘이 생겼으니 추가하자마자 preset "hunt"(등록 없이 자동 검색)', () => {
  const s = emptyStore();
  assert.equal(addKindTarget(s, 'hunt').target.preset, 'hunt');
});
```

- [ ] **Step 5: 일치도를 재고 기준값·색 확인 정하기**

Run: `node tests/tools/hunt-frames.mjs score $SCRATCH/hunt-frames`
Expected: "재획 있음 최저"와 "없음 최고"가 출력된다.

정하는 규칙:
1. `있음 최저 - 없음 최고 ≥ 0.15`이면 기준값 = 두 값의 가운데(소수 둘째 자리 내림). 색 확인 없이 간다.
2. 0.15보다 작으면, "없음 높은 5장"을 `view`로 열어 무엇을 잡았는지 본다.
   - 다른 버프 아이콘이면 색 확인을 넣는다. 재획비는 금색 병 가운데(`fillAt:[0.5,0.45]`), 경쿠는 바탕 파랑(`fillAt:[0.2,0.2]`) 자리의 색을 "있음"·"없음" 프레임에서 `view`로 확인해 범위를 정하고, `HUNT_FILL`에 넣는다. 예: `{재획비:{fillAt:[0.5,0.45],fill:(r,g,b)=>r>=180&&g>=140&&b<=110}, 경쿠:{fillAt:[0.2,0.2],fill:(r,g,b)=>b-r>=50&&b>=150}}`(숫자는 확인한 값으로).
   - 다시 `score`를 돌려 1을 만족할 때까지.
3. "있음 낮은 5장"이 10분 경계 근처(어둡게 바뀌는 순간)에만 몰려 있고 그 밖은 높으면, 그 프레임들을 열어 `HUNT_TPL_SKIPS`의 a·b 자리를 고친다(작은 숫자 자리, 노란 숫자 띠, 배수 글자 자리). 바꾸면 `tests/hunt.test.js`의 `tplVariants` 시험은 값을 그대로 비교하므로 통과한다.

정한 기준값을 `src/core/hunt.js`의 `registerKind('hunt',{…})`에 `defaultThreshold:<값>,`으로 넣고, `tests/hunt-live.test.js`의 `HUNT_THRESHOLD`도 같은 값으로 바꾼다. `HUNT_TPL_SKIPS` 위 주석을 확인한 날짜·근거로 고친다.

- [ ] **Step 6: 통과 확인**

Run: `node --test tests/hunt-live.test.js tests/hunt-target.test.js && npm test`
Expected: 모두 PASS, 전체 실패 0

- [ ] **Step 7: 커밋**

```bash
git add src/core/preset-data.js src/core/targets.js src/core/hunt.js tests/fixtures/hunt-bar-live.js tests/hunt-live.test.js tests/hunt-target.test.js
git commit -m "재획 내장 아이콘(재획비·경쿠): 실제 화면 공유에서 자르고, 10분 이상·미만 마스크와 기준값을 실제 프레임으로 정함

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 11: 실제 재획 한 번을 틱 순서로 다시 넣기

**Files:**
- Create: `tests/fixtures/hunt-timeline.js`(도구 출력)
- Test: `tests/hunt-live.test.js`

- [ ] **Step 1: 시험 데이터 만들기**

Run(오래 걸린다. 프레임마다 앱처럼 찾는다): `node tests/tools/hunt-frames.mjs timeline $SCRATCH/hunt-frames tests/fixtures/hunt-timeline.js 재획비 경쿠`
Expected: 프레임 수만큼(약 2000), 파일 200KB 아래.

- [ ] **Step 2: 시험 쓰기**

`tests/hunt-live.test.js`에 추가:

```js
import { newState } from '../src/core/detect-core.js';
import { setHooks } from '../src/core/hooks.js';
import { KINDS } from '../src/core/kinds.js';
import '../src/core/hunt.js';
import { HUNT_TIMELINE } from './fixtures/hunt-timeline.js';

test('실제 재획 한 번을 틱(0.5초) 순서로 넣으면: 세는 남은 시간이 실제와 맞고, 미리 알림 한 번(남은 9~11.5초), 끝 한 번(마지막 아이콘이 끝난 뒤 0~4초)', () => {
  const K = KINDS.hunt, t = { id: 'u1', kind: 'hunt', name: '재획', sayName: null, preset: 'hunt', enabled: true, threshold: HUNT_THRESHOLD, area: null, tpl: null, frameW: 0, frameH: 0, p: { leadSec: 10 } };
  const st = newState(), ends = HUNT_TIMELINE.ends; let cur = null, lastName = null, graceUntil = 0;
  setHooks({
    readBuffTimer: () => ({ rect: null, read: cur.y == null ? null : { value: cur.y, text: String(cur.y) } }),
    readBuffMinutes: () => ({ rect: null, read: cur.m == null ? null : { value: cur.m, text: String(cur.m) } }),
  });
  const evs = [], wrong = [];
  for (const f of HUNT_TIMELINE.frames) for (const dt of [0, 500]) {
    cur = f; const now = f.t + dt, hit = f.s >= HUNT_THRESHOLD;
    for (const e of K.step(t, st, { score: f.s, pos: { x: 0, y: 0, w: 46, h: 46 }, t: { name: f.n } }, null, now)) if (e === 'pre' || e === 'end') evs.push([e, now]);
    if (hit && f.n !== lastName) { lastName = f.n; graceUntil = now + 3000; }       // 아이콘이 바뀐 뒤 3초는 새 값을 확인하는 중
    if (hit && now >= graceUntil && st.remain != null && !st.held) {
      const est = st.remain - (now - st.remainAt) / 1000, real = (ends[f.n] - now) / 1000;
      if (st.assumed ? est < real - 61 || est > real + 61 : Math.abs(est - real) > 2) wrong.push([new Date(now).toISOString(), f.n, +est.toFixed(1), +real.toFixed(1)]);
    }
  }
  assert.deepEqual(wrong, []);
  assert.deepEqual(evs.map(e => e[0]), ['pre', 'end']);
  const preLeft = Object.values(ends).map(E => (E - evs[0][1]) / 1000);
  assert.ok(preLeft.some(r => r >= 9 && r <= 11.5), `미리 알림 때 남은 ${preLeft}`);
  // 끝 알림은 노란 숫자로 구한 끝(ends)이 아니라 아이콘이 실제로 사라진 때와 비교한다. 2026-12-02 프레임에서 경쿠는 노란 숫자로 구한 끝보다
  // 약 10초 늦게 사라졌다(같이 켠 버프 몇 개와 함께). 마지막으로 보인 때(lastSeen) 뒤 0~4초 안이면 맞다
  const seen = Math.max(...Object.values(HUNT_TIMELINE.lastSeen));
  const endLate = (evs[1][1] - seen) / 1000;
  assert.ok(endLate >= 0 && endLate <= 4, `끝 알림이 마지막으로 보인 때보다 ${endLate}초 뒤`);
});
```

- [ ] **Step 3: 돌리기**

Run: `node --test tests/hunt-live.test.js`
Expected: PASS. 실패하면:
- `wrong`이 있으면 그 시각의 프레임을 `view`로 열고, `timeline` 출력에서 그 앞뒤 `y`/`m`을 본다. 같은 오읽기가 두 번 이어진 것이면 Task 9의 글자표를 고친다(틀린 값 0이 목표).
- 이벤트가 더 있으면(예: `end`가 둘) 그 사이 `s`가 기준값 아래로 떨어진 구간을 찾아 Task 10 Step 5의 3번(마스크)이나 기준값을 다시 본다.

- [ ] **Step 4: 커밋**

```bash
git add tests/fixtures/hunt-timeline.js tests/hunt-live.test.js
git commit -m "실제 재획 한 번의 프레임별 감지·읽은 값을 틱 순서로 넣는 시험: 틀린 시간 없이 미리 알림·끝 알림 한 번씩

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 12: 앱에서 작은 숫자 읽기 훅 꽂기

**Files:**
- Modify: `src/app/detect-run.js` (import 9행, `readBuffTimer` 함수 뒤)
- Modify: `src/app/boot.js` (`detect-run.js` import와 `setHooks`)

- [ ] **Step 1: `readBuffMinutes` 추가**

`src/app/detect-run.js` 9행 import를 바꾼다:

```js
import {newState,ocrBuffMinutes,ocrBuffTimer,ocrSevenSeg} from '../core/detect-core.js';
```

`readBuffTimer` 함수 바로 뒤에:

```js
// 버프 아이콘 상자에서 왼쪽 아래 작은 흰 숫자(남은 분) 읽기(재획, 묶음 8)
export function readBuffMinutes(source, p){
  const x0=Math.max(0,Math.round(p.x)), y0=Math.max(0,Math.round(p.y)), W=Math.min(Math.round(p.x+p.w),frame.w)-x0, H=Math.min(Math.round(p.y+p.h),frame.h)-y0;
  if(W<8||H<8) return null;
  const {work,wctx}=scratch(); work.width=W; work.height=H; wctx.drawImage(source,x0,y0,W,H,0,0,W,H);
  return {rect:{x:x0,y:y0,w:W,h:H}, read:ocrBuffMinutes(wctx.getImageData(0,0,W,H).data,W,H)};
}
```

- [ ] **Step 2: 훅 꽂기**

`src/app/boot.js`:

```js
import {detectTemplate,loadTpl,readBuffMinutes,readBuffTimer,readTimer,tick} from './detect-run.js';
```

```js
  setHooks({setNote,onTargetChanged,detectTemplate,readTimer,readBuffTimer,readBuffMinutes,loadTpl,hasSource:()=>!!src});
```

- [ ] **Step 3: 빌드·시험**

Run: `npm run build && npm test`
Expected: 빌드 성공, 실패 0

- [ ] **Step 4: 커밋**

```bash
git add src/app/detect-run.js src/app/boot.js
git commit -m "앱 감지에 작은 흰 숫자(남은 분) 읽기를 꽂아 재획 카드가 10분 이상에서도 남은 분을 센다

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

# 3부: 브라우저·실제 화면·문서

### Task 13: 브라우저 시나리오

**Files:**
- Create: `tests/browser/hunt.mjs`

- [ ] **Step 1: 시나리오 쓰기**

`tests/browser/hunt.mjs`:

```js
// 재획(묶음 8): 메뉴로 추가 → 내장 아이콘 자동 검색 → 노란 숫자로 미리 알림 → 사라지면 끝 알림 한 번. 사용: sh tests/browser/run.sh hunt
const ROOT = "file://__ROOT__/tests/browser/";
const { open, check, done } = await import(ROOT + "prelude.mjs");
const { ev, wait, page } = await open(taskSpace, { connect: true });

// 1) 추가: 다른 알림 → 재획 (재획비·경쿠). 내장 아이콘이 있으니 등록 배너 없이 카드가 생긴다
await page.click("#btnAdd");
const menu = await ev(() => [...document.querySelectorAll("#addMenu button")].map(b => b.textContent));
check("메뉴: 다른 알림에 재획", menu.includes("재획 (재획비·경쿠)"), menu);
await ev(() => [...document.querySelectorAll("#addMenu button")].find(b => b.textContent === "재획 (재획비·경쿠)").click());
const t = await ev(() => { const t = store.targets.find(x => x.kind === "hunt"); return t && { id: t.id, name: t.name, preset: t.preset, reg: !!reg }; });
check("추가: 이름 재획, 내장 아이콘, 등록 배너 없음", t && t.name === "재획" && t.preset === "hunt" && !t.reg, t);

// 2) 재획비 아이콘을 버프창 자리에 두고 15초 타이머(노란 숫자)
await ev(() => { __fake.reset(); const u = PRESET_ICONS.huntPotion, i = new Image(); i.src = u; return new Promise(r => { i.onload = () => { __fake.image("potion", u, 1100, 40, i.width, i.height); __fake.timer("potion", 15); r(); }; }); });
let n = 0; while (!(await ev(id => states[id].present, t.id)) && n < 30) { await wait(500); n++; }
check("켜짐: 재획비를 찾음", await ev(id => states[id].present && states[id].icon === "재획비", t.id));
// 3) 미리 알림(10초 전)
n = 0; while (!(await ev(() => __fake.spoken.includes("재획 곧 끝나요"))) && n < 20) { await wait(500); n++; }
check("미리 알림: 재획 곧 끝나요", await ev(() => __fake.spoken.includes("재획 곧 끝나요")));
// 4) 끝: 타이머가 끝나면 아이콘을 지운다 → 읽어 둔 끝 시각 + 2초 뒤 끝 알림 한 번
await wait(6000); await ev(() => __fake.show("potion", false));
n = 0; while (!(await ev(() => __fake.spoken.includes("재획 끝났어요"))) && n < 20) { await wait(500); n++; }
await wait(3000);
const sp = await ev(() => __fake.spoken.slice());
check("끝 알림: 재획 끝났어요 한 번", sp.filter(s => s === "재획 끝났어요").length === 1, sp);
const card = await ev(id => document.querySelector(`#card-${id} [data-s=status]`).textContent, t.id);
check("카드: 꺼져 있음", card === "꺼져 있음", card);
done();
```

- [ ] **Step 2: 돌리기**

Run: `sh tests/browser/run.sh hunt`
Expected: `hunt RESULT 6 passed, 0 failed`. 실패하면:
- "켜짐"이 안 되면 가짜 화면(1280×720)에서 그 자리(1100,40)가 `PRESETS.hunt.area` 안인지(가로 448~1280, 세로 0~216), 내장 아이콘 크기가 1·1.25·1.5배 검색에 걸리는지 본다.
- 켜졌는데 미리 알림이 없으면 카드 문구가 `켜짐 · …못 읽었어요`인지 본다. 가짜 화면은 노란 숫자를 9px로 찍는데, `ocrBuffTimer`는 숫자 높이가 아이콘 높이의 0.18 이상이어야 읽는다(`src/core/detect-core.js:124`). 내장 아이콘이 50px을 넘으면 못 읽으므로, 이 시나리오에서는 `__fake.image`의 너비·높이를 아이콘 크기 그대로 두고 숫자 대신 `__fake.timer` 없이 "한 번도 못 읽은 채 사라지면 10초 뒤 끝" 경로만 확인하도록 3)을 빼고 4)의 기다림을 12초로 바꾼다(미리 알림은 Task 11의 실제 프레임 시험이 맡는다).

- [ ] **Step 3: 전체 시나리오**

Run: `sh tests/browser/run.sh`
Expected: 모든 줄 `0 failed`

- [ ] **Step 4: 커밋**

```bash
git add tests/browser/hunt.mjs
git commit -m "재획 브라우저 시나리오: 메뉴로 추가 → 내장 아이콘 찾기 → 곧 끝나요 → 끝났어요 한 번

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 14: 사용자와 실제 화면 확인 (사용자 참여)

- [ ] **Step 1: 개발 서버로 재획 한 번**

사용자에게 부탁한다: `npm run dev`(8765)를 평소 브라우저(크롬)에서 열고 메이플 창을 공유한 뒤, "+ 대상 추가 → 재획"을 추가하고 재획을 한 번 한다. 탭은 평소처럼 뒤로 숨긴다.

확인할 것(사용자에게 화면·소리를 물어 적는다):
1. 켠 직후 카드가 `약 29분`이 되는지(10분 이상), 10분 아래에서 `남은 시간 09:5x`로 바뀌는지.
2. "재획 곧 끝나요"가 남은 10초쯤 한 번, "재획 끝났어요"가 끝난 뒤 몇 초 안에 한 번.
3. 사냥 중 다른 창을 버프창 위에 잠깐 올렸다 내려도 "재획 끝났어요"가 울리지 않는지.
4. 카드의 감지 시간(ms): 재획 대상의 평균이 솔 야누스와 비슷한지. 탭이 보일 때 30ms를 넘으면 `PRESETS.hunt`에 `scanStep:2`를 더하고(못 찾았을 때 틱마다 후보 둘씩) 다시 잰다.
5. 직접 등록 경로(검토 2026-12-02: b 마스크는 아이콘의 약 24%만 비교하고, Task 10·13은 내장 아이콘만 검증한다): 카드의 "등록"으로 재획비 아이콘을 직접 지정한 뒤 재획 없는 화면(재획이 끝난 뒤 1분)에서 카드가 "꺼져 있음"으로 남는지, 미리보기 캔버스의 일치도가 기준값보다 충분히 낮은지(0.1 이상 차이) 본다. 버프가 끝나 버프 줄이 당겨질 때 이웃 아이콘을 잡아 끝 알림이 늦거나 두 번 울리지 않는지도 본다. 문제가 있으면 `HUNT_TPL_SKIPS.b`의 뺄 자리를 줄이거나, 직접 등록에도 색 확인을 쓰도록(`measureIn`의 `!t.tpl` 조건) 바꾸는 것을 사용자와 정한다. 확인을 마치면 "기본 아이콘으로 되돌리기"로 돌려 놓는다.

- [ ] **Step 2: 문제가 있으면**

`superpowers:systematic-debugging`으로 원인을 찾고, 고친 뒤 Task 11 시험이 그대로 통과하는지 본다. 고친 내용은 따로 커밋한다.

---

### Task 15: 문서·음성 마무리

**Files:**
- Modify: `PRODUCT.md`
- Modify: `public/voice/manifest.json`, `public/voice/Erinome/*.mp3`(도구 출력)

- [ ] **Step 1: PRODUCT.md**

다음을 고친다(확인한 숫자는 `$SCRATCH/hunt-facts.md`와 Task 8~14의 실제 출력에서 옮긴다. 확인하지 못한 것은 [미확인]으로 남긴다):
1. "감지 대상" 표 아래에 '재획' 행:
   `| 재획 (재획비·경쿠) | 내장 아이콘 둘(재물 획득의 비약, 경험치 쿠폰 ×4. 배수 글자는 빼고 비교, 2026-12-02)을 버프창에서 1·1.25·1.5배로 찾고, 10분 이상·미만 두 마스크로 잰다. 하나라도 보이면 켜짐. 남은 시간은 10분 이상은 왼쪽 아래 작은 흰 숫자(분), 10분 미만은 가운데 노란 숫자(초). 읽어 둔 끝 시각 + 2초까지(못 읽었으면 마지막으로 본 뒤 10초) 안 보여도 켜짐 | N초 전 미리 알림 "재획 곧 끝나요"(기본 10초), 둘 다 사라지면 "재획 끝났어요" |`
2. "버프 남은 시간 읽기"의 "30분짜리처럼 긴 버프는 큰 숫자가 보이기 시작한 뒤부터 센다(언제부터 보이는지는 확인 못 함)"를 확인한 사실로 바꾼다: 10분 미만부터 노란 숫자, 10분 이상은 왼쪽 아래 작은 흰 숫자(남은 분, 내림/올림 확인 결과), 근거 프레임 날짜.
3. 새 절 "재획 끝 알림 [코드, 2026-12-02]": 사용자 요청과 결정(스펙 1절), 프레임 모은 조건(창 크기, 장 수), 확인한 사실(Task 7 Step 4의 5가지), 시험 데이터(`hunt-live.js`, `hunt-bar-live.js`, `hunt-timeline.js`)와 결과(틀린 값 0, 일치도 있음 최저·없음 최고, 미리 알림·끝 알림 시각), 남은 위험(분 추정으로 세는 동안 캐릭터를 바꾸는 등으로 아이콘이 정말 사라져도 그 분이 끝날 때까지 켜짐으로 센다 — 부스터·야누스의 "남은 위험"과 같은 구조, 두 버프를 다른 때 켜면 미리 알림이 두 번).
4. "정해 둔 알림 정책"의 "꺼짐류 알림을 쓰지 않는다" 항목 끝에: `예외: 재획 대상의 "재획 끝났어요"(2026-12-02 사용자 결정). 미리 알림을 울린 주기에도 울린다.`
5. "Evidence on Hand"에 새 시험 데이터 세 개.
6. "미정"의 "내장 기본 아이콘을 더 늘릴지(다른 버프, 재획비 등)"에서 재획비를 뺀다(재획비·경쿠는 내장).

- [ ] **Step 2: 음성 만들기**

사용자에게 부탁한다: 앱의 "설정 백업 → 내보내기"로 재획 대상이 들어간 백업 파일을 저장해 경로를 알려 달라(`BACKUP`).

Run: `npm run voice -- --backup BACKUP --dry-run`
Expected: 새로 만들 것에 "재획 곧 끝나요", "재획 끝났어요" 두 개(그 밖에 백업에 따라 더 있을 수 있음).

Run: `npm run voice -- --backup BACKUP --limit 2`
Expected: `public/voice/Erinome/`에 MP3 두 개, `manifest.json`에 두 문구. 하루 한도에 걸리면 멈추고, 다음 날 같은 명령으로 잇는다.

- [ ] **Step 3: 시험·빌드**

Run: `npm test && npm run build && sh tests/browser/run.sh voice hunt`
Expected: 실패 0

- [ ] **Step 4: 커밋**

```bash
git add PRODUCT.md public/voice
git commit -m "PRODUCT: 재획 대상·끝 알림 예외·확인한 사실 기록, 재획 음성 두 문구 추가

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

- [ ] **Step 5: 마무리**

`superpowers:finishing-a-development-branch`로 main에 합칠 방법을 사용자와 정한다(main에 올리면 Vercel이 배포한다).
