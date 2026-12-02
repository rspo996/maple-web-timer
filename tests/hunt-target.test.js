import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBackup, validateBackup } from '../src/core/backup-core.js';
import { registerKind } from '../src/core/kinds.js';
import { addKindTarget, normalizeStore, normalizeTarget } from '../src/core/targets.js';
import '../src/core/hunt.js';

// 내장 아이콘이 있는 preset(sol)을 기본으로 쓰는 시험용 종류
registerKind('presetProbe', { label: '시험', menuLabel: '시험', defaultName: '시험', defaultPreset: 'sol', maxInstances: 1 });
// 내장 아이콘 세트(PRESETS)에 없는 이름을 defaultPreset으로 둔 종류: preset을 채우지 않아야 한다(등록 배너로 직접 등록)
registerKind('presetMissing', { label: '시험2', menuLabel: '시험2', defaultName: '시험2', defaultPreset: 'nope', maxInstances: 1 });
const emptyStore = () => ({ ver: 2, seq: 0, targets: [], group: { on: false, windowSec: 10 } });

test('addKindTarget: 종류의 defaultPreset(내장 아이콘이 있을 때만)을 채우고 개수 상한을 지킨다', () => {
  const s = emptyStore();
  assert.equal(addKindTarget(s, 'presetProbe').target.preset, 'sol');
  assert.equal(addKindTarget(s, 'presetProbe').ok, false);
  assert.equal(addKindTarget(s, 'presetMissing').target.preset, null);
});

test('normalizeTarget: 저장된 대상에 preset이 없으면 종류의 defaultPreset을 채운다(직접 등록한 아이콘은 그대로)', () => {
  assert.equal(normalizeTarget({ id: 'u3', kind: 'presetProbe', name: '시험', p: {} }).preset, 'sol');
  const r = normalizeTarget({ id: 'u4', kind: 'presetProbe', name: '시험', tpl: { url: 'data:x', w: 8, h: 8 }, p: {} });
  assert.deepEqual([r.preset, r.tpl.url], ['sol', 'data:x']);
});

test('재획: 이름 "재획", 1개까지', () => {
  const s = emptyStore(), r = addKindTarget(s, 'hunt');
  assert.deepEqual([r.ok, r.target.name, r.target.kind, r.target.p.leadSec], [true, '재획', 'hunt', 10]);
  assert.equal(addKindTarget(s, 'hunt').ok, false);
});

test('재획 대상이 저장소 불러오기·설정 백업 왕복을 지나도 그대로(미리 알림 초 포함)', () => {
  const s = emptyStore(), t = addKindTarget(s, 'hunt').target; t.p.leadSec = 30;
  const again = normalizeStore(JSON.parse(JSON.stringify(s))).targets[0];
  assert.deepEqual([again.kind, again.name, again.p.leadSec, again.enabled], ['hunt', '재획', 30, true]);
  const v = validateBackup(JSON.parse(JSON.stringify(buildBackup({ targets: s }, new Date(2026, 11, 2)))));
  const b = v.groups.targets.targets[0];
  assert.deepEqual([v.ok, b.kind, b.name, b.p.leadSec], [true, 'hunt', '재획', 30]);
});

test('재획: 내장 아이콘이 생겼으니 추가하자마자 preset "hunt"(등록 없이 자동 검색)', () => {
  const s = emptyStore();
  assert.equal(addKindTarget(s, 'hunt').target.preset, 'hunt');
});
