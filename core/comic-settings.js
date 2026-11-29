// 漫画设置: how a comic is made. One small object kept in the phone's settings (state.comic), read by the 漫画 App
// and by the 画成漫画 button in the chat. The defaults are exactly how the comic was made before there were settings.
// The options and their wording come from the 漫画台 preset and the 智库 extension, rewritten for this plugin's way of
// working (the text model writes a JSON storyboard, the 绘图 App draws, the plugin lays on the words).

export const COMIC_COLORS = [['full', '全彩'], ['mono', '黑白']];
export const COMIC_STYLES = [
  ['general', '通用', ''],
  ['koma', '经典四格', '分镜节奏：经典四格漫画的起承转结。每页尽量 4 格，大小接近，格与格的节奏是起、承、转、结。'],
  ['shonen', '少年热血', '分镜节奏：少年热血动作漫画。动作最强的一格给最大的画面（可用 splash 页）；多用特写、低角度、冲击构图；scene 里可用 motion lines, speed lines, emphasis lines 这类标签；动作与冲击力优先于背景。'],
  ['suspense', '悬疑推理', '分镜节奏：青年悬疑漫画。节奏凝重克制；多用眼神与微表情的特写（close-up, shaded face），穿插物证与细节的特写；制造屏息、压迫、时间被拉长的感觉。'],
  ['shoujo', '少女装饰', '分镜节奏：装饰系少女漫画。重情绪与服饰、发丝的细节，多用竖向的全身构图；scene 里可加 falling petals, sparkles, flowers 这类装饰标签；情绪最高的地方用整页大图。'],
  ['daily', '轻松日常', '分镜节奏：轻松日常漫画。规整、无压力的节奏，「铺垫、铺垫、反应落差」的松弛三拍；以角色的表情（facial acting）为视觉重心；背景简单。'],
  ['comedy', '喜剧日常', '分镜节奏：喜剧日常漫画。每页 4 到 6 格，对话密集，吐槽紧凑；每页有起承转结和明确的笑点；表情反差要大（正常脸与崩坏脸快速切换）；背景简洁或省略，视觉重心在人物表情与互动。'],
  ['single', '单图单格', '页面形式：每页只有 1 格，全部页都用 splash，每页只画一个最有表现力的瞬间；先后发生的几个瞬间要拆成不同的页，不要压进同一页。'],
  ['two', '上下两格', '页面形式：每页恰好 2 格，上下各一格、大小相同；每页都用 page，不用 splash。']
];
export const COMIC_LANGS = [['zh', '简体中文'], ['ja', '日文']];
export const COMIC_TEXT_SIZES = [['xsmall', '特小'], ['small', '小'], ['auto', '中'], ['large', '大']];
export const COMIC_SIZES = [['portrait', '竖'], ['landscape', '横'], ['square', '方'], ['follow', '跟绘图设置']];
export const COMIC_PAGES_EACH = ['', '1', '2', '3', '4', '6', '8', '12'];
export const COMIC_PER_PAGE = ['', '1-2', '3-4', '5-6', '1', '2', '3', '4', '5', '6'];
export const COMIC_VARIETY = [['normal', '不指定', ''],
  ['varied', '有变化', '分镜变化：各页的格数和格的大小要有变化，不要每页都排成同一个样子；特写、中景、全景交替。'],
  ['bold', '大胆', '分镜变化：大胆的分镜，景别反差大，该用大画面的地方就用大画面（高潮用 splash 整页），小格用来加快节奏。'],
  ['art', '艺术感', '分镜变化：有艺术感的分镜，重视构图与留白，镜头角度与取景不落俗套（仰视、俯视、框中框、局部特写），画面之间用意象衔接。'],
  ['tidy', '规整', '分镜变化：规整的分镜，每页格数相近，格的大小接近，节奏平稳，镜头变化克制。']];
