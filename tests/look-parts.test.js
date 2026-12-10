import test from 'node:test';
import assert from 'node:assert/strict';
import {expandMacros, layered, partTags, cleanOutfitSets, cleanCharParts, macroRule, splitTags, joinTags} from '../core/look-parts.js';
import {parsePictures, pictureInputs, planRequest} from '../core/draw.js';
import {freshState} from '../core/state.js';
import {normalizeRoute} from '../core/routes.js';

const role = () => ({name: '林澄', aliases: ['小澄'], outfitFixed: 'black suit', appearanceParts: {
  hair: 'silver_hair, long_hair', face: 'purple_eyes', breasts: 'medium_breasts|[exposed]cleavage|[nude]nipples', genitals: '|[nude]pussy', feet: 'barefoot'},
  outfitSets: [{name: '常服', parts: {top: 'white_shirt|[disheveled]open_shirt', bottom: 'pleated_skirt|[disheveled]skirt_lift', shoes: 'loafers'}}]});
const settings = () => { const s = freshState(); s.routes = [role()]; return s; };
const first = (block, s = settings(), options) => pictureInputs(s, parsePictures(block)[0], '', options);

test('layers: common always, a state only when asked; weights keep their commas', () => {
  assert.equal(partTags('a, b|[nude]c', ''), 'a, b');
  assert.equal(partTags('a, b|[nude]c', 'nude'), 'a, b, c');
  assert.equal(partTags('a|[exposed]x|[nude]y', 'exposed'), 'a, x');
  assert.deepEqual(layered('a|[nude]1.2::b, c::').states, {nude: '1.2::b, c::'});
  assert.deepEqual(splitTags('1.2::a, b::, (c, d:1.1), e'), ['1.2::a, b::', '(c, d:1.1)', 'e']);
  assert.equal(joinTags('a, B', 'b, c'), 'a, B, c');
});

test('macros: parts in standard order, by composition and state', () => {
  const r = [role()];
  assert.equal(expandMacros('$林澄-closeup-covered$', r).text, 'silver_hair, long_hair, purple_eyes');
  assert.equal(expandMacros('$林澄-upper-exposed$', r).text, 'silver_hair, long_hair, purple_eyes, medium_breasts, cleavage');
  assert.equal(expandMacros('$林澄-full-nude$', r).text, 'silver_hair, long_hair, purple_eyes, medium_breasts, nipples, pussy, barefoot');
  assert.equal(expandMacros('$小澄-closeup$, smile', r).text, 'silver_hair, long_hair, purple_eyes, smile');
  assert.equal(expandMacros('$常服-full-disheveled$', r).text, 'white_shirt, open_shirt, pleated_skirt, skirt_lift, loafers');
  assert.equal(expandMacros('$常服-full-intact$', r).text, 'white_shirt, pleated_skirt, loafers');
});

test('a bad macro leaves nothing behind; a price is left alone', () => {
  const r = [role()];
  for (const t of ['$林澄-nope-nude$', '$林澄-full-wet$', '$谁-full-nude$', '$常服-full-nude$', '$林澄$']) assert.ok(!expandMacros(t + ', smile', r).text.includes('$'), t);
  assert.equal(expandMacros('$林澄-nope-nude$, smile', r).text, 'smile');
  assert.equal(expandMacros('it cost $5$ ok', r).text, 'it cost $5$ ok');
});

test('a block draws the macro, and not the whole 外貌 / 固定着装 besides', () => {
  const s = settings(); s.routes[0].appearance = 'whole look tag, brown_hair';
  const out = first('<img>\n场景：indoors\n角色：林澄｜1girl, $林澄-upper-exposed$, $常服-upper-disheveled$, smile\n</img>', s);
  const prompt = out.characters[0].prompt;
  assert.ok(prompt.includes('silver_hair') && prompt.includes('cleavage') && prompt.includes('open_shirt') && prompt.includes('smile'), prompt);
  assert.ok(!prompt.includes('whole look tag') && !prompt.includes('black suit') && !prompt.includes('$'), prompt);
});

