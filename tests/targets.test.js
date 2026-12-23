import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.js';

const L = await load(['util', 'detect-core', 'targets', 'kinds']);
const { migrateV1, normalizeTarget, normalizeStore, makeId, defaultStore, loadStore, saveStore, checkName, targetSnapshot, newState } = L;
const plain = L.plain;
const fakeStorage = (init = {}, opt = {}) => { const m = new Map(Object.entries(init)); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { if (opt.failSet) throw new Error('quota'); m.set(k, String(v)); }, m }; };
const FULL_V1 = {
  sol: { enabled: false, area: { x: 1, y: 2, w: 300, h: 80 }, tpl: { url: 'data:sol', w: 30, h: 30 }, frameW: 1920, frameH: 1080, threshold: 0.8, durationSec: 1800, leadSec: 15, repeatSec: 99, kind: 'x' },
  booster: { ver: 2, enabled: true, area: { x: 5, y: 5, w: 100, h: 30 }, tpl: { url: 'data:b', w: 60, h: 18 }, frameW: 1920, frameH: 1080, threshold: 0.66, leadSec: 20 },
  rune: { enabled: true, area: { x: 9, y: 9, w: 200, h: 200 }, tpl: { url: 'data:r', w: 12, h: 12 }, frameW: 1920, frameH: 1080, threshold: 0.85, repeatSec: 30, leadSec: 77 },
};

test('기본 저장소: sol, booster, rune 순서의 내장 3개, 묶기 꺼짐', () => {
  const s = plain(defaultStore());
  assert.deepEqual(s.targets.map(t => [t.id, t.kind, t.name, t.preset, t.threshold]),
    [['sol', 'buff', '솔 야누스', 'sol', 0.75], ['booster', 'countdown', '부스터', 'booster', 0.7], ['rune', 'rune', '룬', 'rune', 0.8]]);   // 룬도 내장 아이콘(미니맵 마름모, 2026-11-10)
  assert.deepEqual(s.group, { on: false, windowSec: 10 }); assert.equal(s.seq, 0); assert.equal(s.ver, 2);
});

test('migrateV1: 모든 필드를 스펙 4.2 표대로 옮긴다', () => {
  const s = plain(migrateV1(FULL_V1)), [sol, booster, rune] = s.targets;
  assert.deepEqual([sol.id, sol.enabled, sol.threshold, sol.area, sol.tpl, sol.frameW, sol.p], ['sol', false, 0.7, { x: 1, y: 2, w: 300, h: 80 }, { url: 'data:sol', w: 30, h: 30 }, 1920, { leadSec: 15 }]);   // v1 지속시간은 버린다(지속시간 칸을 없앰, 2026-11-11)
  assert.deepEqual([booster.threshold, booster.p, booster.tpl.url], [0.66, { leadSec: 20 }, 'data:b']);   // ver:2 이므로 재설정 없음
  assert.deepEqual([rune.p, rune.threshold], [{ repeatSec: 30 }, 0.85]);                                // 룬의 leadSec는 버림
  assert.equal('kind' in sol && sol.kind, 'buff');                                                      // v1에 저장된 kind(x)는 무시
});

test('migrateV1: 부스터 ver이 없거나 1이면 등록·기준값을 초기화(예전 부스터 재설정 이력)', () => {
  for (const ver of [undefined, 1]) {
    const v1 = { ...FULL_V1, booster: { ...FULL_V1.booster, ver } }, b = plain(migrateV1(v1)).targets[1];
    assert.deepEqual([b.tpl, b.area, b.frameW, b.frameH, b.threshold, b.p.leadSec], [null, null, 0, 0, 0.7, 20]);
  }
});

test('migrateV1: 비었거나 객체가 아니면 기본 목록, 값이 없으면 기본값, 두 번 돌려도 같다', () => {
  for (const bad of [null, [], 'x', 5, {}]) assert.deepEqual(plain(migrateV1(bad)).targets.map(t => t.id), ['sol', 'booster', 'rune']);
  const partial = plain(migrateV1({ sol: { tpl: { url: 'u', w: 5, h: 5 } } })).targets[0];
  assert.deepEqual([partial.enabled, partial.threshold, partial.p], [true, 0.7, { leadSec: 10 }]);   // 직접 등록한 버프의 기준값(BUFF_TPL_THRESHOLD, 2026-12-23)
  const once = plain(migrateV1(FULL_V1));
  assert.deepEqual(plain(migrateV1(FULL_V1)), once);
});

