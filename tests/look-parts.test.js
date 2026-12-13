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
  const deps = {toggle: (k, l, v) => `<input data-field="${k}" ${v ? 'checked' : ''}>`, esc, btn: (a, t, st, at = '') => `<button data-action="${a}" ${at}>${t}</button>`, icon: () => ''};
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

test('从世界书/正文读取: the 世界书 reaches the model beside the card and the chat', async () => {
  globalThis.document = {querySelector: () => null, querySelectorAll: () => [], createElement: () => ({}), body: {}};
  globalThis.window ??= globalThis;
  const {createPictureHost} = await import('../host-pictures.js');
  const chat = [{name: '小雪', mes: '<game>她笑了。</game>', is_user: false}];
  const ctx = {chat, characterId: 0, characters: [{description: '银发少女'}], substituteParams: t => t,
    getWorldInfoPrompt: async () => ({worldInfoBefore: '小雪：银发紫瞳的少女。', worldInfoAfter: '', anBefore: [], anAfter: [], worldInfoDepth: [], worldInfoExamples: []})};
  const s = freshState();
  let seen = '';
  const backend = {generateText: async (c, o) => { seen = o.prompt; return '外貌：1girl, silver_hair\n自然语言：银发少女\n服装：\n固定着装：bunny_hair_ornament, red_bowtie, white_knee_socks'; }, subscribe: () => () => {}};
  const host = createPictureHost({context: () => ctx, settings: () => s, backend, marker: {}, scheduleRender: () => {}, openDraw: () => {}, notice: () => {}});
  const got = await host.readLook('小雪');
  assert.equal(got.appearance, '1girl, silver_hair');
  assert.equal(got.outfitFixed, 'bunny_hair_ornament, red_bowtie, white_knee_socks');
  assert.ok(seen.includes('固定着装：') && seen.includes('【世界书】') && seen.includes('银发紫瞳') && seen.includes('【角色卡】') && seen.includes('【聊天'));
});

test('拆成部位: the answer parses to parts and sets, and goes into the role', async () => {
  const {parsePartsAnswer, partsPrompt} = await import('../core/look-parts.js');
  const {applyParts, partsPreview} = await import('../ui/roles-parts.js');
  const answer = '好的\nA.hair：silver_hair, long_hair\nA.breasts：medium_breasts|[nude]nipples\nA.bogus：x\nA.face：（无）\nO.常服.top：white_shirt|[disheveled]open_shirt\nO.常服.bottom：pleated_skirt\nO.常服.nope：z\n乱写一行';
  const got = parsePartsAnswer(answer);
  assert.deepEqual(got.appearanceParts, {hair: 'silver_hair, long_hair', breasts: 'medium_breasts|[nude]nipples'});
  assert.equal(got.outfitSets.length, 1);
  assert.deepEqual(got.outfitSets[0].parts, {top: 'white_shirt|[disheveled]open_shirt', bottom: 'pleated_skirt'});
  assert.ok(partsPrompt('林澄').includes('A.hair') && partsPrompt('林澄').includes('林澄'));
  const role = {name: '林澄', appearanceParts: {hair: 'old', face: 'purple_eyes'}, outfitSets: [{id: 'x', name: '常服', parts: {shoes: 'loafers', top: 'old'}}]};
  applyParts(role, got);
  assert.deepEqual(role.appearanceParts, {hair: 'silver_hair, long_hair', face: 'purple_eyes', breasts: 'medium_breasts|[nude]nipples'});
  assert.deepEqual(role.outfitSets[0].parts, {shoes: 'loafers', top: 'white_shirt|[disheveled]open_shirt', bottom: 'pleated_skirt'});
  assert.ok(partsPreview(got, t => t).includes('silver_hair'));
  assert.equal(parsePartsAnswer('什么都没有').outfitSets.length, 0);
});

