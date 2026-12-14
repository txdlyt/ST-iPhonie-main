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
  mes.querySelectorAll = () => [box];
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
