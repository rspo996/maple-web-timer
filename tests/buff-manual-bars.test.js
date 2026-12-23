import test from 'node:test';
import assert from 'node:assert/strict';
import { BUFF_TPL_THRESHOLD as TH, KINDS } from '../src/core/kinds.js';
import { bandMask, findStrips, prepStrips, prepTemplate, toGray } from '../src/core/match.js';
import { BUFF_BAR, buffBarPx } from './fixtures/buff-bar-live.js';
import { buffBar305Px } from './fixtures/buff-bar-live-305.js';

// 직접 등록한 버프(솔 야누스 말고 다른 설치기 등)를 앱(detect-run.js measureIn의 strips)과 같은 계산으로 찾는다
const [lo, hi] = KINDS.buff.timerBand;
const cut = (px, W, x, y, w, h) => { const o = new Uint8ClampedArray(w * h * 4); for (let j = 0; j < h; j++) o.set(px.subarray(((y + j) * W + x) * 4, ((y + j) * W + x + w) * 4), j * w * 4); return o; };
const register = (px, W, x, y, w, h) => { const c = cut(px, W, x, y, w, h); return { w, h, tp: prepTemplate(toGray(c, w * h), w, h, bandMask(w, h, lo, hi)), sp: prepStrips(c, w, h) }; };
const find = (px, W, H, t) => findStrips(px, toGray(px, W * H), W, H, t.tp, t.sp);
const DRAGS = [['꼭 맞게', 0, 0, 0], ['1px 크게', -1, -1, 2], ['2px 크게', -2, -2, 4], ['2px 작게', 2, 2, -4], ['3px 치우치게', -3, -1, 0]];

// 2026-11-15 실제 화면 공유 두 장(UI 약 1.43배). 첫 줄 13칸의 같은 버프가 다른 자리에 다른 숫자로 있다. SLOT[i]: 첫 장 i번째 버프의 둘째 장 칸
const { w: W, h: H } = BUFF_BAR, BARS = [buffBarPx(), buffBar305Px()], SLOT = [3, 4, 6, 0, 1, 2, 5, 7, 8, 9, 10, 11, 12], slotX = i => Math.round(15 + i * 45.35) - 1;
const STACK = 7;       // 왼쪽 아래 중첩 숫자 "20"이 찍힌 보라 아이콘: 0.59로 기준값에 못 미친다(알려진 한계)
const TWINS = [0, 1];  // 위쪽 그림이 같은 회색 아이콘 둘: 서로 구분하지 못할 수 있다(알려진 한계)
for (const [name, dx, dy, grow] of DRAGS) test(`실제 버프창 두 장: ${name} 드래그한 버프를 다른 날 화면의 제자리에서 찾고, 지우면 잡지 않는다`, () => {
  const miss = [], wrong = [];
  for (const d of [0, 1]) for (let i = 0; i < 13; i++) {
    const x = slotX(d ? SLOT[i] : i) + dx, to = slotX(d ? i : SLOT[i]), size = 46 + grow; if (x + size > W) continue;
    const t = register(BARS[d], W, x, 5 + dy, size, size), b = find(BARS[1 - d], W, H, t);
    if (Math.abs(b.x - to - dx) > 3 || Math.abs(b.y - 5 - dy) > 3 || (i !== STACK && b.score < TH)) miss.push([d, i, b.x, +b.score.toFixed(2)]);
    if (TWINS.includes(i)) continue;
    const gone = BARS[1 - d].slice(); for (let y = 3; y < 53; y++) for (let q = Math.max(0, to - 1); q < Math.min(W, to + 47); q++) gone.fill(40, (y * W + q) * 4, (y * W + q) * 4 + 3);
    const n = find(gone, W, H, t).score; if (n >= TH && !(grow === 4 && (i === 8 || i === 9))) wrong.push([d, i, +n.toFixed(2)]);   // 파랑·분홍 아이콘(8·9)을 2px 크게 드래그하면 서로 0.70~0.72(알려진 한계)
  }
  assert.deepEqual({ miss, wrong }, { miss: [], wrong: [] });
});