test('without a macro, the whole 外貌 and 固定着装 work as before', () => {
  const s = settings(); s.routes[0].appearance = 'whole look tag';
  const prompt = first('<img>\n场景：indoors\n角色：林澄｜1girl, smile\n</img>', s).characters[0].prompt;
  assert.ok(prompt.includes('whole look tag') && prompt.includes('black suit'), prompt);
});

test('a role with parts only is still drawn (common tags) when no macro is used', () => {
  const prompt = first('<img>\n场景：indoors\n角色：林澄｜1girl, smile\n</img>').characters[0].prompt;
  assert.ok(prompt.includes('silver_hair') && prompt.includes('purple_eyes'), prompt);
});

test('scene-level macro in a one-person block', () => {
  const out = first('<img>\n场景：1girl, solo, $林澄-closeup-covered$, indoors\n角色：林澄｜smile\n</img>');
  assert.ok(out.prompt.includes('silver_hair'), out.prompt);
  assert.ok(!out.prompt.includes('$') && !out.characters[0].prompt.includes('$'));
});

test('the planner gets the macro rule only when a role has parts', () => {
  const text = s => JSON.stringify(planRequest(s, {message: {mes: 'x', name: 'a'}}));
  assert.ok(text(settings()).includes('角色宏'));
  const plain = freshState(); plain.routes = [{name: '小雪', appearance: 'black hair'}];
  assert.ok(!text(plain).includes('角色宏'));
  assert.equal(macroRule([{name: 'a', appearance: 'x'}]), '');
});

test('routes keep only known parts and clean outfit sets', () => {
  const route = normalizeRoute({name: 'a', engine: 'fish', appearanceParts: {hair: 'x', nonsense: 'y', face: '  '}, outfitSets: [{name: '常-服$', parts: {top: 't', bogus: 'z'}}, {name: '常_服', parts: {top: 'u'}}, {name: 'empty', parts: {}}]});
  assert.deepEqual(route.appearanceParts, {hair: 'x'});
  assert.equal(route.outfitSets.length, 1);
  assert.equal(route.outfitSets[0].name, '常_服');
  assert.deepEqual(route.outfitSets[0].parts, {top: 't'});
  assert.equal(normalizeRoute({name: 'b', engine: 'fish', appearanceParts: {}}).appearanceParts, undefined);
  assert.deepEqual(cleanCharParts({hair: 'a$b'}), {hair: 'ab'});
  assert.deepEqual(cleanOutfitSets([{name: 'x', parts: {top: 'q'}}])[0].parts, {top: 'q'});
});

test('角色 App editor: boxes write into the role, sets add and go, and the page lists them', async () => {
  const {partsDetails, setPart, addOutfitSet, removeOutfitSet} = await import('../ui/roles-parts.js');
  const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const deps = {esc, btn: (a, t, st, at = '') => `<button data-action="${a}" ${at}>${t}</button>`, icon: () => ''};
  const r = {name: '林澄'};
  assert.ok(setPart(r, 'a:hair', 'silver_hair'));
  addOutfitSet(r); addOutfitSet(r);
  assert.equal(r.outfitSets.length, 2);
  assert.ok(setPart(r, 'o:0:name', '常服') && setPart(r, 'o:0:top', 'white_shirt'));
  assert.ok(!setPart(r, 'o:9:top', 'x'));
  const html = partsDetails(r, deps);
  assert.ok(html.includes('data-part="a:hair"') && html.includes('silver_hair') && html.includes('data-part="o:0:top"') && html.includes('data-part="o:1:name"'));
  assert.ok(html.includes('$林澄-upper-exposed$') && html.includes('$常服-full-intact$'));
  assert.equal((html.match(/data-part="a:/g) || []).length, 16);
  assert.equal((html.match(/data-part="o:0:(?!name)/g) || []).length, 10);
  assert.ok(removeOutfitSet(r, 1) && !removeOutfitSet(r, 5) && r.outfitSets.length === 1);
  // what the page held goes through the real save path and the macro still works
  const saved = normalizeRoute({...r, engine: 'fish'});
  assert.deepEqual(saved.appearanceParts, {hair: 'silver_hair'});
  assert.equal(expandMacros('$常服-upper-intact$', [saved]).text, 'white_shirt');
});