test('拆成部位: an empty 外貌 tag is read first, then sorted with the card, 世界书 and chat as source', async () => {
  globalThis.document = {querySelector: () => null, querySelectorAll: () => [], createElement: () => ({}), body: {}};
  globalThis.window ??= globalThis;
  const {createPictureHost} = await import('../host-pictures.js');
  const ctx = {chat: [{name: '小雪', mes: '<game>她笑了。</game>', is_user: false}], characterId: 0, characters: [{description: '银发少女'}], substituteParams: t => t,
    getWorldInfoPrompt: async () => ({worldInfoBefore: '小雪：银发紫瞳，纤细的小腿。', worldInfoAfter: '', anBefore: [], anAfter: [], worldInfoDepth: [], worldInfoExamples: []})};
  const prompts = [];
  const backend = {generateText: async (c, o) => { prompts.push(o.prompt); return o.prompt.includes('【已有外貌 tag】')
    ? 'A.hair：silver_hair\nA.face：purple_eyes\nA.legs：slender_legs 〔原文：「纤细的小腿」〕\nA.feet：glowing_feet 〔原文：「发光的脚」〕'
    : '外貌：silver_hair, purple_eyes\n自然语言：银发少女\n服装：\n固定着装：nude'; }, subscribe: () => () => {}};
  const host = createPictureHost({context: () => ctx, settings: () => freshState(), backend, marker: {}, scheduleRender: () => {}, openDraw: () => {}, notice: () => {}});
  const got = await host.readParts('小雪');
  assert.equal(prompts.length, 2, 'read the look first, then sorted it');
  assert.deepEqual(got.filled, {appearance: 'silver_hair, purple_eyes', outfitFixed: 'nude'});
  assert.deepEqual(got.appearanceParts, {hair: 'silver_hair', face: 'purple_eyes', legs: 'slender_legs'});
  assert.deepEqual(got.outfitSets[0].parts, {style: 'nude'});
  assert.ok(prompts[1].includes('【世界书】') && prompts[1].includes('银发紫瞳') && prompts[1].includes('【角色卡】'));
  const {applyParts} = await import('../ui/roles-parts.js');
  const role = {name: '小雪'}; applyParts(role, got);
  assert.equal(role.appearance, 'silver_hair, purple_eyes'); assert.equal(role.outfitFixed, 'nude');
});

test('autoParts: a role in a picture block with no parts is read once, empty parts only, and only with the switch on', async () => {
  globalThis.document = {querySelector: () => null, querySelectorAll: () => [], createElement: () => ({}), body: {}};
  globalThis.window ??= globalThis;
  const {createPictureHost} = await import('../host-pictures.js');
  const run = async on => {
    const s = freshState();
    s.general.autoParts = on;
    s.draw = {...s.draw, mode: 'manual'};
    s.routes = [{id: 'r1', name: '小雪', appearance: 'black hair'}, {id: 'r2', name: '有部位', appearanceParts: {hair: 'x'}}];
    const message = {name: '小雪', mes: '<game>她笑了。</game>\n<img>\n场景：indoors\n角色：小雪｜1girl, smile\n角色：有部位｜1girl\n</img>', is_user: false, swipe_id: 0};
    const ctx = {chat: [message], characterId: 0, characters: [{description: '黑发少女'}], substituteParams: t => t, getWorldInfoPrompt: async () => ({worldInfoBefore: '小雪：黑发红瞳。', worldInfoAfter: '', anBefore: [], anAfter: [], worldInfoDepth: [], worldInfoExamples: []})};
    let reads = 0; const saved = [], notes = [];
    const backend = {generateText: async () => { reads++; return 'A.hair：black hair'; }, drawReady: () => true, subscribe: () => () => {}, here: () => ({}), cardKey: () => 'card', saveKey: () => 'card',
      saveRoute: r => { saved.push(r); Object.assign(s.routes.find(x => x.id === r.id), r); return r; }};
    const host = createPictureHost({context: () => ctx, settings: () => s, backend, marker: {}, scheduleRender: () => {}, openDraw: () => {}, notice: t => notes.push(t)});
    try { await host.drawMessage(0); } catch { /* drawing itself is not under test */ }
    await new Promise(r => setTimeout(r, 50));
    try { await host.drawMessage(0); } catch {}
    await new Promise(r => setTimeout(r, 50));
    return {reads, saved, s, notes};
  };
  const off = await run(false);
  assert.equal(off.reads, 0);
  const on = await run(true);
  assert.equal(on.reads, 1, 'only 小雪, and only once');
  const xue = on.s.routes.find(r => r.id === 'r1');
  assert.deepEqual(xue.appearanceParts, {hair: 'black hair'});
  assert.equal(xue.partsRead, true);
  assert.deepEqual(on.s.routes.find(r => r.id === 'r2').appearanceParts, {hair: 'x'});
});

