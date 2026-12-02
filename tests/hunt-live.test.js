import test from 'node:test';
import assert from 'node:assert/strict';
import { newState, ocrBuffMinutes, ocrBuffTimer } from '../src/core/detect-core.js';
import { setHooks } from '../src/core/hooks.js';
import { HUNT_LIVE, rgbaOf } from './fixtures/hunt-live.js';
import { detect } from './sim.js';
import { toGray } from '../src/core/match.js';
import { PRESETS } from '../src/core/targets.js';
import { KINDS } from '../src/core/kinds.js';
import '../src/core/hunt.js';
import { HUNT_BARS, rgbaOf as barRgba } from './fixtures/hunt-bar-live.js';
import { JANUS_SHOTS, shotPx } from './fixtures/janus-shots.js';
import { BUFF_BAR, buffBarPx } from './fixtures/buff-bar-live.js';
import { HUNT_TIMELINE } from './fixtures/hunt-timeline.js';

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

// 2026-11-11 스크린샷의 아이콘을 확대해 본 값(2026-12-02 검토): 왼쪽 아래 작은 흰 숫자는 (1115,5) "37"과 (1211,74) "13"뿐이다.
// (1147,37)의 "17"은 오른쪽 아래의 다른 표시(왼쪽에 E), (1147,106)·(1179,106)은 숫자 아래가 잘려 읽을 수 없다
test('2026-11-11 스크린샷: 작은 흰 숫자 "37"·"13"을 맞게 읽고, 다른 아이콘(노란 숫자·다른 표시·잘린 숫자)은 분으로 읽지 않는다', async () => {
  const { BUFF_TIMERS, rgbaOf: rgba32 } = await import('./fixtures/buff-timers.js');
  const want = { '1115,5': 37, '1211,74': 13 };
  for (const o of BUFF_TIMERS) { const r = ocrBuffMinutes(rgba32(o), 32, 32); assert.equal(r && r.value, want[`${o.x},${o.y}`] ?? null, `(${o.x},${o.y})`); }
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

// 2026-12-02 실제 재획 한 번(재획비·경쿠 ×3)의 프레임마다 내장 아이콘으로 찾은 일치도·아이콘 이름·읽은 숫자(tests/tools/hunt-frames.mjs timeline)를 0.5초 틱 순서로 넣는다.
// 프레임은 1초마다라 틱 두 번에 같은 프레임을 쓴다
test('실제 재획 한 번을 틱(0.5초) 순서로 넣으면: 세는 남은 시간이 실제와 맞고, 미리 알림 한 번(남은 9~11.5초), 끝 한 번(마지막 아이콘이 사라진 뒤 0~4초)', () => {
  const K = KINDS.hunt, t = { id: 'u1', kind: 'hunt', name: '재획', sayName: null, preset: 'hunt', enabled: true, threshold: HUNT_THRESHOLD, area: null, tpl: null, frameW: 0, frameH: 0, p: { leadSec: 10 } };
  const st = newState(), ends = HUNT_TIMELINE.ends; let cur = null, lastName = null, graceUntil = 0;
  setHooks({
    readBuffTimer: () => ({ rect: null, read: cur.y == null ? null : { value: cur.y, text: String(cur.y) } }),
    readBuffMinutes: () => ({ rect: null, read: cur.m == null ? null : { value: cur.m, text: String(cur.m) } }),
  });
  const evs = [], wrong = [];
  for (const f of HUNT_TIMELINE.frames) for (const dt of [0, 500]) {
    cur = f; const now = f.t + dt, hit = f.s >= HUNT_THRESHOLD;
    for (const e of K.step(t, st, { score: f.s, pos: { x: 0, y: 0, w: 32, h: 32 }, t: { name: f.n } }, null, now)) if (e === 'pre' || e === 'end') evs.push([e, now]);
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
