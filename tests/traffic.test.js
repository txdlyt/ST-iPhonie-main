import test from 'node:test';
import assert from 'node:assert/strict';
import {createTraffic, bodyBytes, bytesText, day} from '../core/traffic.js';

const make = (extra = {}) => { let t = Date.UTC(2026, 11, 8, 4); const clock = {now: () => t, tick: ms => { t += ms; }}; const saved = []; const tr = createTraffic({now: clock.now, save: d => saved.push(JSON.parse(JSON.stringify(d))), ...extra}); return {tr, clock, saved}; };

test('fetch：上传算请求体，下载按资源计时，归到对应分类', () => {
  const {tr} = make(); const p = tr.request('文字模型接口', 'https://x/api', 120);
  tr.response(p, '999');
  tr.entry({name: 'https://x/api', initiatorType: 'fetch', transferSize: 5000, encodedBodySize: 4700});
  const s = tr.snapshot(); assert.deepEqual(s.today.model, [5000, 120]); assert.equal(s.unknown, 0);
});
test('命中缓存（transferSize 0、有 body）不算流量也不算未知', () => {
  const {tr} = make(); tr.request('绘图接口', 'https://x/i', 0);
  tr.entry({name: 'https://x/i', initiatorType: 'fetch', transferSize: 0, encodedBodySize: 800});
  const s = tr.snapshot(); assert.equal(s.total.down, 0); assert.equal(s.unknown, 0);
});
test('跨域不给大小：用 content-length，没有就记未知', () => {
  const {tr} = make(); const a = tr.request('语音模型', 'https://a/x', 0); tr.response(a, '2048');
  tr.entry({name: 'https://a/x', initiatorType: 'fetch', transferSize: 0, encodedBodySize: 0});
  tr.request('语音模型', 'https://a/y', 0);
  tr.entry({name: 'https://a/y', initiatorType: 'fetch', transferSize: 0, encodedBodySize: 0});
  const s = tr.snapshot(); assert.deepEqual(s.today.voice, [2048, 0]); assert.equal(s.unknown, 1);
});
test('不是插件发的请求不算；插件目录下的图片算图片', () => {
  const {tr} = make();
  tr.entry({name: 'https://st/api/other', initiatorType: 'fetch', transferSize: 9000, encodedBodySize: 9000});
  tr.entry({name: 'https://st/user/images/ST-iPhonie/a.png', initiatorType: 'img', transferSize: 3000, encodedBodySize: 2800});
  tr.entry({name: 'https://st/scripts/extensions/third-party/ST-iPhonie/index.js', initiatorType: 'script', transferSize: 700, encodedBodySize: 600});
  const s = tr.snapshot(); assert.deepEqual(s.today.image, [3000, 0]); assert.deepEqual(s.today.other, [700, 0]); assert.equal(s.total.down, 3700);
});
test('速度只看最近 3 秒，之后归零', () => {
  const {tr, clock} = make(); tr.request('语音模型', 'https://a/z', 0);
  tr.entry({name: 'https://a/z', transferSize: 3000, encodedBodySize: 3000});
  assert.equal(tr.speed().down, 1000); clock.tick(3500); assert.equal(tr.speed().down, 0);
});
test('清零、按天分桶、只留 31 天', () => {
  const {tr, clock, saved} = make(); tr.request('语音模型', 'https://a/z', 10); tr.reset();
  assert.equal(tr.snapshot().all.up, 0); assert.ok(saved.length >= 1);
  for (let i = 0; i < 35; i++) { clock.tick(86400000); tr.request('语音模型', 'https://a/z' + i, 1); }
  tr.flush(); assert.ok(Object.keys(saved.at(-1).days).length <= 31);
});
test('请求体大小与字节文字', async () => {
  assert.equal(bodyBytes('你好'), 6); assert.equal(bodyBytes(new Blob(['abc'])), 3); assert.equal(bodyBytes(null), 0);
  assert.equal(bytesText(999), '999 B'); assert.equal(bytesText(1500), '1.5 KB'); assert.equal(bytesText(2.5e6), '2.50 MB');
  assert.match(day(Date.UTC(2026, 11, 8, 4)), /^2026-12-0[78]$/);
});
