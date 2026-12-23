import test from 'node:test';
import assert from 'node:assert/strict';
import { checkFavRect, favAreaFor, favStale, normalizeFav } from '../src/core/fav.js';
import { KINDS } from '../src/core/kinds.js';
import '../src/core/hunt.js'; import '../src/core/install.js'; import '../src/core/cooldown.js'; import '../src/core/idle.js';
import { defaultStore, normalizeStore } from '../src/core/targets.js';

const FAV = { area: { x: 1130, y: 860, w: 200, h: 110 }, frameW: 1920, frameH: 1080 };
test('버프 즐겨찾기 창: 저장했다 불러와도 유지, 잘못된 값은 버린다', () => {
  assert.deepEqual(normalizeStore({ ...defaultStore(), fav: FAV }).fav, FAV);
  assert.equal(normalizeStore(defaultStore()).fav, null);
  for (const bad of [{}, { area: { x: 0, y: 0, w: 10, h: 10 }, frameW: 100, frameH: 100 }, { ...FAV, frameW: 'x' }, { area: { ...FAV.area, x: 1800 }, frameW: 1920, frameH: 1080 }]) assert.equal(normalizeFav(bad), null);
});
test('버프 즐겨찾기 창: 화면 크기가 같을 때만 쓰고, 다르면 다시 지정 안내', () => {
  assert.deepEqual(favAreaFor(FAV, { w: 1920, h: 1080 }), FAV.area);
  assert.equal(favAreaFor(FAV, { w: 1366, h: 768 }), null); assert.equal(favAreaFor(null, { w: 1920, h: 1080 }), null);
  assert.deepEqual([favStale(FAV, { w: 1366, h: 768 }), favStale(FAV, { w: 1920, h: 1080 }), favStale(FAV, { w: 0, h: 0 }), favStale(null, { w: 1, h: 1 })], [true, false, false, false]);
});
test('버프 즐겨찾기 창: 너무 작거나 너무 넓은 드래그는 거절', () => {
  assert.equal(checkFavRect(FAV.area, 1920, 1080), null);
  assert.match(checkFavRect({ x: 0, y: 0, w: 30, h: 30 }, 1920, 1080), /너무 작아요/);
  assert.match(checkFavRect({ x: 0, y: 0, w: 1200, h: 800 }, 1920, 1080), /너무 넓어요/);
});
test('즐겨찾기 창을 쓰는 종류: 버프·설치기 (버프목록)·재획만', () => {
  assert.deepEqual(Object.keys(KINDS).filter(k => KINDS[k].usesFav).sort(), ['buff', 'hunt', 'install']);
});

test('룬: 미니맵 자리·쉬는 버프는 저장했다 불러와도 유지, 잘못된 값은 버리고, 없으면 칸을 두지 않는다', async () => {
  const { normalizeTarget } = await import('../src/core/targets.js');
  const map = { area: { x: 10, y: 60, w: 200, h: 120 }, frameW: 1920, frameH: 1080 }, rest = { url: 'data:x', w: 32, h: 32, frameW: 1920, frameH: 1080 };
  const base = { id: 'rune', kind: 'rune', name: '룬', preset: 'rune', threshold: 0.8 };
  assert.deepEqual(normalizeTarget({ ...base, p: { repeatSec: 30, map, rest } }).p, { repeatSec: 30, map, rest });
  assert.deepEqual(normalizeTarget({ ...base, p: { repeatSec: 30, map: { area: 1 }, rest: { url: 5 } } }).p, { repeatSec: 30 });
  assert.deepEqual(KINDS.rune.actions.map(a => [a.key, a.visible ? a.visible({ p: {} }) : true, a.visible ? a.visible({ p: { map, rest } }) : true]), [['map', true, true], ['mapClear', false, true], ['rest', true, true], ['restClear', false, true]]);
  assert.deepEqual(KINDS.rune.status({ ...base, p: { rest } }, { restOn: true }, 0, { src: {}, frame: { w: 1920, h: 1080 } }).text, '룬 쉬는 중');
  assert.match(KINDS.rune.status({ ...base, p: { map } }, {}, 0, { src: {}, frame: { w: 1366, h: 768 } }).sub, /미니맵 지정 때와 화면 크기가 달라요/);
});
