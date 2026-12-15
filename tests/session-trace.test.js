import test from 'node:test';
import assert from 'node:assert/strict';
import {sessionTrace} from '../core/session-trace.js';
const mem = () => { const m = new Map(); return {getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v)}; };

test('第一次启动：没有上一次，不记', () => {
  assert.equal(sessionTrace({storage: mem(), now: 1000, navigation: 'navigate'}).text, '');
});
test('上一次没有正常关闭：说明多半被系统结束', () => {
  const storage = mem();
  sessionTrace({storage, now: 1_000_000});
  const t = sessionTrace({storage, now: 1_600_000, navigation: 'reload'});
  assert.match(t.text, /刷新/);
  assert.match(t.text, /没有正常关闭，多半是被系统结束或崩溃/);
  assert.match(t.text, /已开了 10 分钟/);
});
test('上一次是页面自己关闭或刷新的', () => {
  const storage = mem();
  const a = sessionTrace({storage, now: 1_000_000});
  a.write({hidden: 1_030_000, clean: true});
  const t = sessionTrace({storage, now: 1_100_000, navigation: 'reload'});
  assert.match(t.text, /页面自己关闭或刷新/);
  assert.match(t.text, /30 秒/);
});
test('存储坏了不抛错', () => {
  const bad = {getItem() { throw Error('x'); }, setItem() { throw Error('x'); }};
  assert.equal(sessionTrace({storage: bad, now: 1}).text, '');
});
