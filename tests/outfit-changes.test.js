import test from 'node:test';
import assert from 'node:assert/strict';
import {changeLines, applyOutfitOps, withChanges, recordOutfits, outfitsBefore, OUTFIT_RULE} from '../core/outfits.js';
import {parsePictures, readOutfitChanges} from '../core/draw.js';

test('换装 line parses 脱/穿/改', () => {
  const r = changeLines('<img>\n场景：x\n换装：小雪｜脱:white_shirt；穿:cardigan；改:pantyhose>torn_pantyhose\n</img>');
  assert.deepEqual(r, [{name: '小雪', ops: [{op: '脱', a: 'white_shirt', b: ''}, {op: '穿', a: 'cardigan', b: ''}, {op: '改', a: 'pantyhose', b: 'torn_pantyhose'}]}]);
  assert.deepEqual(changeLines('换装：小雪｜改:shirt'), []);
});
test('ops apply by garment; underscores and spaces are the same; a miss is rejected', () => {
  const r = applyOutfitOps('white shirt, pleated_skirt, pantyhose', [{op: '脱', a: 'white_shirt'}, {op: '改', a: 'pleated skirt', b: 'skirt_lift'}, {op: '脱', a: 'bra'}, {op: '穿', a: 'cardigan'}]);
  assert.equal(r.outfit, 'skirt_lift, pantyhose, cardigan');
  assert.equal(r.rejected.length, 1);
});
test('withChanges: from the kept clothes, a redo does not apply twice, no record means rejected', () => {
  let book = recordOutfits({}, 1, [{name: '小雪', outfit: 'white_shirt, skirt'}], 'ai');
  const ch = [{name: '小雪', ops: [{op: '脱', a: 'skirt', b: ''}]}, {name: '路人', ops: [{op: '脱', a: 'hat', b: ''}]}];
  const a = withChanges(book, 3, [], ch);
  assert.equal(a.list.find(o => o.name === '小雪').outfit, 'white_shirt');
  assert.equal(a.rejected.length, 1);
  book = recordOutfits(book, 3, a.list, 'ai');
  const again = withChanges(book, 3, [], ch);
  assert.equal(again.list.find(o => o.name === '小雪').outfit, 'white_shirt');
  const full = withChanges(book, 3, [{name: '小雪', outfit: 'dress'}], ch);
  assert.equal(full.list.find(o => o.name === '小雪').outfit, 'dress');
  assert.equal(withChanges(book, 3, [], ch, true).list.length, 0);
});
test('a block with a 换装 line still parses and counts as reporting clothes', () => {
  const t = parsePictures('<img>\n画幅：竖\n场景：1girl, solo\n角色：小雪｜white_shirt\n换装：小雪｜脱:skirt\n</img>')[0];
  assert.ok(t.spec.outfitNames.includes('小雪'));
  assert.equal(readOutfitChanges('换装：小雪｜脱:skirt')[0].name, '小雪');
  assert.ok(OUTFIT_RULE.includes('换装：'));
});
