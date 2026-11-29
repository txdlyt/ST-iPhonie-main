import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeComic, defaultComic, comicRules, comicTags, fixedPanels, canvasOptions, savePreset, newPreset, removePreset, presetFile, readPresetFile} from '../core/comic-settings.js';
import {comicRequest, parseComic, pageTags} from '../core/comic.js';

const board = n => JSON.stringify({pages: [{kind: 'page', panels: Array.from({length: n}, (_, i) => ({scene: 's' + i, who: [], lines: []}))}, {kind: 'splash', panels: [{scene: 'big', who: [], lines: []}]}]});

test('defaults change nothing: the request and tags are as before the settings existed', () => {
  assert.deepEqual(defaultComic(), {color: 'full', style: 'general', lang: 'zh', textSize: 'auto', textHide: false, bubble: 'round', gutter: 'none', size: 'portrait', artist: '', nai: {}, pagesEach: '', perPage: '', variety: 'normal', direction: 'ltr', reading: 'page', defaultOn: {}, defaultText: {}, drawStyle: '', stripNeg: true, note: '', preset: '', presets: [], textModel: ''});
  assert.deepEqual(comicRules(null), []);
  assert.deepEqual(comicTags(null), {tags: '', negative: 'text, speech bubble, english text, chinese text, watermark'});
  assert.equal(comicRequest({story: 'x'})[0].content, comicRequest({story: 'x', comic: defaultComic()})[0].content);
  assert.match(comicRequest({story: 'x'})[0].content, /用中文，一格不超过两句/);
});
test('normalizeComic drops what is not an option', () => {
  assert.deepEqual(normalizeComic({color: 'pink', style: 'nope', lang: 'fr', textSize: 9, textHide: 'yes', bubble: 'star', gutter: 7, note: 5, preset: 'zz', presets: 'x'}), defaultComic());
  assert.equal(normalizeComic({color: 'mono', textHide: true}).textHide, true);
  assert.deepEqual(normalizeComic(undefined), defaultComic());
});
test('mono, style, language and gutter reach the request and the tags', () => {
  const sys = comicRequest({story: 'x', comic: {color: 'mono', style: 'shonen', lang: 'ja', gutter: 'black'}})[0].content;
  assert.match(sys, /黑白网点漫画/); assert.match(sys, /少年热血/); assert.match(sys, /用日语，一格不超过两句/); assert.match(sys, /页面留白/);
  const page = parseComic(board(2)).pages[0];
  assert.match(pageTags(page, {color: 'mono', gutter: 'black'}), /^monochrome, greyscale, screentone, comic page/);
  assert.equal(comicTags({color: 'mono'}).negative, 'text, speech bubble, english text, chinese text, watermark, color, colorful');
});
test('单图单格 and 上下两格 fix the panels of every page', () => {
  assert.equal(fixedPanels({style: 'single'}), 1); assert.equal(fixedPanels({style: 'two'}), 2); assert.equal(fixedPanels({style: 'koma'}), 0);
  const one = parseComic(board(4), {comic: {style: 'single'}});
  assert.deepEqual(one.pages.map(p => [p.kind, p.panels.length]), [['splash', 1], ['splash', 1]]);
  const two = parseComic(board(4), {comic: {style: 'two'}});
  assert.deepEqual(two.pages.map(p => [p.kind, p.panels.length]), [['page', 2], ['page', 1]]);
  assert.deepEqual(parseComic(board(4)).pages.map(p => [p.kind, p.panels.length]), [['page', 4], ['splash', 1]]);
});
test('canvasOptions', () => assert.deepEqual(canvasOptions({textSize: 'large', textHide: true, bubble: 'oval'}), {textSize: 'large', hide: true, bubble: 'oval', rtl: false}));

