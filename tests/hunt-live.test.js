import test from 'node:test';
import assert from 'node:assert/strict';
import { ocrBuffMinutes, ocrBuffTimer } from '../src/core/detect-core.js';
import { HUNT_LIVE, rgbaOf } from './fixtures/hunt-live.js';
import { detect } from './sim.js';
import { toGray } from '../src/core/match.js';
import { PRESETS } from '../src/core/targets.js';
import { KINDS } from '../src/core/kinds.js';
import '../src/core/hunt.js';
import { HUNT_BARS, rgbaOf as barRgba } from './fixtures/hunt-bar-live.js';
import { JANUS_SHOTS, shotPx } from './fixtures/janus-shots.js';
import { BUFF_BAR, buffBarPx } from './fixtures/buff-bar-live.js';

// 2026-12-02 실제 화면 공유(메이플 창 1366×796, 재획비·경험치 쿠폰 ×3, 아이콘 32px)에서 자른 조각. r: 노란 숫자로 구한 끝 시각에서 계산한 남은 초.
// 게임은 노란 숫자를 "5"까지만 찍고 마지막 몇 초는 숫자 없이 둔다(r 4.5 아래는 숫자 없음). 남은 초를 올림해 찍으므로 읽은 값은 r보다 0~1초 크고,
// 끝 시각을 읽은 값의 가운데값으로 구해 ±0.6초쯤 어긋난다(Task 7). 그래서 읽은 값 - r은 -0.5~+1.5초면 맞게 읽은 것으로 본다(2초 넘게 어긋나면 오독)
const yellowOnes = HUNT_LIVE.filter(o => !o.gone && o.r >= 4.5 && o.r < 598);
const okRead = (v, r) => v - r >= -0.5 && v - r <= 1.5;

test('실제 화면 공유: 재획비·경쿠의 노란 숫자(10분 미만)를 맞게 읽고 틀린 값은 없다', () => {
  const bad = [], miss = [];
  for (const o of yellowOnes) { const r = ocrBuffTimer(rgbaOf(o), o.w, o.h); if (!r) miss.push([o.name, o.r]); else if (!okRead(r.value, o.r)) bad.push([o.name, o.r, r.text]); }
  assert.deepEqual(bad, []);
  assert.ok(miss.length <= 0.05 * yellowOnes.length, `못 읽음 ${miss.length}/${yellowOnes.length}: ${JSON.stringify(miss)}`);
});

test('실제 화면 공유: 10분 이상(작은 흰 숫자만 있는) 아이콘, 숫자가 지워진 마지막 몇 초, 사라진 뒤 자리는 노란 숫자로 읽지 않는다', () => {
  for (const o of HUNT_LIVE.filter(o => o.gone || o.r >= 602 || o.r < 4)) assert.equal(ocrBuffTimer(rgbaOf(o), o.w, o.h), null, `${o.name} r=${o.r}`);
});

const minuteOnes = HUNT_LIVE.filter(o => !o.gone && o.r >= 602 && o.r % 60 >= 1 && o.r % 60 <= 59);
// 작은 숫자는 노란 숫자처럼 올림한 남은 초로 분을 낸다(floor(ceil(r)/60), 노란 9:59가 나올 때까지 10): 모든 프레임에서 분이 바뀐 때가 r%60 = 59.1(재획비)·58.9(경쿠)로
// floor(r/60)보다 약 1초 늦었다(2026-12-02). r 오차(±0.6초) 안에서 화면에 보일 수 있는 분이면 맞게 읽은 것으로 본다(경쿠 r=1378.95에 "23")
const minuteOk = (v, r) => v === Math.floor(Math.ceil(r - 0.6) / 60) || v === Math.floor(Math.ceil(r + 0.6) / 60);

test('실제 화면 공유: 10분 이상 아이콘의 작은 흰 숫자를 남은 분으로 읽고 틀린 값은 없다', () => {
  const bad = [], miss = [];
  for (const o of minuteOnes) { const r = ocrBuffMinutes(rgbaOf(o), o.w, o.h), want = Math.floor(o.r / 60); if (!r) miss.push([o.name, want]); else if (!minuteOk(r.value, o.r)) bad.push([o.name, o.r, r.text]); }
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

// 내장 아이콘(PRESETS.hunt: 재획비·경쿠 ×3, 마스크 HUNT_TPL_SKIPS, 색 확인 HUNT_FILL)으로 버프창을 앱처럼 찾는다(sim.detect).
// 기준값은 2026-12-02 실제 화면 공유 2372프레임에서 가린 것 없이 재획이 있을 때 최저 0.898, 없을 때 최고 0.737의 가운데(tests/tools/hunt-frames.mjs score)
const HUNT_THRESHOLD = 0.81;   // KINDS.hunt.defaultThreshold와 같게
const huntBest = (px, W, H) => detect(toGray(px, W * H), W, H, PRESETS.hunt.icons, PRESETS.hunt.scales, null, { px }).best;

test('재획 기준값이 종류의 기본 기준값과 같다', () => assert.equal(KINDS.hunt.defaultThreshold, HUNT_THRESHOLD));

test('실제 화면 공유: 재획 아이콘이 있는 버프창에서는 기준값을 넘고, 없는 버프창에서는 못 넘는다', () => {
  for (const o of HUNT_BARS) { const b = huntBest(barRgba(o), o.w, o.h);
    if (o.has) assert.ok(b.score >= HUNT_THRESHOLD + 0.05, `있음 ${o.t}: ${b.score} ${b.ig.name}/${b.ig.vid}`);
    else assert.ok(b.score < HUNT_THRESHOLD - 0.1, `없음 ${o.t}: ${b.score} ${b.ig.name}/${b.ig.vid}`); }
});

test('다른 날 버프창(솔 야누스 스크린샷, 2026-11-15 화면 공유 버프창)에서 재획을 잡지 않는다', () => {
  for (const o of JANUS_SHOTS) assert.ok(huntBest(shotPx(o), o.w, o.h).score < HUNT_THRESHOLD - 0.1, `야누스 ${o.text}`);
  assert.ok(huntBest(buffBarPx(), BUFF_BAR.w, BUFF_BAR.h).score < HUNT_THRESHOLD - 0.1, '2026-11-15 버프창');
});
