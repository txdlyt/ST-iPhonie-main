import test from 'node:test';
import assert from 'node:assert/strict';
import {freshState, normalizeSettings} from '../core/state.js';
import {DialoguePlayer} from '../core/player.js';
import {normalizeRoute} from '../core/routes.js';

const sink = {getVolume: () => 1, stop() {}, close() {}, setVolume() {}, unlock() {}, warm: async () => {}};
const make = routes => { const s = normalizeSettings(freshState()); s.routes = routes; const asked = [], idle = []; const player = new DialoguePlayer({settings: () => s, providers: {}, cache: {}, sink, missing: n => asked.push('缺:' + n), unknown: n => asked.push('问:' + n), change: () => {}}); player.on?.('idle', m => idle.push(m)); return {player, asked, idle}; };

test('不配音的角色：保存后保留，没勾的不带这个字段', () => {
  assert.equal(normalizeRoute({name: '路人', engine: 'fish', voice: '', silent: true, bindings: {}}).silent, true);
  assert.equal('silent' in normalizeRoute({name: '路人', engine: 'fish', voice: '', silent: false, bindings: {}}), false);
});
test('单句播放不配音的角色：不停下、不要音色、不通知', async () => {
  const {player, asked} = make([{id: 'a', name: '路人', engine: 'fish', voice: '', silent: true}]);
  player.start([{role: '路人', text: '你好。'}]);
  await new Promise(r => setTimeout(r, 50));
  assert.deepEqual(asked, []);
  assert.equal(player.pending ?? null, null);
});
test('整条回复里不配音的角色不进「还没选音色」', async () => {
  const {player, asked} = make([{id: 'a', name: '路人', engine: 'fish', voice: '', silent: true}]);
  player.start([{role: '路人', text: '你好。'}, {role: '陌生人', text: '嗯。'}]);
  await new Promise(r => setTimeout(r, 50));
  assert.deepEqual(asked, ['缺:陌生人']);
});