test('单图单格 / 上下两格: the request no longer also says "2–6 格 / splash 一成"', () => {
  const sys = comicRequest({story: 'x', comic: {style: 'single'}})[0].content;
  assert.doesNotMatch(sys, /2 到 6 格/); assert.doesNotMatch(sys, /splash 不超过/); assert.match(sys, /页面形式/);
  assert.match(comicRequest({story: 'x', comic: {style: 'koma'}})[0].content, /2 到 6 格/);
});
test('额外要求 reaches the request', () => {
  assert.match(comicRequest({story: 'x', comic: {note: '多用特写'}})[0].content, /额外要求.*多用特写/);
  assert.equal(normalizeComic({note: 'a'.repeat(3000)}).note.length, 2000);
});
test('presets are lists of entries: save, edit, switch off, remove', () => {
  let c = normalizeComic({});
  const made = newPreset('我的分镜'); made.entries.length = 1; made.entries[0].title = '分镜要求'; made.entries[0].text = '多用特写'; delete made.replace;
  made.entries.push({id: 'e2', title: '前缀', enabled: true, to: 'tags', text: 'masterpiece, '}, {id: 'e3', title: '负面', enabled: true, to: 'negative', text: 'text'}, {id: 'e4', title: '关着', enabled: false, to: 'story', text: '不会发'});
  c = savePreset(c, made);
  assert.equal(c.preset, made.id); assert.equal(c.presets[0].entries.length, 4);
  const rules = comicRules(c).join('\n');
  assert.match(rules, /【分镜要求】\n多用特写/); assert.doesNotMatch(rules, /不会发/);
  assert.equal(comicTags(c).tags, 'masterpiece'); assert.match(comicTags(c).negative, /, text$/);
  const again = structuredClone(c.presets[0]); again.entries[0].enabled = false;
  c = savePreset(c, again); assert.equal(c.presets.length, 1); assert.doesNotMatch(comicRules(c).join(''), /多用特写/);
  c = removePreset(c, made.id); assert.deepEqual([c.presets.length, c.preset], [0, '']);
});
test('a preset file: out and back (new id), bare preset, wrong kind, empty', () => {
  const p = newPreset('导出'); p.entries.length = 1; p.entries[0].text = '写得紧凑';
  const back = readPresetFile(presetFile(p));
  assert.equal(back.name, '导出'); assert.notEqual(back.id, p.id); assert.equal(back.entries[0].text, '写得紧凑');
  assert.equal(JSON.parse(presetFile(p)).kind, 'comic');
  assert.equal(readPresetFile(JSON.stringify({name: 'x', entries: [{text: 'a'}]})).entries.length, 1);
  assert.throws(() => readPresetFile(JSON.stringify({format: 'st-iphonie-preset', kind: 'draw', preset: {entries: [{text: 'a'}]}})), /不是漫画预设/);
  assert.throws(() => readPresetFile('{"entries":[]}'), /没有预设的条目/);
  assert.throws(() => readPresetFile('nope'), /JSON/);
});
test('a preset in saved settings that is broken is cleaned up', () => {
  const c = normalizeComic({preset: 'a', presets: [{id: 'a', name: '', entries: [{text: 5}, {title: 't', to: 'zz', text: 'ok'}]}, {id: 'a', name: 'dup'}, null, {name: 'noid'}]});
  assert.equal(c.presets.length, 1); assert.equal(c.presets[0].name, '未命名'); assert.equal(c.preset, 'a');
  assert.deepEqual(c.presets[0].entries.map(e => [e.to, e.text]), [['story', ''], ['story', 'ok']]);
});

test('new options: unknown values drop, comic-own NovelAI parameters keep only given numbers/words, they reach tags and rules', async () => {
  const m = await import('../core/comic-settings.js');
  const c = m.normalizeComic({size: 'x', reading: 'y', direction: 'z', perPage: '9', pagesEach: '5', variety: 'q', nai: {steps: '28', scale: '', model: 'nai-diffusion-4-5-full', bad: 1, cfgRescale: 'abc'}});
  assert.equal(c.size, 'portrait'); assert.equal(c.reading, 'page'); assert.equal(c.direction, 'ltr'); assert.equal(c.perPage, ''); assert.equal(c.pagesEach, ''); assert.equal(c.variety, 'normal');
  assert.deepEqual(c.nai, {steps: 28, model: 'nai-diffusion-4-5-full'});
  assert.deepEqual(m.comicDrawParams(c, 'nai'), c.nai); assert.deepEqual(m.comicDrawParams(c, 'comfy'), {});
  assert.equal(m.comicSizeWord({size: 'follow'}), ''); assert.equal(m.comicSizeWord({size: 'landscape'}), '横');
  assert.match(m.comicTags({artist: 'artist:foo, '}).tags, /^artist:foo$/);
  assert.match(comicRequest({story: 'x', comic: {perPage: '4', variety: 'bold'}})[0].content, /每页 4 格[\s\S]*大胆|大胆[\s\S]*每页 4 格/);
  assert.doesNotMatch(comicRequest({story: 'x', comic: {style: 'single', perPage: '4'}})[0].content, /每页 4 格/);
});

