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
