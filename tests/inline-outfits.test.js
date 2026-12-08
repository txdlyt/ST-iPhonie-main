import test from 'node:test';
import assert from 'node:assert/strict';
import {drawPromptPlan} from '../core/draw.js';
import {freshState} from '../core/state.js';

const make = (outfits, natural = false) => {
  const s = freshState(); s.draw.enabled = true; s.draw.mode = 'inline';
  const p = s.draw.presets.find(x => x.id === s.draw.activePreset) || s.draw.presets[0];
  p.outfits = outfits; if (natural) p.natural = true;
  return s;
};
const text = (s, list) => drawPromptPlan(s, null, null, list).map(e => e.text).join('\n\n');

test('正文顺手写：记住服装开着时，注入里有服装规则和当前服装块', () => {
  for (const natural of [false, true]) {
    const t = text(make(true, natural), [{name: '小雪', outfit: 'white blouse'}]);
    assert.ok(t.includes('服装：名字｜'));
    assert.ok(t.includes('下面的【角色当前服装】'));
    assert.ok(!t.includes('用户消息里的【角色当前服装】'));
    assert.ok(t.includes('- 小雪: white blouse'));
  }
});
test('正文顺手写：没有记录时写明还没有记录；关掉时什么都不加', () => {
  assert.ok(text(make(true), []).includes('这个聊天里还没有记录'));
  const off = text(make(false), [{name: '小雪', outfit: 'x'}]);
  assert.ok(!off.includes('服装：名字｜') && !off.includes('当前服装'));
});
