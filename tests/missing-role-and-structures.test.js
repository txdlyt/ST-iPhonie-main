import test from 'node:test';
import assert from 'node:assert/strict';
import {freshState, normalizeSettings} from '../core/state.js';
import {DialoguePlayer} from '../core/player.js';
import {insertPlanned, paragraphs} from '../core/draw.js';

// 播放整条回复时，还没选音色的说话人被跳过——但角色要在这时建出来（之前只有单句播放才建，聊几楼都不建）。
test('播放整条回复：没有音色的说话人跳过，但通知 missing，每人一次', async () => {
  const s = normalizeSettings(freshState());
  s.routes = [];
  const asked = [], sink = {getVolume: () => 1, stop() {}, close() {}, setVolume() {}, unlock() {}, warm: async () => {}};
  const player = new DialoguePlayer({settings: () => s, providers: {}, cache: {}, sink, missing: name => asked.push(name), unknown: name => asked.push('单句:' + name)});
  player.start([{role: '苏娴', text: '醒了就快去拿毛巾。'}, {role: '唐唐', text: '知道啦。'}, {role: '苏娴', text: '快点。'}]);
  await new Promise(r => setTimeout(r, 50));
  assert.deepEqual(asked.sort(), ['唐唐', '苏娴']);
});

// 出图块放进正文：Markdown 表格、列表、引用是一个整体，图放在它们后面，不插进行与行之间。
const message = `她把门推开。

> 旁白提示
> 第二行引用

| 项目 | 值 |
|---|---|
| 好感 | 60 |
| 地点 | 浴室 |

- 物品：毛巾
- 衣着：围裙

她转过身。`;
const block = n => `<img>\n位置：P${n}\n场景：sfw, indoors\n角色：girl｜standing\n</img>`;

test('出图放进正文：表格、列表、引用整块保留', () => {
  const s = normalizeSettings(freshState());
  assert.equal(paragraphs(message, s.narration).length, 5);
  for (let n = 1; n <= 5; n++) {
    const out = insertPlanned(message, block(n), s.narration).text;
    assert.ok(out.includes('> 旁白提示\n> 第二行引用'), `P${n}: 引用被切开`);
    assert.ok(out.includes('| 项目 | 值 |\n|---|---|\n| 好感 | 60 |\n| 地点 | 浴室 |'), `P${n}: 表格被切开`);
    assert.ok(out.includes('- 物品：毛巾\n- 衣着：围裙'), `P${n}: 列表被切开`);
    assert.equal((out.match(/<img>/g) || []).length, 1);
  }
});

import {castList} from '../core/draw.js';
test('角色列表：别名一起列出，规划器知道「妈妈」是谁', () => {
  const s = normalizeSettings(freshState());
  s.routes = [{id: 'a', name: '苏娴', aliases: ['妈妈', '苏姨'], appearance: '1girl, black hair', engine: 'fish', voice: ''}, {id: 'b', name: '唐唐', appearance: '1boy', engine: 'fish', voice: ''}];
  const text = castList(s);
  assert.match(text, /苏娴（girl，故事里也叫：妈妈、苏姨）/);
  assert.match(text, /唐唐（boy）/);
  assert.match(text, /写角色行时用括号前的名字/);
  s.routes[0].aliases = [];
  assert.doesNotMatch(castList(s), /故事里也叫/);
});