test('默认分镜预设: the default entries make the request; a copy stands in for them; direction rtl reaches rules, tags, rects', async () => {
  const m = await import('../core/comic-settings.js'), k = await import('../core/comic.js');
  const base = k.comicRequest({story: 'x'})[0].content;
  for (const e of m.DEFAULT_COMIC_ENTRIES.filter(e => e.enabled && e.to === 'story' && !e.when)) assert.ok(base.includes(e.text.split('{')[0].slice(0, 12)), e.id);
  const mine = m.newPreset('改'); mine.entries.find(e => e.title === '镜头变化').text = '全部用特写'; 
  const c = m.savePreset({}, mine);
  const req = k.comicRequest({story: 'x', comic: c})[0].content;
  assert.match(req, /全部用特写/); assert.doesNotMatch(req, /远景、近景、特写交替/);
  const off = structuredClone(c.presets[0]); off.entries.forEach(e => { if (e.title === '页面版式') e.enabled = false; });
  assert.doesNotMatch(k.comicRequest({story: 'x', comic: m.savePreset(c, off)})[0].content, /splash/);
  const rtl = {direction: 'rtl'};
  assert.match(k.comicRequest({story: 'x', comic: rtl})[0].content, /从右往左/);
  assert.match(k.pageTags({kind: 'page', panels: [{scene: 'a'}, {scene: 'b'}]}, rtl), /right to left/);
  const l = k.panelRects(4, 100, 100), r = k.panelRects(4, 100, 100, 0.02, true);
  assert.ok(l[0].x < l[1].x && r[0].x > r[1].x); assert.ok(Math.abs(l[0].x - (100 - r[0].x - r[0].w)) < 1e-9);
});

test('默认分镜预设: the original four entries, switches kept in comic.defaultOn, copies keep the switches', async () => {
  const m = await import('../core/comic-settings.js'), k = await import('../core/comic.js');
  assert.deepEqual(m.DEFAULT_COMIC_ENTRIES.filter(e => e.at === 'core').map(e => e.title), ['页面版式', '画面（@panel）怎么写', '人物（@character）怎么写', '对白（Text:）怎么写', '镜头变化']);
  const list = m.setEntryOn(m.defaultEntries({}), 'variety', false);
  const c = m.normalizeComic({defaultOn: Object.fromEntries(list.map(e => [e.id, e.enabled]).concat([['nope', true]]))});
  assert.ok(!('nope' in c.defaultOn));
  assert.doesNotMatch(k.comicRequest({story: 'x', comic: c})[0].content, /远景、近景、特写交替/); assert.match(k.comicRequest({story: 'x', comic: {}})[0].content, /远景、近景、特写交替/);
  assert.equal(m.newPreset('x', c).entries.find(e => e.title === '镜头变化').enabled, false);
});