export const COMIC_DIRECTIONS = [['ltr', '从左往右'], ['rtl', '从右往左（日漫）']];
export const COMIC_READING = [['page', '翻页（书架）'], ['book', '翻书'], ['flow', '卡片堆'], ['scroll', '上下滑']];
// NovelAI parameters a comic may keep of its own ('' = what the 绘图 App has); read from core/novelai.js when used.
export const COMIC_NAI_KEYS = ['model', 'steps', 'scale', 'cfgRescale', 'sampler', 'schedule'];
export const COMIC_BUBBLES = [['round', '圆角框'], ['oval', '椭圆'], ['box', '方框']];
export const COMIC_GUTTERS = [['none', '不指定'], ['white', '白边'], ['black', '黑线无白边'], ['bleed', '无边全出血']];


export const defaultComic = () => ({color: 'full', style: 'general', lang: 'zh', textSize: 'auto', textHide: false, bubble: 'round', gutter: 'none', size: 'portrait', artist: '', nai: {}, pagesEach: '', perPage: '', variety: 'normal', direction: 'ltr', reading: 'page', defaultOn: {}, defaultText: {}, drawStyle: '', stripNeg: true, note: '', preset: '', presets: [], textModel: ''});
const pick = (list, value, fallback) => list.some(([k]) => k === value) ? value : fallback;
export const COMIC_NOTE_MAX = 2000;
// 漫画预设: like the 绘图预设, a named list of entries, each one switched on or off and edited as text. Where an entry goes:
// to the text model that writes the storyboard, or to the 绘图 App with every page (before the page's tags / in its negative).
export const COMIC_ENTRY_TO = [['story', '告诉写分镜的 AI'], ['tags', '加到每页画图提示词前'], ['negative', '加到每页的负面词']];
export const COMIC_PRESET_MAX = 30, COMIC_ENTRY_MAX = 150, COMIC_ENTRY_TEXT = 20000;
const newId = () => 'cp-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
function normalizeEntries(list) {
  const ids = new Set();
  return (Array.isArray(list) ? list : []).filter(e => e && typeof e === 'object').slice(0, COMIC_ENTRY_MAX).map(e => {
    let id = typeof e.id === 'string' && /^[\w-]{1,64}$/.test(e.id) && !ids.has(e.id) ? e.id : newId() + ids.size;
    ids.add(id);
    return {id, title: String(e.title ?? '').slice(0, 80), enabled: e.enabled !== false, to: pick(COMIC_ENTRY_TO, e.to, 'story'), text: typeof e.text === 'string' ? e.text.slice(0, COMIC_ENTRY_TEXT) : '', desc: String(e.desc ?? '').slice(0, 120), ...(e.skipFixed === true ? {skipFixed: true} : {}), ...(typeof e.when === 'string' && /^[\w:-]{1,40}$/.test(e.when) ? {when: e.when} : {}), ...(e.plain === true ? {plain: true} : {}), ...(typeof e.from === 'string' && /^[\w-]{1,64}$/.test(e.from) ? {from: e.from} : {})};
  });
}
/** Only the numbers and words that are given; '' / missing means the 绘图 App's own. */
function naiOf(value) {
  const v = value && typeof value === 'object' ? value : {}, out = {};
  for (const k of COMIC_NAI_KEYS) {
    const x = v[k];
    if (x === undefined || x === null || x === '') continue;
    if (['steps', 'scale', 'cfgRescale'].includes(k)) { const n = Number(x); if (Number.isFinite(n)) out[k] = n; } else if (typeof x === 'string') out[k] = x.slice(0, 60);
  }
  return out;
}
/** A stand-in preset made for the first (JSON) storyboard writing has the app's old frame entries in it: they are replaced by the current ones. */
function upgradePreset(p) {
  if (!p.replace || p.proto === 2) return p;
  const base = DEFAULT_COMIC_ENTRIES.filter(e => e.at !== 'core').map(({at, ...e}) => ({...e, from: e.id, _at: at}));
  const own = p.entries.filter(e => !e.from), copied = p.entries.some(e => e.from);
  const all = DEFAULT_COMIC_ENTRIES.map(({at, ...e}) => ({...e, from: e.id}));
  return {...p, full: true, proto: 2, entries: normalizeEntries(copied ? [...all, ...own] : [...base.filter(e => e._at === 'head'), ...own, ...base.filter(e => e._at === 'tail')])};
}
export function normalizeComic(value) {
  const v = value && typeof value === 'object' ? value : {}, base = defaultComic(), seen = new Set();
  const presets = (Array.isArray(v.presets) ? v.presets : []).filter(p => p && typeof p === 'object' && typeof p.id === 'string' && p.id && !seen.has(p.id) && seen.add(p.id))
    .slice(0, COMIC_PRESET_MAX).map(p => upgradePreset({id: p.id, name: String(p.name ?? '').trim().slice(0, 60) || '未命名', entries: normalizeEntries(p.entries), ...(p.replace === true ? {replace: true} : {}), ...(p.full === true ? {full: true} : {}), ...(p.proto === 2 ? {proto: 2} : {})}));
  return {
    color: pick(COMIC_COLORS, v.color, base.color), style: pick(COMIC_STYLES, v.style, base.style), lang: pick(COMIC_LANGS, v.lang, base.lang),
    textSize: pick(COMIC_TEXT_SIZES, v.textSize, base.textSize), textHide: v.textHide === true, bubble: pick(COMIC_BUBBLES, v.bubble, base.bubble), gutter: pick(COMIC_GUTTERS, v.gutter, base.gutter),
    size: pick(COMIC_SIZES, v.size, base.size), artist: typeof v.artist === 'string' ? v.artist.slice(0, 500) : '', nai: naiOf(v.nai),
    pagesEach: COMIC_PAGES_EACH.includes(String(v.pagesEach ?? '')) ? String(v.pagesEach ?? '') : '', perPage: COMIC_PER_PAGE.includes(String(v.perPage ?? '')) ? String(v.perPage ?? '') : '',
    variety: pick(COMIC_VARIETY, v.variety, base.variety), direction: pick(COMIC_DIRECTIONS, v.direction, base.direction), reading: pick(COMIC_READING, v.reading, base.reading),
    defaultText: Object.fromEntries(Object.entries(v.defaultText && typeof v.defaultText === 'object' ? v.defaultText : {}).filter(([k, x]) => DEFAULT_COMIC_ENTRIES.some(e => e.id === k) && typeof x === 'string').map(([k, x]) => [k, x.slice(0, COMIC_ENTRY_TEXT)])),
    defaultOn: Object.fromEntries(Object.entries(v.defaultOn && typeof v.defaultOn === 'object' ? v.defaultOn : {}).filter(([k, x]) => DEFAULT_COMIC_ENTRIES.some(e => e.id === k) && typeof x === 'boolean')),
    drawStyle: typeof v.drawStyle === 'string' ? v.drawStyle.slice(0, 80) : '', stripNeg: v.stripNeg !== false,
    note: typeof v.note === 'string' ? v.note.slice(0, COMIC_NOTE_MAX) : '', preset: presets.some(p => p.id === v.preset) ? v.preset : '', presets,
    // 文字模型 for 写分镜: '' = the one in 引擎 → 文字模型, 'tavern', or the id of a custom connection kept there
    textModel: typeof v.textModel === 'string' && /^[\w-]{1,64}$/.test(v.textModel) ? v.textModel : ''
  };
}
/** The preset in use, or null. */
export const activePreset = comic => { const c = normalizeComic(comic); return c.presets.find(p => p.id === c.preset) || null; };
// 默认分镜预设: every word the app says to the storyboard AI and to the drawing App, as entries that can be switched and edited here.
// at: head / core / tail = where it stands in the request. when: only sent for that setting (count, auto, perPage, mono, rtl, note,
// style:<id>, variety:<id>, gutter:<id>); empty = always. plain: no 【title】 in front. skipFixed: left out when the 分镜风格 fixes the panels per page.
// Filled in when the request is made: {count} {len} {guess} {splash} {lang} {perPage} {note}.
const E = (id, title, desc, at, text, more = {}) => ({id, title, desc, to: 'story', enabled: true, at, plain: true, text, ...more});
export const DEFAULT_COMIC_ENTRIES = Object.freeze([
  E('open', '开场', '告诉 AI 它是谁、只输出 JSON', 'head', '你是漫画分镜师。把用户给的一段故事改成漫画分镜，只输出一个 JSON，不要任何别的文字，不要代码块。'),
  E('pages-set', '页数（填了页数时）', '你在表单里填了页数才发', 'head', '共 {count} 页。', {when: 'count'}),
  E('pages-auto', '页数（页数留空时）', '页数留空才发', 'head', '页数由你按故事的长短定：故事短就少画，长就多画，最少 1 页，最多 12 页。', {when: 'auto'}),
  {id: 'layout', plain: true, title: '页面版式', desc: '一页分几格，什么时候用整页大图', to: 'story', enabled: true, at: 'core', plain: true, skipFixed: true, text: '每页有 kind：「page」= 一页里有 2 到 6 格（panels 里写几格）；「splash」= 高潮页，整页只有一格大图（panels 里只写 1 格）。\n像真的漫画那样：平常的内容用 page，最有冲击或最动情的地方才用 splash，{splash}。'},
  {id: 'scene', plain: true, title: '画面（scene）怎么写', desc: '给画图模型的英文标签', to: 'story', enabled: true, at: 'core', text: '每格有：scene（给画图模型的英文标签，逗号分隔，写构图、动作、表情、场景、光线；不要写人物外貌，不要写台词，不要写文字）；'},
  {id: 'who', plain: true, title: '人物（who）怎么写', desc: '每格出现的人物，名字从「可用人物」里选', to: 'story', enabled: true, at: 'core', text: 'who（这一格出现的人物名字数组，名字必须从下面「可用人物」里选；没有人就写空数组）；'},
  {id: 'lines', plain: true, title: '台词（lines）怎么写', desc: '每格最多 3 句，分说话/心里话/旁白', to: 'story', enabled: true, at: 'core', text: 'lines（这一格的台词数组，最多 3 句；每句 {who, text, kind}，kind 是 say（说话）、think（心里话）、narr（旁白）之一；text 用{lang}，短，不超过 24 个字；旁白的 who 写「旁白」）。'},
  {id: 'variety', plain: true, title: '镜头变化', desc: '远近交替，不要一个镜头到底', to: 'story', enabled: true, at: 'core', plain: true, text: '格子要有变化：远景、近景、特写交替，不要每格都是同一个镜头。'},
  ...COMIC_STYLES.filter(x => x[2]).map(([k, l, t]) => E('o-style-' + k, '分镜风格 · ' + l, `选了分镜风格「${l}」才发`, 'head', t, {when: 'style:' + k})),
  ...COMIC_VARIETY.filter(x => x[2]).map(([k, l, t]) => E('o-variety-' + k, '分镜变化 · ' + l, `选了分镜变化「${l}」才发`, 'head', t, {when: 'variety:' + k})),
  E('o-perpage', '每页几格', '选了每页几格才发', 'head', '每页 {perPage} 格（高潮的 splash 整页除外）。', {when: 'perPage'}),
  E('o-mono', '黑白漫画（告诉分镜 AI）', '色彩选了黑白才发', 'head', '黑白漫画：scene 里只用灰阶明暗，不写任何颜色词（blue、red、brown 等一律不写）；写光源方向、明暗对比和网点（screentone）。', {when: 'mono'}),
  E('o-gutter-white', '页面留白 · 白边', '选了白边才发', 'head', '页面留白：Every panel sits inside an even white margin.', {when: 'gutter:white'}),
  E('o-gutter-black', '页面留白 · 黑线无白边', '选了黑线无白边才发', 'head', '页面留白：The panels touch each other and are separated only by thick black lines.', {when: 'gutter:black'}),
  E('o-gutter-bleed', '页面留白 · 无边全出血', '选了无边全出血才发', 'head', '页面留白：Every panel extends to the edges of the page with no margin.', {when: 'gutter:bleed'}),
  E('o-note', '额外要求', '你在额外要求里写了才发', 'head', '额外要求（来自用户，照着做）：{note}', {when: 'note'}),
  E('o-rtl', '日漫（从右往左读）', '阅读方向选了从右往左才发', 'head', '日漫（从右往左读）：每页格子的先后顺序是从右上到左下，同一行里右边的格在前；scene 里人物的视线、动作和镜头的方向也按从右往左的阅读顺序安排。', {when: 'rtl'}),
  E('format', '输出格式', 'JSON 的样子，改了可能读不出来', 'tail', '输出格式：{"title":"漫画标题","pages":[{"kind":"page","panels":[{"scene":"...","who":["名字"],"lines":[{"who":"名字","text":"...","kind":"say"}]}]}]}'),
  E('t-mono', '黑白（加到画图提示词前）', '色彩选了黑白才加', 'head', 'monochrome, greyscale, screentone', {to: 'tags', when: 'mono'}),
  E('t-gutter-white', '白边（加到画图提示词前）', '选了白边才加', 'head', 'white border', {to: 'tags', when: 'gutter:white'}),
  E('t-gutter-black', '黑线无白边（加到画图提示词前）', '选了黑线无白边才加', 'head', 'black border, thick black panel borders, no white margin', {to: 'tags', when: 'gutter:black'}),
  E('t-gutter-bleed', '无边全出血（加到画图提示词前）', '选了无边全出血才加', 'head', 'full bleed, no border', {to: 'tags', when: 'gutter:bleed'}),
  E('n-base', '每页的负面词', '画每一页时都加进负面提示词', 'head', 'text, speech bubble, english text, chinese text, watermark', {to: 'negative'}),
  E('n-mono', '黑白的负面词', '色彩选了黑白才加', 'head', 'color, colorful', {to: 'negative', when: 'mono'})
]);

