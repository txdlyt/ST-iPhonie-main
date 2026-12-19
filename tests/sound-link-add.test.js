import test from 'node:test';
import assert from 'node:assert/strict';
import {TTSBackend} from '../core/backend.js';

function backend() {
  const b = Object.create(TTSBackend.prototype), put = [];
  b.assertOpen = () => {};
  b.sounds = {put: async rows => { put.push(...rows); }, remove: async () => {}, list: async () => put.filter(r => r.kind === 'sound')};
  b.emit = () => {};
  return {b, put};
}

test('添加链接：只有地址没有文件也能存，存成不带文件的链接声音', async () => {
  const {b, put} = backend();
  const url = 'https://tavo.thh.kdns.fr/ag-audio/测试音频%20标题.m4a';
  const [row] = await b.addSounds([{name: '1', type: 'sfx', url, volume: 1, source: 'link'}]);
  assert.equal(row.url, url);
  assert.equal(row.source, 'link');
  assert.equal(put.length, 1);
  assert.equal('blob' in put[0], false);
  assert.equal(put[0].size, 0);
});
test('导入链接：一行「名字=链接」能加进去，中文链接也收', async () => {
  const {b, put} = backend();
  const r = await b.importSoundLinks('敲门=https://tavo.thh.kdns.fr/ag-audio/测试音频%20标题.m4a\n不是链接的一行');
  assert.equal(r.added, 1);
  assert.equal(r.bad, 1);
  assert.equal(put[0].name, '敲门');
  assert.ok(put[0].url.includes('测试音频'));
});
test('本地文件：没有文件也没有链接还是报「不是能用的音频文件」', async () => {
  const {b} = backend();
  await assert.rejects(b.addSounds([{name: 'x'}]), /不是能用的音频文件/);
});
test('本地文件：带文件的照旧存进文件', async () => {
  const {b, put} = backend();
  await b.addSounds([{name: 'x', blob: new Blob([new Uint8Array(10)], {type: 'audio/mpeg'})}]);
  assert.equal(put[0].size, 10);
  assert.ok(put[0].blob);
});

import {nameFromLink, parseLinkLines} from '../core/sounds.js';
test('从链接取名字：中文原样、%编码、带空格编码、后缀、参数', () => {
  assert.equal(nameFromLink('https://tavo.thh.kdns.fr/ag-audio/骚逼被干到高潮翻白眼浪叫.m4a'), '骚逼被干到高潮翻白眼浪叫');
  assert.equal(nameFromLink('https://tavo.thh.kdns.fr/ag-audio/%E6%B5%8B%E8%AF%95%E9%9F%B3%E9%A2%91%20%E6%A0%87%E9%A2%98.m4a?x=1#t'), '测试音频标题');
  assert.equal(nameFromLink('https://a.b/c/knock.mp3'), 'knock');
  assert.equal(nameFromLink('https://a.b/'), '');
  assert.equal(nameFromLink('https://a.b/' + '测试音频标题'.repeat(5) + '.mp3').length, 20);
  assert.equal(nameFromLink('https://a.b/%E6%B5%8.mp3'), '%E6%B5%8');
});
test('导入链接：只贴链接没写名字，名字取自文件名；写了名字的不变', () => {
  const r = parseLinkLines('https://tavo.thh.kdns.fr/ag-audio/骚逼被干到高潮翻白眼浪叫.m4a\n敲门=https://a.b/x.mp3\nhttps://a.b/');
  assert.deepEqual(r.rows.map(x => x.name), ['骚逼被干到高潮翻白眼浪叫', '敲门']);
  assert.equal(r.bad, 1);
});