test('保存到酒馆: the person can choose which parts are kept', async () => {
  const {normalizeSync, defaultSync, syncedParts, SYNC_PARTS} = await import('../core/sync.js');
  assert.deepEqual(defaultSync(), {enabled: false, chosen: true, skip: [], bookshelfFiles: true, phoneAppearance: false, keyVault: false, hintDismissed: false});
  assert.deepEqual(normalizeSync({enabled: true}), {...defaultSync(), enabled: true});
  assert.deepEqual(normalizeSync({enabled: true, skip: ['chats', 'chats', 'nonsense', 'paint']}).skip, ['chats', 'paint']);
  assert.deepEqual(normalizeSync(undefined), defaultSync());
  assert.equal(normalizeSync({enabled: true, chosen: false}).chosen, false);
  assert.equal(syncedParts({skip: []}).length, Object.keys(SYNC_PARTS).length);
  assert.ok(!syncedParts({skip: ['chats']}).includes('chats') && syncedParts({skip: ['chats']}).includes('moments'));
  assert.deepEqual(syncedParts(undefined), Object.keys(SYNC_PARTS));
});

test('保存到酒馆: a skipped part is not read, not written, and stays in the tavern manifest', async () => {
  const {runSync, SYNC_PARTS, MANIFEST, partFile} = await import('../core/sync.js');
  const disk = new Map(); const reads = [], writes = [];
  const files = {read: async n => disk.get(n) ?? null, write: async (n, b) => { disk.set(n, typeof b === 'string' ? b : 'blob'); writes.push(n); }, remove: async n => { disk.delete(n); }};
  const rows = {notes: [{id: 'n1', text: 'hi', updatedAt: 1}], chats: [{id: 'c1', title: 'x', updatedAt: 1}]};
  const stores = {read: async part => { reads.push(part); return rows[part] || []; }, write: async () => {}, fileBlob: async () => new Blob(['x'])};
  const result = await runSync({stores, files, memory: {}, parts: ['notes'], device: 'd', deviceName: 'n'});
  assert.deepEqual(reads, ['notes']);
  assert.ok(writes.includes(partFile('notes')) && !writes.includes(partFile('chats')));
  assert.deepEqual(Object.keys(JSON.parse(disk.get(MANIFEST)).parts), ['notes']);
  assert.deepEqual(result.pushed, ['notes']);
  assert.ok(SYNC_PARTS.chats);
});

test('拆分现有外貌 tag: only the role\'s own tags are sorted, none added, none lost', async () => {
  const {parseSortedTags, sortPartsPrompt} = await import('../core/look-parts.js');
  const tags = '1girl, silver hair, long_hair, purple eyes, mole under eye, (small breasts:1.1), thighhighs';
  assert.ok(sortPartsPrompt('小雪', tags).includes(tags));
  const got = parseSortedTags('A.hair：long hair, silver_hair, braid\nA.face：purple eyes, mole under eye\nA.breasts：(small breasts:1.1)\nA.bogus：thighhighs\nA.legs：long hair', tags);
  assert.equal(got.appearanceParts.hair, 'long_hair, silver hair');
  assert.equal(got.appearanceParts.face, 'purple eyes, mole under eye');
  assert.ok(!JSON.stringify(got).includes('braid'));
  const all = Object.values(got.appearanceParts).join(', ').split(', ').sort();
  assert.deepEqual(all, tags.split(', ').sort(), 'exactly the original tags');
  assert.equal(got.appearanceParts.appearance, '1girl, thighhighs');
});

test('读取: the chat preset\'s 世界书 switch decides, as in picture planning', async () => {
  globalThis.document = {querySelector: () => null, querySelectorAll: () => [], createElement: () => ({}), body: {}};
  globalThis.window ??= globalThis;
  const {createPictureHost} = await import('../host-pictures.js');
  const {activeChatPreset} = await import('../core/chat.js');
  const ctx = {chat: [{name: '小雪', mes: '<game>她笑了。</game>', is_user: false}], characterId: 0, characters: [{description: '银发少女'}], substituteParams: t => t,
    getWorldInfoPrompt: async () => ({worldInfoBefore: '小雪：银发紫瞳。', worldInfoAfter: '', anBefore: [], anAfter: [], worldInfoDepth: [], worldInfoExamples: []})};
  const run = async lore => {
    const s = freshState(); const p = activeChatPreset(s.chat); p.lore = lore;
    let seen = '';
    const backend = {generateText: async (c, o) => { seen = o.prompt; return 'A.hair：x'; }, subscribe: () => () => {}};
    const host = createPictureHost({context: () => ctx, settings: () => s, backend, marker: {}, scheduleRender: () => {}, openDraw: () => {}, notice: () => {}});
    try { await host.readParts('小雪'); } catch {}
    return seen;
  };
  assert.ok((await run(true)).includes('银发紫瞳'));
  assert.ok(!(await run(false)).includes('银发紫瞳'));
});

