import test from 'node:test';
import assert from 'node:assert/strict';
import {freshState, normalizeSettings} from '../core/state.js';
import {parsePictures} from '../core/draw.js';
import {createPictureHost} from '../host-pictures.js';

// 点「点击生成」: the tap is answered at once ("正在准备…", no button left to tap again), and a second tap while the first is still
// preparing (角色参考图 / the subscription / a confirm) asks for no second picture.
test('点击生成: 马上显示正在准备，慢的时候重复点不会多发请求', async () => {
  const state = normalizeSettings(freshState());
  Object.assign(state.draw, {enabled: true, auto: false, mode: 'separate', engine: 'nai'});
  state.chat.presets[0].lore = false;
  const chat = [{name: 'User', is_user: true, mes: '下雨了。'}, {name: '角色', mes: '我的伞。\n<img>scenery, red umbrella</img>', swipe_id: 0}];
  const generated = [];
  let subscriptionCalls = 0, release;
  const gate = new Promise(r => { release = r; });
  const backend = {
    drawReady: () => true, drawQuote: () => ({free: true}), drawMissing: () => '',
    naiSubscription: async () => { subscriptionCalls++; await gate; return null; },
    generateImage: async input => { generated.push(input); throw Object.assign(new Error('stop'), {cancelled: true}); },
  };
  const ctx = {chat, chatId: 'story', saveChat: async () => {}};
  const renders = [];
  let host;
  const hash = parsePictures(chat[1].mes)[0].hash;
  const node = (props = {}) => ({dataset: {}, ...props});
  const mes = node({getAttribute: () => '1'});
  const box = node({dataset: {stttsToken: 'test', stttsHash: hash}, innerHTML: '', toggleAttribute() {}, querySelector: () => null, closest: s => s.includes('.mes') ? mes : null});
  mes.querySelector = () => null; mes.querySelectorAll = s => String(s).includes("pic-gallery") ? [] : [box];
  const globalDoc = globalThis.document;
  globalThis.document = {querySelector: () => mes, querySelectorAll: () => [mes]};
  try {
    host = createPictureHost({context: () => ctx, settings: () => state, backend, marker: 'test', scheduleRender: () => { renders.push(1); host.decorate(() => true); }, redrawMessage() {}, notice() {}});
    host.decorate(() => true);
    assert.match(box.innerHTML, /点击生成/);
    const button = {dataset: {stttsPicAction: 'draw'}, closest: s => s.includes('data-sttts-pic]') ? box : null};
    const tap = () => host.click({target: {closest: s => s.includes('data-sttts-pic-action') ? button : null}, preventDefault() {}, clientX: 0, clientY: 0});
    tap();
    await new Promise(r => setTimeout(r, 20));
    assert.match(box.innerHTML, /正在准备/);
    assert.doesNotMatch(box.innerHTML, /data-sttts-pic-action="draw"/);
    tap(); tap();
    release();
    await new Promise(r => setTimeout(r, 50));
    assert.equal(subscriptionCalls, 1);
    assert.equal(generated.length, 1);
    assert.match(box.innerHTML, /点击生成/);
  } finally { globalThis.document = globalDoc; }
});

function localSetup(storyTavern) {
  const state = normalizeSettings(freshState());
  Object.assign(state.draw, {enabled: true, auto: false, mode: 'separate', engine: 'nai', storyTavern});
  state.chat.presets[0].lore = false;
  const chat = [{name: 'User', is_user: true, mes: '下雨了。'}, {name: '角色', mes: '我的伞。\n<img>scenery, red umbrella</img>', swipe_id: 0}];
  const blob = new Blob(['png'], {type: 'image/png'});
  const uploads = [];
  const backend = {
    drawReady: () => true, drawQuote: () => ({free: true}), drawMissing: () => '', naiSubscription: async () => null,
    generateImage: async () => ({blob, photoId: 'p1', seed: 7, params: {width: 832, height: 1216, model: 'm', steps: 28}, style: ''}),
    base64: async () => 'AAAA', library: {getPhoto: async id => id === 'p1' ? {blob} : null},
  };
  const ctx = {chat, chatId: 'story', saveChat: async () => {}, getRequestHeaders: () => ({})};
  const hash = parsePictures(chat[1].mes)[0].hash;
  const mes = {dataset: {}, getAttribute: () => '1'};
  const box = {dataset: {stttsToken: 'test', stttsHash: hash}, innerHTML: '', toggleAttribute() {}, querySelector: () => null, closest: s => s.includes('.mes') ? mes : null};
  mes.querySelector = () => null; mes.querySelectorAll = s => String(s).includes("pic-gallery") ? [] : [box];
  let host;
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url) => { uploads.push(url); return {ok: true, json: async () => ({path: 'user/images/角色/x.png'})}; };
  globalThis.document = {querySelector: () => mes, querySelectorAll: () => [mes]};
  host = createPictureHost({context: () => ctx, settings: () => state, backend, marker: 'test', scheduleRender: () => host.decorate(() => true), redrawMessage() {}, notice() {}});
  const button = {dataset: {stttsPicAction: 'draw'}, closest: s => s.includes('data-sttts-pic]') ? box : null};
  const tap = () => host.click({target: {closest: s => s.includes('data-sttts-pic-action') ? button : null}, preventDefault() {}, clientX: 0, clientY: 0});
  return {chat, box, tap, uploads, restore: () => { globalThis.fetch = realFetch; delete globalThis.document; }, hash};
}

test('正文图片存到酒馆关着: 不上传酒馆，聊天里记相册地址，卡片从相册显示', async () => {
  const t = localSetup(false);
  try {
    t.tap();
    await new Promise(r => setTimeout(r, 80));
    assert.equal(t.uploads.length, 0);
    const version = t.chat[1].extra.sttts_pics[t.hash].versions[0];
    assert.equal(version.url, 'album:p1');
    assert.match(t.box.innerHTML, /<img src="blob:/);
  } finally { t.restore(); }
});

test('正文图片存到酒馆打开: 照旧上传酒馆', async () => {
  const t = localSetup(true);
  try {
    t.tap();
    await new Promise(r => setTimeout(r, 80));
    assert.deepEqual(t.uploads, ['/api/images/upload']);
    assert.equal(t.chat[1].extra.sttts_pics[t.hash].versions[0].url, '/user/images/角色/x.png');
  } finally { t.restore(); }
});