test('normalizeTarget: 범위 보정, 알 수 없는 필드 보존, 이름 보정', () => {
  const t = plain(normalizeTarget({ id: 'u3', kind: 'buff', name: '  유니온의 힘  ', threshold: 5, enabled: true, preset: 'nope', frameW: -4, area: { x: 0, y: 0, w: 0, h: 5 }, tpl: { url: 7 }, p: { leadSec: 500, durationSec: 5 }, extra: 'keep' }));   // 예전 지속시간은 버린다
  assert.deepEqual([t.name, t.threshold, t.preset, t.frameW, t.area, t.tpl, t.p, t.extra], ['유니온의 힘', 0.98, null, 0, null, null, { leadSec: 120 }, 'keep']);
  assert.equal(plain(normalizeTarget({ id: 'u3', kind: 'buff', name: '', threshold: 0.1, p: {} })).name, 'u3');
  assert.equal(plain(normalizeTarget({ id: 'u3', kind: 'buff', name: '가'.repeat(20), p: {} })).name.length, 12);
  assert.equal(plain(normalizeTarget({ id: 'u3', kind: 'buff', name: 'a', threshold: 0.1, p: {} })).threshold, 0.4);
  assert.equal(plain(normalizeTarget({ id: 'rune', kind: 'rune', name: '룬', threshold: 'abc', p: {} })).threshold, 0.8);
  // 솔 야누스는 기준값 고정: 저장된 값이 무엇이든 0.75(잠시 썼던 0.45 포함)
  for (const th of [0.45, 0.9, 'abc']) assert.equal(plain(normalizeTarget({ id: 'sol', kind: 'buff', name: '솔 야누스', threshold: th, p: {} })).threshold, 0.75);
});

test('normalizeTarget: 내장 룬 대상은 예전 저장값(preset 없음)이어도 내장 아이콘을 쓰고, 직접 등록한 아이콘은 그대로 둔다', () => {
  assert.equal(plain(normalizeTarget({ id: 'rune', kind: 'rune', name: '룬', preset: null, p: {} })).preset, 'rune');
  const reg = plain(normalizeTarget({ id: 'rune', kind: 'rune', name: '룬', preset: null, tpl: { url: 'data:r', w: 12, h: 12 }, area: { x: 0, y: 0, w: 99, h: 99 }, frameW: 1920, frameH: 1080, p: {} }));
  assert.deepEqual([reg.preset, reg.tpl.url, reg.frameW], ['rune', 'data:r', 1920]);       // 직접 등록이 우선(카드의 "기본 아이콘으로 되돌리기"로 바꿀 수 있음)
  assert.equal(plain(normalizeTarget({ id: 'u4', kind: 'rune', name: '룬 2', preset: null, p: {} })).preset, null);   // 추가한 룬 대상은 그대로
});

test('sayName: 내장 솔 야누스만 "야누스", 부스터·룬은 null, 정리 규칙', () => {
  const s = plain(defaultStore());
  assert.deepEqual(s.targets.map(t => t.sayName), ['야누스', null, null]);
  const n = o => plain(normalizeTarget({ id: 'u1', kind: 'buff', name: 'A', p: {}, ...o })).sayName;
  assert.equal(n({ sayName: '  하나 ' }), '하나'); assert.equal(n({ sayName: '가'.repeat(15) }), '가'.repeat(12));
  assert.equal(n({}), null); assert.equal(n({ sayName: '' }), null); assert.equal(n({ sayName: 5 }), null);
  const sol = o => plain(normalizeTarget({ id: 'sol', kind: 'buff', name: '솔 야누스', p: {}, ...o })).sayName;
  assert.equal(sol({}), '야누스'); assert.equal(sol({ sayName: '' }), '야누스'); assert.equal(sol({ sayName: 3 }), '야누스'); assert.equal(sol({ sayName: '솔' }), '솔');
});

