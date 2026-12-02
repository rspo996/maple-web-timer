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
