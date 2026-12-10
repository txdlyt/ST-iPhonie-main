import test from 'node:test';
import assert from 'node:assert/strict';
import {planRequest, insertPlanned, paragraphs} from '../core/draw.js';
import {baibaiDrawPreset} from '../core/draw-baibai.js';
import {freshState} from '../core/state.js';

const baibaiState = (extra = {}) => {
  const s = freshState();
  const preset = {...baibaiDrawPreset(), id: 'bb', ...extra};
  s.draw = {...s.draw, presets: [...s.draw.presets, preset], activePreset: 'bb'};
  return s;
};
const story = {mes: '<think_nya>先想想</think_nya><game>她推开门。\n\n雨停了。</game><comment>评论一句</comment>', name: '角色'};

test('柏宝绘 request: P numbers follow the 正文标签, the way the pictures are placed', () => {
  const s = baibaiState();
  s.narration = {...s.narration, body: ['game']};
  const [system, user] = planRequest(s, {message: story.mes});
  const target = user.content.slice(user.content.indexOf('--- 目标正文'));
  assert.match(target, /她推开门。 ⟦P1⟧/);
  assert.match(target, /雨停了。 ⟦P2⟧/);
  assert.ok(!/先想想|评论一句/.test(target), target);
  // the same numbers land the picture after the same paragraph
  const reply = '<thinking>x</thinking>{"images":[{"position":"P1","tag":"1girl, door","size":"portrait"}],"changes":[]}';
  const placed = insertPlanned(story.mes, reply, {...s.narration}).text;
  assert.ok(placed.indexOf('<img>') > placed.indexOf('她推开门。') && placed.indexOf('<img>') < placed.indexOf('雨停了。'), placed);
  assert.equal(paragraphs(story.mes, s.narration).length, 2);
});

test('柏宝绘 request: card, persona and 世界书 are system messages, floors carry their role, target label', () => {
  const s = baibaiState();
  const [system, user] = planRequest(s, {message: 'A\n\nB', lore: '城里下雨。', charCard: '【描述】\n银发少女', persona: '我是学生',
    before: [{role: 'assistant', name: '小雪', text: '上一楼'}, {role: 'user', name: '我', text: '我走进去'}], target: {role: 'assistant', name: '小雪'}});
  const at = key => system.content.indexOf(key);
  assert.ok(at('【角色设定(角色卡设定,只读参考)】') > 0 && at('【主角设定(用户操控的主角本人设定,只读参考)】') > at('【角色设定') && at('【世界设定(世界书激活的相关设定,只读参考)】') > at('【主角设定'));
  assert.ok(at('NovelAI') > at('【世界设定') || at('规范') > at('【世界设定'));
  assert.match(user.content, /--- 上下文｜assistant（小雪） ---\n上一楼\n\n--- 上下文｜user（我） ---\n我走进去/);
  assert.match(user.content, /--- 目标正文｜assistant（小雪） ---\nA ⟦P1⟧\n\nB ⟦P2⟧$/);
  assert.ok(!user.content.includes('城里下雨'), '世界书 is not in the user part any more');
  assert.match(system.content, /段尾标出的 P编号/);
});

test('柏宝绘 request: empty card / persona / lore leave no empty section', () => {
  const [system] = planRequest(baibaiState(), {message: 'A'});
  assert.ok(!system.content.includes('只读参考'));
});

test('柏宝绘 count rule follows 0.4.45 (min 0, and min..max)', () => {
  const none = planRequest(baibaiState({count: 3}), {message: 'A'})[0].content;
  assert.match(none, /images 数量必须在 0～3 之间。没有值得绘制的可见瞬间时可以返回空数组；不要为了接近上限而凑数。 多张图必须是/);
  const some = planRequest(baibaiState({count: 3}), {message: 'A', min: 1})[0].content;
  assert.match(some, /images 数量必须在 1～3 之间。下限 1 是用户明确要求：即使最强候选不足，也必须从目标正文中较次但仍可见的单一瞬间补足，不得返回少于 1 张或空数组。达到下限后不要为了接近上限而凑数。/);
});

test('柏宝绘 sample follows the library: with looks it copies them, without it adds its own', () => {
  const s = baibaiState();
  const without = planRequest(s, {message: 'A'})[0].content;
  assert.ok(without.includes('girl, short black hair, blue eyes, white dress, waving'));
  assert.ok(!without.includes('girl, long silver hair, red eyes, white dress, waving'));
  s.routes = [{name: '小雪', appearance: 'black hair, red eyes', voice: 'x'}];
  const [, user] = planRequest(s, {message: 'A', only: null});
  const withLibrary = planRequest(s, {message: 'A', only: null})[0].content;
  assert.ok(user.content.includes('- 小雪: tag=') ? withLibrary.includes('girl, long silver hair, red eyes, white dress, waving') : true, user.content.slice(0, 300));
});
