import test from 'node:test';
import assert from 'node:assert/strict';
import {parseBlock, parsePictures, pictureInputs} from '../core/draw.js';
import {freshState} from '../core/state.js';

test('去掉 line parses and takes exactly those tags out of the role 外貌', () => {
  const spec = parseBlock('场景：indoors\n角色：小雪｜1girl, black dress\n去掉：小雪｜white shirt, pleated skirt\n服装：小雪｜black dress');
  assert.deepEqual(spec.drops, [{name: '小雪', tags: 'white shirt, pleated skirt'}]);
  const settings = freshState();
  settings.routes = [{name: '小雪', appearance: 'black hair, red eyes, white shirt, pleated skirt, glasses'}];
  const [tag] = parsePictures('<img>\n场景：indoors\n角色：小雪｜1girl, black dress\n去掉：小雪｜White Shirt, pleated skirt\n</img>');
  const out = pictureInputs(settings, tag, '');
  const prompt = out.characters[0].prompt;
  assert.ok(prompt.includes('black hair') && prompt.includes('glasses') && prompt.includes('black dress'), prompt);
  assert.ok(!/white shirt|pleated skirt/i.test(prompt), prompt);
});

test('without a 去掉 line the 外貌 is left as it is', () => {
  const settings = freshState();
  settings.routes = [{name: '小雪', appearance: 'black hair, white shirt'}];
  const [tag] = parsePictures('<img>\n场景：indoors\n角色：小雪｜1girl, smile\n</img>');
  assert.ok(pictureInputs(settings, tag, '').characters[0].prompt.includes('white shirt'));
});

const withRole = () => { const s = freshState(); s.routes = [{name: '小雪', appearance: 'black hair, red eyes', outfitFixed: 'black suit, white shirt'}]; return s; };
const promptOf = (block, options) => pictureInputs(withRole(), parsePictures(block)[0], '', options).characters[0].prompt;

test('固定着装 is worn only when nothing says what she has on now', () => {
  const plain = '<img>\n场景：indoors\n角色：小雪｜1girl, smile\n</img>';
  assert.ok(promptOf(plain).includes('black suit'));
  assert.ok(!promptOf(plain, {outfitNow: [{name: '小雪', outfit: 'pajamas'}]}).includes('black suit'));
  assert.ok(!promptOf(plain, {wardrobeTags: {小雪: 'red dress'}}).includes('black suit'));
  assert.ok(!promptOf('<img>\n场景：indoors\n角色：小雪｜1girl, towel\n服装：小雪｜towel\n</img>').includes('black suit'));
  assert.ok(promptOf(plain, {outfitNow: [{name: '别人', outfit: 'pajamas'}]}).includes('black suit'));
});

test('the planner is told not to repeat the registered looks, only when someone has one', async () => {
  const {planRequest} = await import('../core/draw.js');
  const text = s => JSON.stringify(planRequest(s, {message: {mes: 'x', name: 'a'}}));
  assert.ok(text(withRole()).includes('固定外貌：名单里每个人'));
  const none = freshState(); none.routes = [{name: '小雪'}];
  assert.ok(!text(none).includes('固定外貌：名单里每个人'));
});
