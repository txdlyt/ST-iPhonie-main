import test from 'node:test';
import assert from 'node:assert/strict';
import {parsePictures, pictureInputs, planRequest} from '../core/draw.js';
import {freshState} from '../core/state.js';
import {normalizeRoute} from '../core/routes.js';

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
    try { await host.readLook('小雪'); } catch {}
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

test('新角色自动读外貌: an empty 外貌 is filled once from the reading, a written one is kept, the switch turns it off', async () => {
  globalThis.document = {querySelector: () => null, querySelectorAll: () => [], createElement: () => ({}), body: {}};
  globalThis.window ??= globalThis;
  const {createPictureHost} = await import('../host-pictures.js');
  const ctx = {chat: [{name: '梵雷', mes: '梵雷站在门口，银发红瞳，穿着黑色风衣。', is_user: false}], characterId: 0, characters: [{description: ''}], substituteParams: t => t};
  const make = (on, routes) => {
    const s = freshState(); s.routes = routes; if (on === false) s.general.autoLook = false;
    let asked = 0, saved = [];
    const backend = {generateText: async () => { asked++; return '外貌：1boy, silver_hair, red_eyes\n服装：black_coat\n固定着装：black_coat'; }, subscribe: () => () => {}, saveRoute: r => { saved.push(r); return r; }};
    const host = createPictureHost({context: () => ctx, settings: () => s, backend, marker: {}, scheduleRender: () => {}, openDraw: () => {}, notice: () => {}});
    return {host, saved, asked: () => asked};
  };
  const a = make(true, [{id: '1', name: '梵雷', appearance: ''}]);
  a.host.autoFillLook(['梵雷']); a.host.autoFillLook(['梵雷']);
  await new Promise(r => setTimeout(r, 50));
  assert.equal(a.asked(), 1);
  assert.equal(a.saved[0].appearance, '1boy, silver_hair, red_eyes');
  assert.equal(a.saved[0].outfitFixed, 'black_coat');
  const b = make(true, [{id: '1', name: '梵雷', appearance: 'mine'}]); b.host.autoFillLook(['梵雷']); await new Promise(r => setTimeout(r, 20)); assert.equal(b.asked(), 0);
  const c = make(false, [{id: '1', name: '梵雷', appearance: ''}]); c.host.autoFillLook(['梵雷']); await new Promise(r => setTimeout(r, 20)); assert.equal(c.asked(), 0);
});

test('读取: an empty 外貌 line stays empty (the next line\'s label is not taken as its value); a leftover label is cleaned from a saved role', async () => {
  globalThis.document = {querySelector: () => null, querySelectorAll: () => [], createElement: () => ({}), body: {}};
  globalThis.window ??= globalThis;
  const {createPictureHost} = await import('../host-pictures.js');
  const ctx = {chat: [{name: '唐唐', mes: '他笑了。', is_user: false}], characterId: 0, characters: [{description: ''}], substituteParams: t => t};
  const backend = {generateText: async () => '外貌：\n自然语言：\n服装：\n固定着装：', subscribe: () => () => {}};
  const host = createPictureHost({context: () => ctx, settings: () => freshState(), backend, marker: {}, scheduleRender: () => {}, openDraw: () => {}, notice: () => {}});
  await assert.rejects(() => host.readLook('唐唐'), /没有读出内容/);
  const backend2 = {generateText: async () => '外貌：\n自然语言：一个男人\n服装：\n固定着装：black_collar', subscribe: () => () => {}};
  const host2 = createPictureHost({context: () => ctx, settings: () => freshState(), backend: backend2, marker: {}, scheduleRender: () => {}, openDraw: () => {}, notice: () => {}});
  const got = await host2.readLook('唐唐');
  assert.deepEqual([got.appearance, got.appearanceNl, got.outfit, got.outfitFixed], ['', '一个男人', '', 'black_collar']);
  const r = normalizeRoute({id: '1', name: '唐唐', engine: 'fish', voice: '', model: '', language: '', appearance: '自然语言：', appearanceNl: '外貌：x', outfitFixed: 'black_collar'});
  assert.deepEqual([r.appearance, r.appearanceNl, r.outfitFixed], ['', '', 'black_collar']);
});
