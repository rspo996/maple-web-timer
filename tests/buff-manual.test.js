import test from 'node:test';
import assert from 'node:assert/strict';
import { BUFF_TPL_THRESHOLD as TH, KINDS } from '../src/core/kinds.js';
import { bandMask, findStrips, prepStrips, prepTemplate, toGray } from '../src/core/match.js';
import { normalizeTarget } from '../src/core/targets.js';
import { ocrBuffTimer } from '../src/core/detect-core.js';
import { HUNT_BARS, rgbaOf } from './fixtures/hunt-bar-live.js';
import { liveIcons } from './fixtures/buff-timers-live.js';

// 직접 등록한 버프(솔 야누스 말고 다른 설치기 등)를 앱(detect-run.js measureIn의 strips)과 같은 계산으로 찾는다
const [lo, hi] = KINDS.buff.timerBand;
const cut = (px, W, x, y, w, h) => { const o = new Uint8ClampedArray(w * h * 4); for (let j = 0; j < h; j++) o.set(px.subarray(((y + j) * W + x) * 4, ((y + j) * W + x + w) * 4), j * w * 4); return o; };
const register = (px, W, x, y, w, h) => { const c = cut(px, W, x, y, w, h); return { w, h, tp: prepTemplate(toGray(c, w * h), w, h, bandMask(w, h, lo, hi)), sp: prepStrips(c, w, h) }; };
const find = (px, W, H, t) => findStrips(px, toGray(px, W * H), W, H, t.tp, t.sp);
const DRAGS = [['꼭 맞게', 0, 0, 0], ['1px 크게', -1, -1, 2], ['2px 크게', -2, -2, 4], ['2px 작게', 2, 2, -4], ['3px 치우치게', -3, -1, 0]];

// 2026-12-02 실제 버프창(1배)에 2026-11-12 실제 야누스 아이콘을 얹은 합성 화면: "1:10"일 때 등록하고 다른 숫자·자리에서 찾아 숫자까지 읽는다
const icons = liveIcons(), byText = t => icons.find(i => i.text === t).px;
const scene = (o, px, x, y) => { const s = rgbaOf(o); for (let j = 0; j < 32; j++) s.set(px.subarray(j * 128, j * 128 + 128), ((y + j) * o.w + x) * 4); return s; };
for (const [name, dx, dy, grow] of DRAGS) test(`버프창에 얹은 설치기 아이콘: ${name} 드래그해도 찾고, 없으면 잡지 않는다`, () => {
  const miss = [], size = 32 + grow;
  for (const o of [HUNT_BARS[0], HUNT_BARS[2], HUNT_BARS[4], HUNT_BARS[6]]) {
    const t = register(scene(o, byText('1:10'), 70, 40), o.w, 70 + dx, 40 + dy, size, size);
    assert.ok(find(rgbaOf(o), o.w, o.h, t).score < TH, `없음 ${o.t}`);
    for (const [text, x, y] of [['1:05', 103, 41], ['54', 136, 8], ['30', 171, 72], ['12', 70, 40], ['8', 103, 41]]) {
      const s = scene(o, byText(text), x, y), b = find(s, o.w, o.h, t), r = ocrBuffTimer(cut(s, o.w, b.x, b.y, size, size), size, size);
      if (b.score < TH || Math.abs(b.x - x - dx) > 1 || Math.abs(b.y - y - dy) > 1 || (dx !== -3 && (!r || r.text !== text))) miss.push([o.t, text, b.x, b.y, +b.score.toFixed(2), r && r.text]);   // 3px 치우치면 찾기는 해도 숫자를 못 읽을 수 있다
    }
  }
  assert.deepEqual(miss, []);
});

test('직접 등록한 버프의 기준값: 예전 등록(0.75)도 새 기준값으로, 내장 아이콘은 그대로', () => {
  const base = { id: 'u1', kind: 'buff', name: '설치기', threshold: 0.75, area: { x: 0, y: 0, w: 99, h: 99 }, frameW: 1366, frameH: 796, p: {} };
  assert.equal(normalizeTarget({ ...base, tpl: { url: 'data:x', w: 32, h: 32 } }).threshold, TH);
  assert.equal(normalizeTarget({ ...base, id: 'sol', name: '솔 야누스' }).threshold, 0.75);
  assert.equal(normalizeTarget({ ...base, threshold: TH }).threshold, 0.75);
});