test('import: 酒馆预设 (prompts + prompt_order) and 世界书 (entries) become entries for the storyboard AI', async () => {
  const m = await import('../core/comic-settings.js');
  const st = {prompts: [{identifier: 'a', name: '甲', content: '写分镜甲', marker: false}, {identifier: 'chatHistory', name: 'Chat History', marker: true}, {identifier: 'b', name: '乙', content: '写分镜乙'}, {identifier: 'c', name: '空', content: ' '}],
    prompt_order: [{character_id: 100000, order: []}, {character_id: 100001, order: [{identifier: 'b', enabled: true}, {identifier: 'a', enabled: false}]}]};
  const p = m.readPresetFile(JSON.stringify(st), 'my-preset.json');
  assert.equal(p.name, 'my-preset'); assert.equal(p.replace, true);
  assert.ok(p.full && p.entries.some(e => e.from === 'format') && p.entries.some(e => e.from === 'open'));
  assert.deepEqual(p.entries.filter(e => !e.from).map(e => [e.title, e.enabled, e.to]), [['乙', true, 'story'], ['甲', false, 'story']]);
  const wb = {entries: {1: {uid: 1, comment: '总控', content: '规则一', disable: false, displayIndex: 2}, 0: {uid: 0, comment: '', key: ['ab', 'cd'], content: '规则二', disable: true, displayIndex: 1}}};
  const w = m.readPresetFile(JSON.stringify(wb), '书.json');
  assert.deepEqual(w.entries.filter(e => !e.from).map(e => [e.title, e.enabled]), [['ab、cd', false], ['总控', true]]);
  assert.throws(() => m.readPresetFile('{"prompts":[]}', 'x.json'), /没有可用的条目/);
  const own = m.readPresetFile(m.presetFile({id: 'q', name: 'n', entries: [{id: 'e1', title: 't', enabled: true, to: 'tags', text: 'x'}]}));
  assert.equal(own.entries[0].to, 'tags');
  const big = m.readPresetFile(JSON.stringify({prompts: Array.from({length: 108}, (_, i) => ({identifier: 'i' + i, name: 'n' + i, content: 'c'}))}), 'b.json');
  assert.equal(big.entries.filter(e => !e.from).length, 108);
});

test('per-page ranges, comic-only strip of negative words that undo the layout', async () => {
  const m = await import('../core/comic-settings.js'), k = await import('../core/comic.js');
  assert.equal(m.normalizeComic({perPage: '3-4'}).perPage, '3-4'); assert.equal(m.normalizeComic({perPage: '7-9'}).perPage, '');
  assert.match(comicRequest({story: 'x', comic: {perPage: '3-4'}})[0].content, /每页 3-4 格/);
  assert.equal(m.normalizeComic({stripNeg: false}).stripNeg, false); assert.equal(m.normalizeComic({}).stripNeg, true);
  assert.equal(k.stripComicNegative('lowres, 1.2::border::, Comic Panel, margins, bad hands'), 'lowres, bad hands');
  assert.equal(k.stripComicNegative('lowres, monochrome, screentone', {mono: true}), 'lowres'); assert.equal(k.stripComicNegative('lowres, monochrome'), 'lowres, monochrome');
  assert.equal(k.stripComicNegative('text, speech bubble'), 'text, speech bubble');
});

test('every built-in prompt is an entry: edits reach the request, imported presets keep the frame, options only fire when chosen', async () => {
  const m = await import('../core/comic-settings.js'), k = await import('../core/comic.js');
  const edited = m.normalizeComic({defaultText: {open: '你是 X。', nope: 'zz'}, defaultOn: {follow: false}});
  assert.ok(!('nope' in edited.defaultText));
  const req = k.comicRequest({story: 'x', comic: edited})[0].content;
  assert.ok(req.startsWith('你是 X。')); assert.doesNotMatch(req, /只画 <story> 里发生的事/);
  assert.doesNotMatch(k.comicRequest({story: 'x'})[0].content, /少年热血|额外要求|日漫/);
  assert.match(k.comicRequest({story: 'x', pages: 5})[0].content, /共 5 页，/); assert.doesNotMatch(k.comicRequest({story: 'x', pages: 5})[0].content, /每 400 字/);
  const imp = m.readPresetFile(JSON.stringify({entries: {0: {comment: '我的规则', content: '规则甲', disable: false}}}), 'w.json');
  const c = m.savePreset({}, imp), r2 = k.comicRequest({story: 'x', comic: c})[0].content;
  assert.ok(r2.startsWith('你是漫画分镜导演')); assert.match(r2, /规则甲/); assert.match(r2, /格式示例：/); assert.doesNotMatch(r2, /页面版式/);
  assert.ok(r2.indexOf('你是漫画分镜导演') < r2.indexOf('规则甲') && r2.indexOf('规则甲') < r2.indexOf('格式示例'));
  const full = m.savePreset({}, m.newPreset('f')); full.presets[0].entries = full.presets[0].entries.filter(e => e.from !== 'format');
  assert.doesNotMatch(k.comicRequest({story: 'x', comic: m.savePreset({}, full.presets[0])})[0].content, /格式示例：/);
  assert.match(m.comicTags({color: 'mono'}).tags, /screentone/); assert.equal(m.comicTags({}).tags, '');
});