test('读取: the 原设 clothes (nude included) come back as 固定着装', async () => {
  globalThis.document = {querySelector: () => null, querySelectorAll: () => [], createElement: () => ({}), body: {}};
  globalThis.window ??= globalThis;
  const {createPictureHost} = await import('../host-pictures.js');
  let seen = '';
  const ctx = {chat: [{name: '小雪', mes: '她笑了。', is_user: false}], characterId: 0, characters: [{description: '躯干：全裸；头部：兔子发卡'}], substituteParams: t => t, getWorldInfoPrompt: async () => ({worldInfoBefore: '', worldInfoAfter: '', anBefore: [], anAfter: [], worldInfoDepth: [], worldInfoExamples: []})};
  const backend = {generateText: async (c, o) => { seen = o.prompt; return '外貌：1girl\n自然语言：少女\n服装：\n固定着装：bunny_hair_ornament, nude'; }, subscribe: () => () => {}};
  const host = createPictureHost({context: () => ctx, settings: () => freshState(), backend, marker: {}, scheduleRender: () => {}, openDraw: () => {}, notice: () => {}});
  const got = await host.readLook('小雪');
  assert.equal(got.outfitFixed, 'bunny_hair_ornament, nude');
  assert.ok(seen.includes('固定着装：') && seen.includes('兔子发卡'));
});

test('拆成部位（有外貌 tag）: the pile is kept whole, details with a found quote are added, the rest dropped', async () => {
  const {parseSortedTags} = await import('../core/look-parts.js');
  const tags = '1girl, fair_skin, small breasts';
  const source = '她的左手腕戴着条纹内裤折成的环。纤细的小腿，赤脚。';
  const answer = 'A.appearance：1girl, fair_skin\nA.breasts：small breasts\nA.legs：slender_legs 〔原文：「纤细的小腿」〕\nA.hands：glowing_hands 〔原文：「发光的手」〕\nA.feet：barefoot';
  const got = parseSortedTags(answer, tags, source);
  assert.equal(got.appearanceParts.legs, 'slender_legs');
  assert.deepEqual(got.added, {'A.legs': ['slender_legs']});
  assert.ok(!JSON.stringify(got.appearanceParts).includes('glowing') && !JSON.stringify(got.appearanceParts).includes('barefoot'));
  assert.equal(got.dropped, 2);
  const kept = Object.values(got.appearanceParts).join(', ');
  for (const t of tags.split(', ')) assert.ok(kept.includes(t), t);
});

test('拆成部位: the 固定着装 goes into a 原设 outfit set, details need a quote', async () => {
  const {parseSortedTags, sortPartsPrompt} = await import('../core/look-parts.js');
  const outfit = 'nude, white_thighhighs';
  const source = '头部：兔子发卡；颈部：二年级红色领结；腿部：纯白色及膝丝袜，学园制服皮鞋';
  assert.ok(sortPartsPrompt('小雪', '1girl', true, outfit).includes(outfit));
  const answer = 'A.appearance：1girl\nO.style：nude\nO.legwear：white_thighhighs\nO.headwear：bunny_hair_ornament 〔原文：「兔子发卡」〕\nO.shoes：loafers 〔原文：「学园制服皮鞋」〕\nO.accessories：gold_crown';
  const got = parseSortedTags(answer, '1girl', source, outfit);
  assert.equal(got.outfitSets.length, 1);
  assert.equal(got.outfitSets[0].name, '原设');
  assert.deepEqual(got.outfitSets[0].parts, {style: 'nude', legwear: 'white_thighhighs', headwear: 'bunny_hair_ornament', shoes: 'loafers'});
  assert.deepEqual(got.added, {'O.headwear': ['bunny_hair_ornament'], 'O.shoes': ['loafers']});
  assert.equal(got.dropped, 1);
  assert.equal(got.quotes['O.原设.headwear'], '兔子发卡');
});

test('playlistLink: a pasted NetEase playlist link gives its id', async () => {
  const {playlistLink} = await import('../core/music.js');
  assert.deepEqual(playlistLink('https://music.163.com/playlist?app_version=9.6.21&creatorId=453095538&dlt=0846&id=689622847&userid=453095538'), {id: '689622847'});
  assert.deepEqual(playlistLink('https://y.music.163.com/m/playlist?id=689622847&creatorId=1'), {id: '689622847'});
  assert.deepEqual(playlistLink('https://music.163.com/#/playlist/689622847'), {id: '689622847'});
  assert.deepEqual(playlistLink('歌单 689622847'), {id: '689622847'});
  assert.deepEqual(playlistLink('分享歌单: 棠花绘雪喜欢的音乐 https://163cn.tv/bm6UBRW3 (@网易云音乐)'), {short: true});
  assert.equal(playlistLink('我怕会想你'), null);
  assert.equal(playlistLink('123456'), null);
});
