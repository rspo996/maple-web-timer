// 룬 쉬는 버프(내장 그림): 실제 화면의 버프목록에서 회색 버프는 찾고, 같은 무늬의 파란 버프는 고르지 않는다
import test from 'node:test';
import assert from 'node:assert/strict';
import { bestStrip, prepStrips, stripScore } from '../src/core/match.js';
import { RUNE_REST_ICON, restIsGray } from '../src/core/rune-rest.js';
import { BUFFLIST_LIVE } from './fixtures/bufflist-live.js';
import { decodePng } from './png.js';

const L = decodePng(BUFFLIST_LIVE), I = decodePng(RUNE_REST_ICON.url), sp = prepStrips(I.px, I.W, I.H);
const all = []; for (let y = 0; y <= L.H - 30; y++) for (let x = 0; x <= L.W - 30; x++) all.push({ x, y });
test('실제 버프목록: 회색 룬 버프 자리에서 가장 높고, 파란 쌍둥이는 무늬 점수가 기준(0.70)을 넘지만 회색 확인에서 걸린다', () => {
  assert.equal([I.W, I.H, RUNE_REST_ICON.w, RUNE_REST_ICON.h].join(), '30,30,30,30');
  const twin = stripScore(L.px, L.W, sp, 94, 73);
  assert.ok(twin >= 0.7 && twin < 0.95, `파란 버프 ${twin}`);
  assert.deepEqual([restIsGray(L.px, L.W, 126, 73, 30, 30), restIsGray(L.px, L.W, 94, 73, 30, 30)], [true, false]);
  const b = bestStrip(L.px, L.W, L.H, sp, all, 0, restIsGray);
  assert.deepEqual([b.x, b.y, b.score > 0.99], [126, 73, true]);
});
test('실제 버프목록: 회색 버프를 지우면(파란 버프만 남음) 기준을 넘는 회색 자리가 없다', () => {
  const px = Uint8ClampedArray.from(L.px);
  for (let y = 70; y < 106; y++) for (let x = 124; x < 158; x++) { const i = (y * L.W + x) * 4; px[i] = 28; px[i + 1] = 24; px[i + 2] = 30; }
  const b = bestStrip(px, L.W, L.H, sp, all, 0, restIsGray);
  assert.ok(b.score < 0.7, JSON.stringify(b));
});