test('sayName: 내장 이름일 때만 따라간다(이름을 바꾸면 새 이름으로 말한다)', () => {
  const s = defaultStore(), sol = s.targets[0], say = L.sayName, pre = () => L.KINDS.buff.events[0].msg(sol, {});
  assert.equal(pre(), '야누스 곧 꺼져요');
  assert.equal(renameTarget(s, 'sol', '유니온의 힘').ok, true); assert.equal(sol.sayName, null); assert.equal(say(sol), '유니온의 힘'); assert.equal(pre(), '유니온의 힘 곧 꺼져요');
  assert.equal(renameTarget(s, 'sol', '솔 야누스').ok, true); assert.equal(sol.sayName, '야누스'); assert.equal(pre(), '야누스 곧 꺼져요');
  const n = name => plain(normalizeTarget({ id: 'sol', kind: 'buff', name, p: {} })).sayName;
  assert.equal(n('솔 야누스'), '야누스'); assert.equal(n('보스 버프'), null);
  assert.equal(plain(normalizeTarget({ id: 'sol', kind: 'buff', name: '보스 버프', sayName: '보스', p: {} })).sayName, '보스');
});

test('normalizeTarget: 알 수 없는 kind는 지우지 않고 꺼 둔다', () => {
  const t = plain(normalizeTarget({ id: 'u9', kind: 'future', name: '미래', enabled: true, p: { z: 1 } }));
  assert.deepEqual([t.kind, t.enabled, t.p], ['future', false, { z: 1 }]);
});

test('normalizeStore: 중복 id·잘못된 id는 버리고, 12개 상한, seq는 가장 큰 u번호 이상', () => {
  const mk = id => ({ id, kind: 'buff', name: id, p: {} });
  const s = plain(normalizeStore({ ver: 2, seq: 2, targets: [mk('u5'), mk('u5'), mk('zzz'), mk('sol'), mk('u1')], group: { on: true, windowSec: 7 } }));
  assert.deepEqual(s.targets.map(t => t.id), ['u5', 'sol', 'u1']);
  assert.equal(s.seq, 5);
  assert.deepEqual(s.group, { on: true, windowSec: 10 });
  const many = plain(normalizeStore({ ver: 2, seq: 0, targets: Array.from({ length: 15 }, (_, i) => mk('u' + (i + 1))) }));
  assert.equal(many.targets.length, 12); assert.equal(many.seq, 15);
});

test('makeId: u + 증가 숫자, 삭제한 id를 다시 쓰지 않는다', () => {
  const store = plain(defaultStore());
  assert.equal(makeId(store), 'u1'); store.targets.push({ id: 'u1' }); assert.equal(makeId(store), 'u2');
  store.targets = store.targets.filter(t => t.id !== 'u2');                       // u2를 지움
  assert.equal(makeId(store), 'u3'); assert.equal(store.seq, 3);
  assert.match(makeId(store), /^u\d+$/);
});

test('loadStore: v2가 있으면 그대로(ok), 쓰지 않는다', () => {
  const st = fakeStorage({ 'maple-web-timer-v2': JSON.stringify({ ver: 2, seq: 3, targets: plain(defaultStore()).targets, group: { on: true, windowSec: 5 } }) });
  const r = plain(loadStore(st));
  assert.equal(r.status, 'ok'); assert.equal(r.saveFailed, false); assert.deepEqual(r.store.group, { on: true, windowSec: 5 }); assert.equal(r.store.seq, 3);
});

test('loadStore: v2가 없고 v1이 있으면 이전(migrated)하고 v2를 쓰되 v1은 지우지 않는다. 두 번째 로드는 ok', () => {
  const st = fakeStorage({ 'maple-web-timer-v1': JSON.stringify(FULL_V1) });
  const r = plain(loadStore(st));
  assert.equal(r.status, 'migrated'); assert.equal(r.store.targets[0].p.leadSec, 15);
  assert.ok(st.m.has('maple-web-timer-v2')); assert.ok(st.m.has('maple-web-timer-v1'));
  const r2 = plain(loadStore(st)); assert.equal(r2.status, 'ok'); assert.deepEqual(r2.store, r.store);
});

test('loadStore: 아무것도 없으면 fresh(기본 목록, 아무것도 쓰지 않음), v1이 깨졌거나 객체가 아니어도 fresh', () => {
  const empty = fakeStorage(); const r = plain(loadStore(empty));
  assert.equal(r.status, 'fresh'); assert.equal(r.store.targets.length, 3); assert.equal(empty.m.size, 0);
  for (const bad of ['{oops', '[]', 'null']) { const s = fakeStorage({ 'maple-web-timer-v1': bad }); assert.equal(plain(loadStore(s)).status, 'fresh'); assert.equal(s.m.has('maple-web-timer-v2'), false); }
});