/** The default entries as they are now: the person's edits (comic.defaultOn, comic.defaultText) over the built-in ones. */
export const defaultEntries = comic => { const c = normalizeComic(comic); return DEFAULT_COMIC_ENTRIES.map(e => ({...e, enabled: e.id in c.defaultOn ? c.defaultOn[e.id] : e.enabled, text: e.id in c.defaultText ? c.defaultText[e.id] : e.text})); };
/** Turn entry `id` of `list` on or off. Returns the new list. */
export const setEntryOn = (list, id, on) => list.map(e => e.id === id ? {...e, enabled: on} : e);
/** A new preset: a copy of the whole 默认分镜预设 to change. It stands in for it (replace), as a 绘图预设 does; full: nothing is added back. */
export const newPreset = (name = '我的分镜预设', comic = null) => ({id: newId(), name, replace: true, full: true, proto: 2, entries: defaultEntries(comic).map((e, i) => { const {at, ...rest} = e; return {...rest, from: e.id, id: newId() + i}; })});
/** Does `e` apply for these settings? ctx: {count} the pages asked for (0 = the model decides). */
export function entryFires(e, comic, ctx = {}) {
  const c = normalizeComic(comic), w = e.when || '', fixed = fixedPanels(c);
  if (!w) return true;
  if (w === 'count') return ctx.count > 0;
  if (w === 'auto') return !(ctx.count > 0);
  if (w === 'perPage') return !!c.perPage && !fixed;
  if (w === 'mono') return c.color === 'mono';
  if (w === 'color') return c.color !== 'mono';
  if (w === 'rtl') return c.direction === 'rtl';
  if (w === 'note') return !!c.note.trim();
  if (w.startsWith('style:')) return c.style === w.slice(6);
  if (w.startsWith('variety:')) return c.variety === w.slice(8) && !fixed;
  if (w.startsWith('gutter:')) return c.gutter === w.slice(7);
  return true;
}
/** All the entries in force: the default ones (edited), or the preset's when it stands in for them (with the default frame and
 * option entries it does not have added back, unless it is a full copy). */
