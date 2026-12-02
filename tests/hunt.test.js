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

// 검토 2026-12-02: 미리 알림 뒤 감지가 다른 아이콘으로 잠깐 옮겨 그 숫자(lead+5 초과)로 alertedPre가 풀리면, 돌아왔을 때 같은 버프에 또 울렸다
test('미리 알림 뒤 1초 동안 다른 아이콘을 보고 돌아와도 같은 아이콘에 다시 울리지 않는다(경쿠 10분·1분 늦게)', () => {
  for (const late of [600, 60]) {
    const h = hunt([{ name: '재획비', end: 1800 }, { name: '경쿠', end: 1800 + late }]);
    const evs = h.run(1810 + late, e => e >= 1793 && e < 1794 ? face(1800 + late - e, '경쿠') : null);
    assert.deepEqual(evs.map(e => e[0]), ['pre', 'pre', 'end'], `경쿠 ${late}초 늦게: ${JSON.stringify(evs)}`);
    assert.ok(evs[1][1] >= 1789 + late && evs[1][1] <= 1791 + late, `두 번째 미리 알림은 경쿠 끝 10초 전: ${evs[1][1]}`);
  }
});

test('미리 알림 뒤 같은 아이콘을 새로 쓰면(새 재획비) 새 끝 10초 전에 다시 미리 알림', () => {
  const h = hunt([{ name: '재획비', end: 1800 }]);
  const evs = h.run(3610, e => e >= 1795 ? face(3595 - e, '재획비') : null);
  assert.deepEqual(evs.map(e => e[0]), ['pre', 'pre', 'end'], JSON.stringify(evs));
  assert.ok(evs[1][1] >= 3584 && evs[1][1] <= 3586, `새 재획비 미리 알림 ${evs[1][1]}`);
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

test('stepMinutes: 같은 분을 두 번 읽어야 받아들이고, 남은 시간을 그 분의 범위(60m-1, 60m+59] 안으로 맞춘다', () => {
  const st = newState(); st.present = true; st.alertedPre = true;
  stepMinutes(st, 29, 0);
  assert.equal(st.remain, null);                                            // 한 번만 읽음
  stepMinutes(st, 29, 500);
  assert.deepEqual([st.remain, st.remainAt, st.assumed, st.alertedPre], [29 * 60 + 59, 500, true, false]);
  stepMinutes(st, 28, 60_000); assert.equal(st.remainAt, 500);              // 바뀐 값은 다시 후보
  stepMinutes(st, 28, 60_500); assert.deepEqual([st.remain, st.remainAt], [28 * 60 + 59, 60_500]);   // 1799-60=1739 → [1680, 1739] 안
  stepMinutes(st, null, 61_000); assert.equal(st.remainAt, 60_500);         // 못 읽으면 그대로
  stepMinutes(st, 29, 70_000); stepMinutes(st, 29, 70_500);
  assert.equal(st.remain, 29 * 60 - 1);                                     // 1739-10=1729 < 1739 → 늘어남(새 비약). 분 m은 남은 초 (60m-1, 60m+59]
});

// 2026-12-02 실제 화면 공유에서 마스크 하나(위 띠 + 오른쪽 아래)로 10분 이상·미만을 모두 찾았다(targets.js HUNT_TPL_SKIPS)
test('직접 등록한 아이콘은 내장 아이콘과 같은 마스크 하나(b)로 찾는다', () => {
  const v = K.tplVariants({ url: 'u', w: 40, h: 40 });
  assert.deepEqual(v.map(x => [x.vid, x.url, x.skip]), [['b', 'u', HUNT_TPL_SKIPS.b]]);
});