test('loadStore: v2가 깨졌거나 ver>2 이거나 targets가 배열이 아니면 broken, 원문을 -broken에 보관하고 v1 이전은 하지 않는다', () => {
  for (const raw of ['{oops', JSON.stringify({ ver: 3, targets: [] }), JSON.stringify({ ver: 2, targets: {} })]) {
    const st = fakeStorage({ 'maple-web-timer-v2': raw, 'maple-web-timer-v1': JSON.stringify(FULL_V1) });
    const r = plain(loadStore(st));
    assert.equal(r.status, 'broken'); assert.equal(st.m.get('maple-web-timer-v2-broken'), raw);
    assert.equal(r.store.targets[0].p.leadSec, 10);                 // v1(15)을 쓰지 않았다
  }
});

test('loadStore: 저장 실패는 saveFailed로 알리고 메모리 목록으로 계속, 저장소 접근이 막혀도 동작', () => {
  const st = fakeStorage({ 'maple-web-timer-v1': JSON.stringify(FULL_V1) }, { failSet: true });
  const r = plain(loadStore(st)); assert.equal(r.status, 'migrated'); assert.equal(r.saveFailed, true);
  const none = plain(loadStore(null)); assert.equal(none.status, 'fresh');
  const throwing = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  assert.equal(plain(loadStore(throwing)).status, 'fresh');
  assert.equal(saveStore(defaultStore(), throwing), false);
});

test('checkName: 앞뒤 공백 제거, 1~12자, 다른 대상과 같은 이름 금지(자기 자신은 허용)', () => {
  const ts = [{ id: 'sol', name: '솔 야누스' }, { id: 'u1', name: '유니온의 힘' }];
  assert.deepEqual(plain(checkName('  새 버프 ', ts, null)), { ok: true, name: '새 버프', msg: '' });
  assert.equal(checkName('   ', ts, null).ok, false);
  assert.equal(checkName('가'.repeat(13), ts, null).ok, false);
  assert.equal(checkName('가'.repeat(12), ts, null).ok, true);
  assert.equal(checkName('유니온의 힘', ts, null).ok, false);
  assert.equal(checkName('유니온의 힘', ts, 'u1').ok, true);
  assert.equal(checkName('', ts, null).msg, '이름을 1~12자로, 다른 대상과 다르게 입력해 주세요');
});

test('targetSnapshot: 상태줄·PIP가 같이 쓰는 행', () => {
  const targets = plain(defaultStore()).targets.concat([{ id: 'u9', kind: 'future', name: '미래', enabled: false, p: {} }]);
  const st = newState(); st.present = true; st.seen = true; st.remain = 100; st.remainAt = 1000; st.lastText = '1:40';   // 아이콘 숫자로 읽은 남은 시간
  const rows = plain(targetSnapshot(targets, { sol: st }, { src: true, frame: { w: 1280, h: 720 } }, 31_000));
  assert.deepEqual(rows[0], { id: 'sol', name: '솔 야누스', kind: 'buff', enabled: true, stripState: 'ok', stripText: null, statusText: '남은 시간 01:10', statusCls: 'on', remainSec: 70 });
  assert.equal(rows[1].stripState, 'unseen'); assert.equal(rows[2].stripState, 'ok');   // 룬은 내장 아이콘이 생겨 등록 없이 정상(2026-11-10)
  assert.deepEqual([rows[3].stripState, rows[3].statusText], ['off', '이 버전에서 지원하지 않는 종류예요']);
});

// ---- 내 소리 슬롯 (묶음 1 스펙 4.4·4.5) ----
const { slotsOf, orphanSlots } = L;
const keysOf = r => plain(r).map(s => s.key);

test('slotsOf: 대상 순서·이름을 따르고, 묶음·수동 타이머 슬롯이 뒤에 붙는다(꺼짐·연결 문제 알림은 없음, 2026-11-10)', () => {
  const targets = plain(defaultStore()).targets;
  targets.push({ id: 'u1', kind: 'buff', name: '유니온의 힘', p: {} });
  const r = plain(slotsOf(targets));
  assert.deepEqual(r.map(s => s.key), ['sol.pre', 'booster.pre', 'rune.appear', 'rune.remind', 'u1.pre',
    'grp.pre', 'manual.pre', 'manual.end', 'manual.next1', 'manual.next2']);
  assert.deepEqual([r[4].group, r[4].label, r[5].group, r[5].label], ['유니온의 힘', '미리 알림', '묶음 알림', '미리 알림']);
  targets[3].name = '새 이름';
  assert.equal(plain(slotsOf(targets))[4].group, '새 이름');
});