export function effectiveEntries(comic) {
  const c = normalizeComic(comic), p = activePreset(c), defs = defaultEntries(c);
  if (!p?.replace) return defs;
  if (p.full) return p.entries;
  const have = new Set(p.entries.map(e => e.from || e.id)), base = defs.filter(e => e.at !== 'core' && !have.has(e.id));
  return [...base.filter(e => e.at === 'head'), ...p.entries, ...base.filter(e => e.at === 'tail')];
}
/** The entries that tell the text model how to write the storyboard, in order. */
export const storyEntries = (comic, ctx = {}) => effectiveEntries(comic).filter(e => e.enabled && e.to === 'story' && e.text.trim() && entryFires(e, comic, ctx));
/** The preset saved (a new one is added, one with the same id is replaced) and made the one in use. Throws when there is no room. */
export function savePreset(comic, preset, use = true) {
  const c = normalizeComic(comic), p = normalizeComic({presets: [preset]}).presets[0];
  if (!p) throw Error('这个预设存不了');
  const at = c.presets.findIndex(x => x.id === p.id);
  if (at < 0 && c.presets.length >= COMIC_PRESET_MAX) throw Error('最多存 ' + COMIC_PRESET_MAX + ' 个预设');
  return normalizeComic({...c, preset: use ? p.id : c.preset, presets: at < 0 ? [...c.presets, p] : c.presets.map((x, i) => i === at ? p : x)});
}
export const removePreset = (comic, id) => { const c = normalizeComic(comic); return normalizeComic({...c, preset: c.preset === id ? '' : c.preset, presets: c.presets.filter(p => p.id !== id)}); };
/** One preset as a file (the same file shape as the other presets: format st-iphonie-preset, kind comic). */
export const presetFile = preset => JSON.stringify({format: 'st-iphonie-preset', version: 1, kind: 'comic', preset: (({id, ...rest}) => rest)(normalizeComic({presets: [preset]}).presets[0])}, null, 2);
/** A preset file read back. Three kinds: the plugin's own (format st-iphonie-preset, or a bare preset), a SillyTavern chat-completion
 * preset (`prompts` + `prompt_order`), a SillyTavern worldbook (`entries`). It has no id, so saving makes it a new one.
 * The two SillyTavern kinds become entries that tell the storyboard AI (to: story), and stand in for the default entries. */
