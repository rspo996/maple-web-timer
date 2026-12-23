// 설치기 쿨타임: 실제 게임 화면의 퀵슬롯으로 잰다(2026-12-23). 쿨타임 중인 칸은 고르게 어두워지지 않아 밝기 비로는 못 가리고, 노란 숫자로 가린다
import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyIcon, cdArea, iconGain, TPL_MIN_LUMA } from '../src/core/cooldown.js';
import { ocrBuffTimer } from '../src/core/detect-core.js';
import { matchTemplate, prepTemplate, toGray } from '../src/core/match.js';
import { QS_A, QS_B, QS_C } from './fixtures/quickslot-live.js';
import { decodePng } from './png.js';
import { cut } from './sim.js';

const IMG = Object.fromEntries(Object.entries({ a: QS_A, b: QS_B, c: QS_C }).map(([k, u]) => { const d = decodePng(u); return [k, { ...d, g: toGray(d.px, d.W * d.H) }]; }));
const slot = (col, row, dx = 0, dy = 0) => ({ x: 1 + 35 * col + dx, y: (row ? 38 : 3) + dy, w: 30, h: 30 });
const rgba = (im, r) => { const o = new Uint8ClampedArray(r.w * r.h * 4); for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) for (let c = 0; c < 4; c++) o[(y * r.w + x) * 4 + c] = im.px[((r.y + y) * im.W + r.x + x) * 4 + c]; return o; };
const read = (k, col, row, dx, dy) => { const r = slot(col, row, dx, dy), v = ocrBuffTimer(rgba(IMG[k], r), r.w, r.h); return v ? v.text : null; };
const CD = { a: { '5,0': '57' }, b: { '0,0': '11', '1,0': '7', '5,0': '1:05', '10,1': '3:25' }, c: { '1,0': '9' } };   // 쿨타임 중인 칸: "열,줄" → 숫자
const CFG = { threshold: 0.7, gainHi: 0.85, gainLo: 0.65, nccDim: 0.45 };
// 밝을 때(tk) 딴 그림으로 다른 화면(k)의 같은 칸을 원본 크기로 잰다
function measure(tk, k, col, row) {
  const r = slot(col, row), T = cut(IMG[tk].g, IMG[tk].W, r), a = cdArea(r, IMG[k].W, IMG[k].H), A = cut(IMG[k].g, IMG[k].W, a);
  const m = matchTemplate(A, a.w, a.h, prepTemplate(T, r.w, r.h)), win = new Float32Array(r.w * r.h);
  for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) win[y * r.w + x] = A[(m.y + y) * a.w + m.x + x];
  return classifyIcon(m.score, iconGain(T, win, TPL_MIN_LUMA), CFG);
}

test('실제 퀵슬롯: 쿨타임 숫자는 여섯 칸 모두 맞게 읽고(2px 어긋나도), 쿨타임이 아닌 칸에서는 하나도 읽지 않는다', () => {
  const wrong = [];
  for (const k of ['a', 'b', 'c']) for (let row = 0; row < 2; row++) for (let col = 0; col < 16; col++) for (const [dx, dy] of [[0, 0], [1, 1], [-1, 1], [2, -2]]) {
    const want = CD[k][`${col},${row}`] || null, got = read(k, col, row, dx, dy);
    if (got !== want) wrong.push([k, col, row, dx, dy, got, want]);
  }
  assert.deepEqual(wrong, []);
});
test('실제 퀵슬롯: 밝기 비만으로는 쿨타임 중인 칸을 가리지 못한다(숫자로 가리는 이유). 밝은 칸은 원본 크기로 재면 ready', () => {
  assert.deepEqual([measure('a', 'b', 0, 0), measure('a', 'b', 1, 0), measure('a', 'b', 10, 1), measure('a', 'c', 1, 0)], ['unknown', 'unknown', 'unknown', 'unknown']);
  assert.deepEqual([[2, 0], [3, 0], [3, 1], [4, 1], [6, 1], [0, 0]].map(([c, r]) => measure('a', c === 0 ? 'c' : 'b', c, r)), ['ready', 'ready', 'ready', 'ready', 'ready', 'ready']);
});