test('slotsOf: 수동 타이머 파일이 없는 동안에는 manual 슬롯을 숨길 수 있다, 모르는 kind는 건너뛴다', () => {
  const ks = keysOf(slotsOf([{ id: 'u1', kind: 'future', name: 'x', p: {} }], { manual: false }));
  assert.deepEqual(ks, ['grp.pre']);
});

test('orphanSlots: 예약 접두어와 현재 대상은 보존, 대상 없는 id는 삭제', () => {
  const targets = [{ id: 'sol' }, { id: 'u2' }];
  const keys = ['sol.pre', 'u2.gone', 'u9.pre', 'u10.appear', 'sys.lost', 'grp.pre', 'manual.end', 'm3.pre', 'booster.gone', 'zzz.pre'];
  assert.deepEqual(plain(orphanSlots(keys, targets, 'ok')), ['u9.pre', 'u10.appear', 'booster.gone', 'zzz.pre']);
  assert.deepEqual(plain(orphanSlots(keys, targets, 'migrated')), ['u9.pre', 'u10.appear', 'booster.gone', 'zzz.pre']);
});

test('orphanSlots: 저장소가 비었거나 깨져서 기본 목록으로 시작한 경우(fresh·broken)에는 아무것도 지우지 않는다', () => {
  for (const status of ['fresh', 'broken']) assert.deepEqual(plain(orphanSlots(['u9.pre'], [{ id: 'sol' }], status)), []);
});

// ---- 대상 추가 (묶음 1 스펙 3.3·5.1) ----
const { missingBuiltins, addBuiltin, addBuff } = L;
const storeWith = ids => { const s = plain(defaultStore()); s.targets = s.targets.filter(t => ids.includes(t.id)); return s; };

test('missingBuiltins: 목록에 없는 내장 대상만, sol·booster·rune 순서', () => {
  assert.deepEqual(plain(missingBuiltins(storeWith(['sol', 'booster', 'rune']).targets)), []);
  assert.deepEqual(plain(missingBuiltins(storeWith(['booster']).targets)), ['sol', 'rune']);
});

test('addBuiltin: 원래 id·기본값으로 복원, 이미 있으면 거절, 이름이 겹치면 (기본)을 붙인다', () => {
  const s = storeWith(['booster', 'rune']);
  const r = addBuiltin(s, 'sol');
  assert.equal(r.ok, true); assert.deepEqual(plain([r.target.id, r.target.name, r.target.preset, r.target.p]), ['sol', '솔 야누스', 'sol', { leadSec: 10 }]);
  assert.equal(s.targets.length, 3); assert.equal(addBuiltin(s, 'sol').ok, false);
  const s2 = storeWith(['booster']); s2.targets.push({ id: 'u1', kind: 'buff', name: '솔 야누스', p: {} });
  assert.equal(addBuiltin(s2, 'sol').target.name, '솔 야누스 (기본)');
  assert.equal(addBuiltin(storeWith([]), 'nope').ok, false);
});

test('addBuff: 이름 검사를 거쳐 u번호 id로 추가, 12개 상한, seq는 계속 증가', () => {
  const s = plain(defaultStore());
  const a = addBuff(s, ' 유니온의 힘 ');
  assert.deepEqual(plain([a.ok, a.target.id, a.target.name, a.target.kind, a.target.preset, a.target.threshold, a.target.enabled, a.target.p]),
    [true, 'u1', '유니온의 힘', 'buff', null, 0.75, true, { leadSec: 10 }]);
  assert.equal(addBuff(s, '유니온의 힘').ok, false);                  // 같은 이름
  assert.equal(addBuff(s, '').msg, '이름을 1~12자로, 다른 대상과 다르게 입력해 주세요');
  s.targets = s.targets.filter(t => t.id !== 'u1');
  assert.equal(addBuff(s, '유니온의 부').target.id, 'u2');
  while (s.targets.length < 12) addBuff(s, '버프' + s.seq);
  const full = addBuff(s, '하나 더'); assert.deepEqual(plain([full.ok, full.msg]), [false, '대상은 12개까지 둘 수 있어요']);
});