export function readPresetFile(text, fileName = '') {
  let data; try { data = JSON.parse(String(text).replace(/^\uFEFF/, '')); } catch { throw Error('这个文件不是预设（不是有效的 JSON）'); }
  const base = String(fileName || '').replace(/\.[^.]*$/, '').trim(), name = n => String(n || '').trim().slice(0, 60) || base.slice(0, 60) || '导入的预设';
  if (data && typeof data === 'object' && Array.isArray(data.prompts)) {
    // which prompts are on lives in prompt_order (the list of character_id 100001 is the preset's own; else the last one)
    const orders = Array.isArray(data.prompt_order) ? data.prompt_order : [], order = (orders.find(o => o?.character_id === 100001) || orders[orders.length - 1])?.order;
    const on = new Map(Array.isArray(order) ? order.filter(o => o && typeof o.identifier === 'string').map(o => [o.identifier, o.enabled !== false]) : []);
    const list = data.prompts.filter(x => x && typeof x === 'object' && !x.marker && typeof x.content === 'string' && x.content.trim())
      .map(x => ({title: x.name, text: x.content, enabled: on.size ? on.get(x.identifier) === true : x.enabled !== false, at: [...on.keys()].indexOf(x.identifier)}))
      .map((x, i) => ({...x, at: x.at < 0 ? 1e6 + i : x.at})).sort((x, y) => x.at - y.at);
    return fromSources(list, name(data.name), '酒馆预设');
  }
  if (data && typeof data === 'object' && data.entries && typeof data.entries === 'object' && !Array.isArray(data.entries) && !data.format) {
    const list = Object.values(data.entries).filter(x => x && typeof x === 'object' && typeof x.content === 'string' && x.content.trim())
      .sort((x, y) => (Number(x.displayIndex) || 0) - (Number(y.displayIndex) || 0))
      .map(x => ({title: x.comment || (Array.isArray(x.key) ? x.key.join('、') : ''), text: x.content, enabled: x.disable !== true}));
    return fromSources(list, name(data.name), '世界书');
  }
  const wrapped = data?.format === 'st-iphonie-preset', preset = wrapped ? data.preset : data;
  if (wrapped && data.kind !== 'comic') throw Error('这是「' + (data.kind || '别的') + '」预设，不是漫画预设');
  if (!preset || typeof preset !== 'object' || !Array.isArray(preset.entries)) throw Error('文件里没有预设的条目（认得：本插件导出的漫画预设、酒馆预设、世界书）');
  const entries = normalizeEntries(preset.entries.filter(e => e && typeof e.text === 'string'));
  if (!entries.length) throw Error('文件里没有预设的条目');
  return {id: newId(), name: name(preset.name), entries};
}
function fromSources(list, name, what) {
  if (!list.length) throw Error('这份' + what + '里没有可用的条目');
  const mine = list.map(x => ({title: String(x.title || '').trim() || '未命名条目', text: x.text, enabled: x.enabled, to: 'story'}));
  // The app's own frame and option entries are put in the list (in front of and behind the imported ones) so every one of them can be
  // seen and switched off here; nothing is added behind the person's back. The four writing entries are the ones the import replaces.
  // Entries written for the section protocol (<image> blocks) bring their own opening and format: the app's JSON ones are left out.
  const protocol = list.some(x => /<image\b/i.test(x.text)), base = DEFAULT_COMIC_ENTRIES.filter(e => e.at !== 'core' && !(protocol && ['open', 'format'].includes(e.id))).map(e => { const {at, ...rest} = e; return {...rest, from: e.id, _at: at}; });
  const entries = normalizeEntries([...base.filter(e => e._at === 'head'), ...mine, ...base.filter(e => e._at === 'tail')]);
  return {id: newId(), name, replace: true, full: true, proto: 2, entries, imported: {what, total: list.length, kept: mine.length}};
}
const entryTexts = (comic, to) => { const c = normalizeComic(comic), p = activePreset(c); return [...effectiveEntries(c), ...(p && !p.replace ? p.entries : [])].filter(e => e.enabled && e.to === to && e.text.trim() && entryFires(e, c)); };

