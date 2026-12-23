import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/core/cooldown.js';
import { INSTALL_MIN_CONTRAST, buffListArea } from '../src/core/install.js';
import { BUFF_TPL_THRESHOLD as TH, KINDS } from '../src/core/kinds.js';
import { bandMask, findStripsSmall, prepStrips, prepTemplate, toGray } from '../src/core/match.js';
import { addKindTarget, defaultStore, normalizeTarget } from '../src/core/targets.js';
import { HUNT_BARS, rgbaOf } from './fixtures/hunt-bar-live.js';
import { liveIcons } from './fixtures/buff-timers-live.js';
import { resize } from './sim.js';

const K = KINDS.install, [lo, hi] = K.timerBand;
test('설치기 (버프목록): 메뉴로 만들면 버프와 같은 감지, 저장했다 불러와도 유지, 기존 쿨타임 종류와 따로', () => {
  const store = defaultStore(), r = addKindTarget(store, 'install');
  assert.deepEqual([r.ok, r.target.kind, r.target.name, r.target.threshold], [true, 'install', '설치기 1', TH]);
  assert.deepEqual([K.register.steps, K.step === KINDS.buff.step, KINDS.cooldown.menuLabel], [['icon'], true, '설치기 쿨타임']);
  const t = normalizeTarget({ ...r.target, tpl: { url: 'data:x', w: 32, h: 32 }, area: buffListArea(1366, 796) });
  assert.deepEqual([t.kind, t.threshold, t.area], ['install', TH, { x: 478, y: 0, w: 888, h: 279 }]);
});

// 합성: 야누스 아이콘을 퀵슬롯 쿨타임처럼 0.4배로 어둡게 하고 가운데에 흰 숫자 덩어리를 얹은 그림으로 등록 → 실제 버프창 조각에 얹은 버프 아이콘을 찾는다
const icons = liveIcons(), byText = t => icons.find(i => i.text === t).px;
const scene = (o, px, x, y) => { const s = rgbaOf(o); for (let j = 0; j < 32; j++) s.set(px.subarray(j * 128, j * 128 + 128), ((y + j) * o.w + x) * 4); return s; };
function quickslot(gain) { const p = byText('1:19').map((v, i) => i % 4 === 3 ? 255 : v * gain); if (gain < 1) for (let y = 10; y < 22; y++) for (let x = 8; x < 24; x++) p.fill(255, (y * 32 + x) * 4, (y * 32 + x) * 4 + 3); return p; }
function template(px, w, h) { const k = K.tplVariants({})[0].px / 32, T = resize(toGray(px, w * h), w, h, k); return { k, tp: prepTemplate(T.g, T.w, T.h, bandMask(T.w, T.h, lo, hi)), sp: prepStrips(px, w, h) }; }
const find = (px, W, H, t) => { const s = resize(toGray(px, W * H), W, H, t.k); return findStripsSmall(px, W, H, s.g, s.w, s.h, t.k, t.tp, t.sp); };
for (const gain of [1, 0.6, 0.4]) test(`퀵슬롯 그림(밝기 ${gain}배)으로 버프목록의 아이콘을 찾고, 없으면 잡지 않는다`, () => {
  const t = template(quickslot(gain), 32, 32), miss = [];
  for (const o of [HUNT_BARS[0], HUNT_BARS[2], HUNT_BARS[4], HUNT_BARS[6]]) {
    assert.ok(find(rgbaOf(o), o.w, o.h, t).score < TH, `없음 ${o.t}`);
    for (const [text, x, y] of [['1:05', 103, 41], ['54', 136, 8], ['30', 171, 72], ['12', 70, 40]]) { const b = find(scene(o, byText(text), x, y), o.w, o.h, t); if (b.score < TH || b.x !== x || b.y !== y) miss.push([o.t, text, b.x, b.y, b.score]); }
  }
  assert.deepEqual(miss, []);
});

test('빈 칸처럼 무늬가 거의 없는 그림은 등록을 거절하고, 어두워도 무늬가 있으면 받는다', () => {
  const snap = px => ({ width: 32, height: 32, getContext: () => ({ getImageData: () => ({ data: px }) }) }), r = { icon: { x: 0, y: 0, w: 32, h: 32 } };
  assert.match(K.register.validate({}, r, snap(new Uint8ClampedArray(4096).fill(110))), /거의 안 보여요/);
  assert.equal(K.register.validate({}, r, snap(byText('1:19'))), null);
  assert.ok(INSTALL_MIN_CONTRAST > 0);
});