// ---- 이름 바꾸기·순서·삭제 (묶음 1 스펙 3.3·4.5) ----
const { renameTarget, moveTarget, insertTargetAt, deleteConfirmText, ownedSlotKeys } = L;

test('renameTarget: id·슬롯은 그대로, 이름만 바뀐다. 중복·빈 이름·13자는 거절하고 이름을 바꾸지 않는다', () => {
  const s = plain(defaultStore());
  assert.deepEqual(plain(renameTarget(s, 'sol', '  솔  ')), { ok: true, msg: '' });
  assert.deepEqual([s.targets[0].id, s.targets[0].name], ['sol', '솔']);
  assert.equal(renameTarget(s, 'sol', '룬').ok, false);
  assert.equal(renameTarget(s, 'sol', '룬').msg, '이름을 1~12자로, 다른 대상과 다르게 입력해 주세요');
  assert.equal(renameTarget(s, 'sol', '').ok, false); assert.equal(renameTarget(s, 'sol', '가'.repeat(13)).ok, false);
  assert.equal(s.targets[0].name, '솔');
  assert.equal(renameTarget(s, 'sol', '솔').ok, true);                    // 자기 자신과 같은 이름은 허용
  assert.equal(renameTarget(s, 'nope', 'x').ok, false);
});

test('moveTarget: 위(-1)·아래(+1)로 한 칸, 끝에서는 아무 일도 없다', () => {
  const s = plain(defaultStore()), order = () => s.targets.map(t => t.id).join();
  assert.equal(moveTarget(s, 'rune', -1), 1); assert.equal(order(), 'sol,rune,booster');
  assert.equal(moveTarget(s, 'sol', -1), -1); assert.equal(order(), 'sol,rune,booster');
  assert.equal(moveTarget(s, 'booster', 1), -1);
  assert.equal(moveTarget(s, 'sol', 1), 1); assert.equal(order(), 'rune,sol,booster');
  assert.equal(moveTarget(s, 'zzz', 1), -1);
});

test('insertTargetAt: 되돌리기 위치(범위를 넘으면 끝), 이름이 겹치면 (복원)', () => {
  const s = plain(defaultStore()), t = { id: 'u1', name: '유니온의 힘' };
  insertTargetAt(s, t, 1); assert.deepEqual(s.targets.map(x => x.id), ['sol', 'u1', 'booster', 'rune']);
  const s2 = plain(defaultStore()); insertTargetAt(s2, { id: 'u2', name: '룬' }, 99);
  assert.deepEqual(s2.targets.map(x => [x.id, x.name]).slice(2), [['rune', '룬'], ['u2', '룬 (복원)']]);
});

test('삭제 확인 문구와 대상이 가진 내 소리 키', () => {
  assert.equal(deleteConfirmText('유니온의 힘', 0), '"유니온의 힘" 대상을 지울까요?');
  assert.equal(deleteConfirmText('유니온의 힘', 2), '"유니온의 힘" 대상을 지울까요? 내 소리 2개도 함께 지워져요.');
  assert.deepEqual(plain(ownedSlotKeys(['u3.pre', 'u3.gone', 'u30.pre', 'sol.pre', 'sys.lost'], 'u3')), ['u3.pre', 'u3.gone']);
});

// ---- 상태줄 요약 (묶음 1 스펙 5.6) ----
const { summarizeStrip } = L;
const row = (id, s, o = {}) => ({ id, name: o.name || id, enabled: s !== 'off', stripState: s, ...o });
const labels = items => plain(items).map(i => (i.type === 'text' ? i.text : i.label));

test('summarizeStrip: 켜진 대상 5개 이하는 지금처럼 모두 나열(꺼둠·못 찾음 문구 포함)', () => {
  const rows = [row('a', 'ok'), row('b', 'unseen'), row('c', 'off'), row('d', 'reg'), row('e', 'ok')];
  assert.deepEqual(labels(summarizeStrip(rows, false)), ['a', 'b 아직 못 찾음', 'c 꺼둠', 'd 등록하기', 'e']);
});