/** Panels per page when the style fixes it (单图单格 → 1, 上下两格 → 2), else 0. */
export const fixedPanels = comic => ({single: 1, two: 2}[normalizeComic(comic).style] || 0);
/** The lines an old-style preset (one that adds to the default, not replaces it) puts on top. */
export function comicRules(comic) {
  const c = normalizeComic(comic), rules = [];
  if (activePreset(c) && !activePreset(c).replace) for (const e of activePreset(c).entries.filter(e => e.enabled && e.to === 'story' && e.text.trim())) rules.push(e.title.trim() ? '【' + e.title.trim() + '】\n' + e.text.trim() : e.text.trim());
  return rules;
}
/** What the 绘图 App is told on top of a page's tags: [before, negative]. */
export function comicTags(comic) {
  const c = normalizeComic(comic), clean = e => e.text.trim().replace(/[\s,，]+$/, '');
  const tags = [c.artist.trim().replace(/[\s,，]+$/, ''), ...entryTexts(c, 'tags').map(clean)].filter(Boolean);
  return {tags: tags.join(', '), negative: entryTexts(c, 'negative').map(clean).filter(Boolean).join(', ')};
}
/** What the words laid on a page look like: the font is the page's width divided by this. */
export const TEXT_DIVISOR = {xsmall: 52, small: 42, auto: 34, large: 28};
export const canvasOptions = comic => { const c = normalizeComic(comic); return {textSize: c.textSize, hide: c.textHide, bubble: c.bubble, rtl: c.direction === 'rtl'}; };
/** The drawing parameters this comic sets itself, over the 绘图 App's: only for NovelAI (the other engines are left as they are). */
export const comicDrawParams = (comic, engine) => engine === 'nai' ? normalizeComic(comic).nai : {};
/** 竖 / 横 / 方 for sizeFor; '' = the 绘图 App's own size. */
export const comicSizeWord = comic => ({portrait: '竖', landscape: '横', square: '方', follow: ''}[normalizeComic(comic).size]);