test('分段协议: the reply is read into pages with one caption per person, the words and the panel places; macros run in order', async () => {
  const pg = await import('../core/comic-page.js');
  const reply = '<thinking>x</thinking><comic_plan>第1页</comic_plan><image>\n@page\nrating:general, 1boy, 1girl, comic page, 2 panels\n@panel P1\ntop half, wide shot, cafe\nText: 外面下雨了。\n@character C1\ngirl, black hair\nText: 「你来晚了。」\n@negative\nbeard\n@panel P2\nbottom half, close-up\n@character C2\nboy, brown hair\nText: （她还是老样子。）\n</image><image>\n@page\ncomic page\n@panel P1\nfull shot\n</image>';
  const pages = pg.readPages(reply);
  assert.equal(pages.length, 2); const p = pages[0];
  assert.deepEqual(p.chars, [{prompt: 'girl, black hair', negative: 'beard'}, {prompt: 'boy, brown hair', negative: ''}]);
  assert.deepEqual(p.panels.map(x => x.lines.map(l => [l.text, l.kind])), [[['你来晚了。', 'say'], ['外面下雨了。', 'narr']], [['她还是老样子。', 'think']]]);
  assert.deepEqual(p.boxes.map(b => [b.y, b.h]), [[0, .5], [.5, .5]]);
  assert.match(p.visual, /^rating:general, 1boy, 1girl, comic page, 2 panels, top half, wide shot, cafe/); assert.doesNotMatch(p.visual, /你来晚了|Text/);
  assert.equal(p.plan, '第1页'); assert.equal(pg.readPages(reply, {maxPages: 1}).length, 1);
  assert.throws(() => pg.readPages('{"pages":[]}'), /没有按格式/);
  assert.throws(() => pg.readPages('<image>\n@panel P1\nx\n</image>'), /@page|读不了/);
  const v = new Map();
  assert.equal(pg.runMacros('{{// n}}A{{setvar::N::6}}{{setvar::c::[X {{getvar::N}}]}}B{{getvar::c}}{{getvar::zz}}<%_ const n=1; _%>', v), 'AB[X 6]');
  const k = await import('../core/comic.js'), m = await import('../core/comic-settings.js');
  const wb = m.readPresetFile(JSON.stringify({entries: {0: {comment: 'a', content: '{{setvar::r::规则乙}}', disable: false, displayIndex: 1}, 1: {comment: 'b', content: '用：{{getvar::r}}', disable: false, displayIndex: 2}}}), 'w.json');
  assert.match(k.comicRequest({story: 'x', comic: m.savePreset({}, wb)})[0].content, /用：规则乙/);
});
test('a preset made for the first (JSON) writing is upgraded: its frame is the current one, its own entries stay', async () => {
  const m = await import('../core/comic-settings.js'), k = await import('../core/comic.js');
  const old = {presets: [{id: 'p1', name: 'x', replace: true, full: true, entries: [{id: 'a', title: 'o', enabled: true, to: 'story', text: '旧开场', from: 'open'}, {id: 'b', title: '我写的', enabled: true, to: 'story', text: '规则丙'}, {id: 'c', title: 'f', enabled: true, to: 'story', text: '输出 JSON', from: 'format'}]}], preset: 'p1'};
  const c = m.normalizeComic(old), req = k.comicRequest({story: 'x', comic: c})[0].content;
  assert.equal(c.presets[0].proto, 2); assert.doesNotMatch(req, /旧开场|输出 JSON/); assert.match(req, /规则丙/); assert.match(req, /<comic_plan>/);
  assert.deepEqual(m.normalizeComic(c), c);
});
