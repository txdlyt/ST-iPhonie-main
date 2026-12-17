import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeText} from '../core/llm.js';
import {TTSBackend} from '../core/backend.js';

const presets = [{id: 'a', name: 'A', url: 'https://a/v1', model: 'model-a'}, {id: 'b', name: 'B', url: 'https://b/v1', model: 'model-b'}];
function backend(text) {
  const b = Object.create(TTSBackend.prototype), seen = [];
  b.settings = {text};
  b.requestLog = {run: (label, info, fn) => fn()};
  b.ledger = {text() {}};
  b.generateTextRaw = async (_c, _r, _s, _d, used) => { seen.push(used); return 'ok'; };
  return {b, seen};
}

test('byUse：留下有效的，指向已删接口或乱写的丢掉', () => {
  const t = normalizeText({source: 'custom', active: 'a', presets, byUse: {chat: 'b', picture: 'tavern', memory: 'gone', 'Bad Key': 'a', call: 5}});
  assert.deepEqual(t.byUse, {chat: 'b', picture: 'tavern'});
  assert.equal('byUse' in normalizeText({presets}), false);
});
test('各功能用各自选的接口，没选的跟随默认，调用里写明 connection 的优先', async () => {
  const {b, seen} = backend({source: 'custom', active: 'a', presets, byUse: {chat: 'b', picture: 'tavern'}});
  await b.generateText({}, {use: 'chat', prompt: 'x'});
  assert.equal(seen.at(-1).model, 'model-b');
  await b.generateText({}, {use: 'picture', prompt: 'x'});
  assert.equal(seen.at(-1).source, 'tavern');
  await b.generateText({}, {use: 'memory', prompt: 'x'});
  assert.equal(seen.at(-1).model, 'model-a');
  await b.generateText({}, {use: 'chat', prompt: 'x', connection: 'a'});
  assert.equal(seen.at(-1).model, 'model-a');
});
test('选中的接口被删掉后，那个功能回到默认', async () => {
  const {b, seen} = backend({source: 'custom', active: 'a', presets: [presets[0]], byUse: {chat: 'b'}});
  await b.generateText({}, {use: 'chat', prompt: 'x'});
  assert.equal(seen.at(-1).model, 'model-a');
});
test('保存文字设置时带上 byUse', () => {
  const b = Object.create(TTSBackend.prototype);
  b.settings = {text: normalizeText({source: 'custom', active: 'a', presets})};
  const next = b.textWith({byUse: {chat: 'b'}});
  assert.deepEqual(next.byUse, {chat: 'b'});
});

test('同一个接口里，功能可以指定另一个模型；酒馆主模型、连接配置、写明 connection 的不改', async () => {
  const t = {source: 'custom', active: 'a', presets: [...presets, {id: 'p', name: 'P', profile: 'prof-1', model: 'x'}], byUse: {memory: 'b', call: 'p'}, modelByUse: {chat: 'mini', memory: 'big', call: 'zzz', picture: 'ignored'}};
  const {b, seen} = backend(t);
  await b.generateText({}, {use: 'chat', prompt: 'x'});
  assert.deepEqual([seen.at(-1).id, seen.at(-1).model], ['a', 'mini']);
  await b.generateText({}, {use: 'memory', prompt: 'x'});
  assert.deepEqual([seen.at(-1).id, seen.at(-1).model], ['b', 'big']);
  await b.generateText({}, {use: 'call', prompt: 'x'});
  assert.equal(seen.at(-1).model, 'x');
  await b.generateText({}, {use: 'chat', prompt: 'x', connection: 'b'});
  assert.equal(seen.at(-1).model, 'model-b');
  await b.generateText({}, {use: 'sound', prompt: 'x'});
  assert.equal(seen.at(-1).model, 'model-a');
});
test('modelByUse：空的、乱写功能名的丢掉', () => {
  const t = normalizeText({presets, modelByUse: {chat: ' mini ', call: '', 'Bad Key': 'm', memory: 5}});
  assert.deepEqual(t.modelByUse, {chat: 'mini', memory: '5'});
});