test('summarizeStrip: 6개 이상이면 정상은 "정상 N개"로 묶고 문제 있는 것만 개별로', () => {
  const rows = ['a', 'b', 'c', 'd', 'e'].map(id => row(id, 'ok')).concat([row('f', 'unseen'), row('g', 'reg'), row('h', 'off')]);   // 켜진 대상 7개
  const items = plain(summarizeStrip(rows, false));
  assert.deepEqual(labels(items), ['f 아직 못 찾음', 'g 등록하기', 'h 꺼둠', '정상 5개']);
  assert.deepEqual(items[3], { type: 'okGroup', n: 5, open: false, label: '정상 5개' });
});

test('summarizeStrip: 정상 묶음을 펼치면 이름이 이어진다', () => {
  const rows = ['a', 'b', 'c', 'd', 'e', 'f'].map(id => row(id, 'ok'));
  assert.deepEqual(labels(summarizeStrip(rows, true)), ['정상 6개', 'a', 'b', 'c', 'd', 'e', 'f']);
});

test('summarizeStrip: 다시 등록이 3개 이상이면 개별 버튼 대신 "차례로 등록" 하나(5개 이하여도)', () => {
  const rows = [row('a', 'rereg'), row('b', 'ok'), row('c', 'rereg'), row('d', 'rereg')];
  const items = plain(summarizeStrip(rows, false));
  assert.deepEqual(labels(items), ['다시 등록 3개 · 차례로 등록', 'b']);
  assert.deepEqual(items[0].ids, ['a', 'c', 'd']);
  assert.deepEqual(labels(summarizeStrip([row('a', 'rereg'), row('c', 'rereg')], false)), ['a 다시 등록', 'c 다시 등록']);   // 2개는 개별
});

test('summarizeStrip: 꺼둔 대상은 켜진 대상 수에 세지 않는다', () => {
  const rows = ['a', 'b', 'c', 'd', 'e'].map(id => row(id, 'ok')).concat([row('f', 'off'), row('g', 'off')]);
  assert.equal(labels(summarizeStrip(rows, false)).length, 7);                      // 켜진 것 5개 → 나열
});

// ---- 묶음 3: 종류별 대상 추가·슬롯 없는 이벤트·상태줄 글자 ----
test('addKindTarget: 종류 기본 이름, u 번호, 종류별 인스턴스 상한', async () => {
  const LI = await load(['util', 'detect-core', 'targets', 'kinds', 'idle']);
  const s = LI.defaultStore(), r = LI.addKindTarget(s, 'idle');
  assert.deepEqual([r.ok, r.target.id, r.target.kind, r.target.name, r.target.area], [true, 'u1', 'idle', '사냥 멈춤', null]);
  assert.deepEqual(LI.plain(LI.addKindTarget(s, 'idle')), { ok: false, msg: '사냥 멈춤은 1개까지 둘 수 있어요' });
  const keys = LI.plain(LI.slotsOf(s.targets, { manual: false })).map(x => x.key);
  assert.ok(keys.includes('u1.alarm') && !keys.includes('u1.busy'), keys);
});

test('summarizeStrip: 종류가 준 상태줄 글자를 쓴다', () => {
  const rows = [{ id: 'u1', name: '사냥 멈춤', enabled: true, stripState: 'snooze', stripText: '사냥 멈춤 쉬는 중' }, { id: 'sol', name: '솔 야누스', enabled: true, stripState: 'ok', stripText: null }];
  assert.deepEqual(plain(summarizeStrip(rows, false)).map(i => [i.cls, i.text]), [['snooze', '사냥 멈춤 쉬는 중'], ['', '솔 야누스']]);
});

// ---- 내장 룬: 찾은 자리의 안쪽 색 확인 (2026-11-10 실제 미니맵에서 잰 색) ----
import { PRESETS } from '../src/core/targets.js';
test('PRESETS.rune.fill: 룬 안쪽(분홍빛 보라)만 통과, 미니맵의 다른 표시·배경은 막는다', () => {
  const f = PRESETS.rune.fill;
  assert.equal(f(221, 103, 255), true);                              // 룬
  for (const [r, g, b, what] of [[238, 224, 2, '내 위치(노랑)'], [231, 44, 110, '다른 사람(분홍)'], [109, 222, 9, '포털(초록)'], [34, 51, 170, '맵 배경(파랑)'], [68, 67, 187, '맵 배경(남색)'], [205, 205, 205, '흰 테두리']])
    assert.equal(f(r, g, b), false, what);
});
