// 分部位外貌 / 服装档案 + 构图宏 (ported in idea from ST-DrawAssistant 1.7.0: the part list, the macros and the
// $名称-宏-状态$ way of writing are its; the code is this plugin's own).
//
// A role may keep its look in parts (role.appearanceParts: {hair: '…', breasts: 'medium_breasts|[exposed]cleavage|[nude]nipples'})
// and its clothes as named sets (role.outfitSets: [{id, name, parts: {top: '…', bottom: '…|[disheveled]skirt_lift'}}]).
// The picture planner then writes $林澄-upper-exposed$ or $常服-full-intact$ in a person's tags and the phone puts in
// the parts that macro names, in the state it names. A role with no parts is drawn as before (the whole 外貌 tag).
//
// A part is written 「通用 tags|[状态]tags|[状态]tags」: the common tags always go in, the state's tags when that state is asked.

export const CHAR_STATES = Object.freeze(['covered', 'exposed', 'nude']);
export const OUTFIT_STATES = Object.freeze(['intact', 'disheveled']);
export const CHAR_STATE_NOTES = Object.freeze({covered: '遮蔽（不含服装，隐私部位不展开）', exposed: '局部露出', nude: '全裸无遮挡'});
export const OUTFIT_STATE_NOTES = Object.freeze({intact: '穿戴完整', disheveled: '凌乱/敞开/半褪'});

/** [key, 中文名, 提示]: in the order the tags are put out. */
export const CHAR_PARTS = Object.freeze([
  ['appearance', '外貌与体型', '体型、肤色、种族，如 fair_skin, slender'],
  ['hair', '发型与发色', '如 blonde_hair, long_hair, twintails'],
  ['face', '面部五官', '瞳色、眼型、泪痣，如 blue_eyes, mole_under_eye'],
  ['features', '特殊特征', '兽耳、尾巴、翅膀、角，如 cat_ears, cat_tail'],
  ['accessories', '常驻配饰', '不随换装取下的，如 glasses, choker'],
  ['neck_shoulders', '颈肩与锁骨', '如 collarbone, bare_shoulders'],
  ['breasts', '胸部', '如 medium_breasts|[exposed]cleavage|[nude]nipples'],
  ['upper_back', '背部', '如 |[exposed]bare_back'],
  ['abdomen', '腰腹与肚脐', '如 narrow_waist, navel'],
  ['arms', '手臂', '如 slender_arms'],
  ['hands', '手部', '如 slender_fingers, pink_nails'],
  ['hips', '臀部', '如 wide_hips'],
  ['genitals', '生殖器', '一般写在 [exposed] 或 [nude] 层'],
  ['anus', '肛门/后庭', '一般写在 [exposed] 或 [nude] 层'],
  ['legs', '腿部', '如 slender_legs, thick_thighs'],
  ['feet', '足部', '如 barefoot, toes']
]);
export const OUTFIT_PARTS = Object.freeze([
  ['style', '整体风格', '套装主题与主配色，如 school_uniform'],
  ['headwear', '头饰', '如 white_headband, beret'],
  ['outerwear', '外套', '如 black_cardigan|[disheveled]open_cardigan'],
  ['top', '上衣/连体衣', '连体服时下装留空'],
  ['bottom', '下装', '如 pleated_skirt|[disheveled]skirt_lift'],
  ['bra', '文胸', '如 white_bra|[disheveled]bra_pulled_down'],
  ['panties', '内裤', '如 white_panties'],
  ['legwear', '袜子/腿饰', '如 black_thighhighs'],
  ['shoes', '鞋', '如 loafers'],
  ['accessories', '配饰', '如 red_ribbon, necklace']
]);

const BASIC = ['appearance', 'hair', 'face', 'features', 'accessories'];
export const CHAR_MACROS = Object.freeze({
  closeup: ['头部与面部特写', BASIC],
  upper: ['上半身', [...BASIC, 'neck_shoulders', 'breasts', 'abdomen', 'arms', 'hands']],
  cowboy: ['膝上七分身', [...BASIC, 'neck_shoulders', 'breasts', 'abdomen', 'arms', 'hands', 'hips', 'genitals', 'legs']],
  full: ['全身', [...BASIC, 'neck_shoulders', 'breasts', 'abdomen', 'arms', 'hands', 'hips', 'genitals', 'anus', 'legs', 'feet']],
  back: ['背影', ['appearance', 'hair', 'features', 'accessories', 'neck_shoulders', 'upper_back', 'arms', 'hands', 'hips', 'anus', 'legs', 'feet']],
  lower: ['腰胯以下', ['hips', 'genitals', 'anus', 'legs', 'feet']],
  foot: ['足部与下肢', ['legs', 'feet']],
  bust: ['胸部特写', ['neck_shoulders', 'breasts']],
  crotch: ['胯部局部', ['abdomen', 'hips', 'genitals', 'anus']]
});
export const OUTFIT_MACROS = Object.freeze({
  closeup: ['头部特写', ['headwear', 'top', 'accessories']],
  upper: ['上半身', ['style', 'headwear', 'outerwear', 'top', 'accessories']],
  cowboy: ['膝上七分身', ['style', 'headwear', 'outerwear', 'top', 'bottom', 'accessories']],
  full: ['全身', ['style', 'headwear', 'outerwear', 'top', 'bottom', 'legwear', 'shoes', 'accessories']],
  undressed: ['脱到内衣', ['style', 'headwear', 'outerwear', 'top', 'bottom', 'bra', 'panties', 'legwear', 'shoes', 'accessories']],
  indoor: ['居家', ['style', 'headwear', 'top', 'bottom', 'legwear', 'accessories']],
  lower: ['下半身', ['bottom', 'legwear', 'shoes']],
  foot: ['足部', ['legwear', 'shoes']],
  lingerie: ['内衣', ['bra', 'panties', 'legwear']]
});

export const LIMITS = Object.freeze({part: 800, sets: 12, setName: 40});
const CHAR_KEYS = new Set(CHAR_PARTS.map(p => p[0])), OUTFIT_KEYS = new Set(OUTFIT_PARTS.map(p => p[0]));
const oneLine = (text, max) => String(text ?? '').replace(/[\r\n]+/g, ' ').replace(/[$]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);

/** {key: text} with only the known parts that hold something; null-ish gives {}. */
export function cleanParts(value, keys = CHAR_KEYS) {
  const out = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return out;
  for (const [key, text] of Object.entries(value)) {
    if (!keys.has(key)) continue;
    const clean = String(text ?? '').replace(/\r?\n+/g, ', ').replace(/[$]/g, '').trim().slice(0, LIMITS.part);
    if (clean) out[key] = clean;
  }
  return out;
}
export const cleanCharParts = value => cleanParts(value, CHAR_KEYS);
/** [{id, name, parts}] — names are what the $…$ macro calls them, so no $ - or line breaks in them. */
export function cleanOutfitSets(value) {
  const out = [], seen = new Set();
  for (const raw of Array.isArray(value) ? value : []) {
    const name = oneLine(raw?.name, LIMITS.setName).replace(/-/g, '_'), key = name.toLowerCase();
    const parts = cleanParts(raw?.parts, OUTFIT_KEYS);
    if (!name || seen.has(key) || !Object.keys(parts).length) continue;
    seen.add(key);
    out.push({id: String(raw?.id || '').slice(0, 64) || 'set-' + out.length + '-' + key.slice(0, 12), name, parts});
    if (out.length >= LIMITS.sets) break;
  }
  return out;
}

/** Splits at commas outside () [] {} <> and outside a NovelAI 权重::…:: pair (weights hold commas). */
export function splitTags(text) {
  const out = [];
  let depth = 0, weight = false, cur = '';
  const src = String(text || '');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (ch === ':' && src[i + 1] === ':') { weight = !weight; cur += '::'; i++; continue; }
    if ('([{<'.includes(ch)) depth++;
    else if (')]}>'.includes(ch)) depth = Math.max(0, depth - 1);
    if ((ch === ',' || ch === '，' || ch === '、' || ch === '\n') && !depth && !weight) { if (cur.trim()) out.push(cur.trim()); cur = ''; continue; }
    cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
/** Tags from several texts, first one kept (case does not count). */
export function joinTags(...texts) {
  const seen = new Set(), out = [];
  for (const tag of texts.flatMap(splitTags)) { const key = tag.toLowerCase(); if (!seen.has(key)) { seen.add(key); out.push(tag); } }
  return out.join(', ');
}

const STATES = new Set([...CHAR_STATES, ...OUTFIT_STATES]);
/** 「通用|[状态]tags|…」: {common, states}. Pipes inside brackets or weights stay part of the tags. */
export function layered(raw) {
  const segments = [];
  let depth = 0, weight = false, cur = '';
  const src = String(raw || '');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (ch === ':' && src[i + 1] === ':') { weight = !weight; cur += '::'; i++; continue; }
    // A 「[状态]」 at the start of a segment is a marker, not a bracket that stays open.
    if (ch === '[' && !cur.trim() && STATES.has(src.slice(i + 1, Math.max(i + 1, src.indexOf(']', i))).toLowerCase())) { cur += ch; continue; }
    if ('([{<'.includes(ch)) depth++;
    else if (')]}>'.includes(ch)) depth = Math.max(0, depth - 1);
    if ((ch === '|' || ch === '｜') && !depth && !weight) { segments.push(cur); cur = ''; continue; }
    cur += ch;
  }
  segments.push(cur);
  const common = [], states = {};
  for (const seg of segments.map(s => s.trim()).filter(Boolean)) {
    const m = seg.match(/^\[([a-z]+)\]\s*[:：]?\s*([\s\S]*)$/i);
    if (m && STATES.has(m[1].toLowerCase())) { const key = m[1].toLowerCase(); states[key] = joinTags(states[key] || '', m[2]); }
    else common.push(seg);
  }
  return {common: joinTags(...common), states};
}
/** What one part gives in a state: its common tags, plus that state's when asked. */
export function partTags(raw, state = '') {
  const l = layered(raw);
  return joinTags(l.common, state ? l.states[String(state).toLowerCase()] || '' : '');
}

function expand(parts, defs, macros, macro, state) {
  const rule = macros[macro];
  if (!rule) return '';
  const wanted = new Set(rule[1]);
  return joinTags(...defs.filter(([key]) => wanted.has(key)).map(([key]) => partTags(parts?.[key], state)));
}
/** The tags of a character macro (closeup, upper, …) in a state (covered, exposed, nude, or none). */
export const expandCharacter = (parts, macro, state = '') => expand(parts, CHAR_PARTS, CHAR_MACROS, String(macro).toLowerCase(), state);
export const expandOutfit = (parts, macro, state = '') => expand(parts, OUTFIT_PARTS, OUTFIT_MACROS, String(macro).toLowerCase(), state);

/** Everything a macro may name: roles' own looks and the 服装档案 of every role. */
export function macroEntries(roles) {
  const out = [];
  for (const role of Array.isArray(roles) ? roles : []) {
    if (!role?.name) continue;
    if (Object.keys(cleanCharParts(role.appearanceParts)).length) for (const name of [role.name, ...(role.aliases || [])]) if (name) out.push({kind: 'char', name: String(name), role: role.name, parts: role.appearanceParts});
    for (const set of cleanOutfitSets(role.outfitSets)) out.push({kind: 'outfit', name: set.name, role: role.name, parts: set.parts});
  }
  return out;
}

const TOKEN = /\$([^\r\n$,，;；:：!！?？]+?)\$/g;
/**
 * Puts the parts in for every $名称-宏-状态$ in a text. A macro that names nobody, or a macro or state that does not
 * exist, or a person with no parts, goes out of the text (a bare $…$ must never reach the drawing). Also tells who was
 * put in: {text, looks: Set of role names (lower case) whose own look came from parts, outfits: number of outfit macros}.
 * $名称-宏$ (no state) puts in the common tags only.
 */
export function expandMacros(text, roles) {
  const src = String(text ?? '');
  const result = {text: src, looks: new Set(), outfits: 0, bad: []};
  if (!src.includes('$')) return result;
  const entries = macroEntries(roles).sort((a, b) => b.name.length - a.name.length || (a.kind === 'char' ? -1 : 1));
  result.text = src.replace(TOKEN, (whole, inner) => {
    const token = inner.trim(), lower = token.toLowerCase();
    if (!token || /^\d+(?:\.\d+)?$/.test(token)) return whole;
    for (const entry of entries) {
      const name = entry.name.toLowerCase();
      if (!lower.startsWith(name + '-')) continue;
      const [macro, state = '', ...extra] = lower.slice(name.length + 1).split('-');
      const char = entry.kind === 'char', macros = char ? CHAR_MACROS : OUTFIT_MACROS, states = char ? CHAR_STATES : OUTFIT_STATES;
      if (!macros[macro] || extra.length || (state && !states.includes(state))) continue;
      const tags = char ? expandCharacter(entry.parts, macro, state) : expandOutfit(entry.parts, macro, state);
      if (!tags) { result.bad.push(whole); return ''; }
      if (char) result.looks.add(entry.role.toLowerCase()); else result.outfits++;
      return tags;
    }
    result.bad.push(whole);
    return '';
  }).replace(/(?:\s*,){2,}/g, ',').replace(/^[\s,]+|[\s,]+$/g, '').replace(/,(?=\S)/g, ', ').replace(/,\s*,/g, ',');
  return result;
}

/** True when a role has a look in parts. */
export const hasParts = role => Object.keys(cleanCharParts(role?.appearanceParts)).length > 0;

/** The rule the planner is given when some role has parts or clothes sets: how to write the macros. '' when none. */
export function macroRule(roles, only = null) {
  const wanted = Array.isArray(only) ? new Set(only.map(n => String(n).trim())) : null;
  const rows = [];
  for (const role of Array.isArray(roles) ? roles : []) {
    if (!role?.name || (wanted && !wanted.has(role.name))) continue;
    const look = hasParts(role), sets = cleanOutfitSets(role.outfitSets);
    if (!look && !sets.length) continue;
    rows.push(`- ${role.name}${look ? '：外貌可用宏' : ''}${sets.length ? `${look ? '；' : '：'}服装档案 ${sets.map(s => s.name).join('、')}` : ''}`);
  }
  if (!rows.length) return '';
  return [
    '角色宏：下面这些角色拆了部位，在他们的 角色 行的 tag 里用宏代替手写外貌和衣服，手机会按宏展开成他们存好的 tag。',
    '写法 $名称-构图-状态$：名称是角色名或服装档案名；构图和状态都只能用下面写的词，不要自己造。',
    `角色构图：${Object.entries(CHAR_MACROS).map(([k, v]) => `${k}（${v[0]}）`).join('、')}。角色状态：${CHAR_STATES.map(s => `${s}（${CHAR_STATE_NOTES[s]}）`).join('、')}。`,
    `服装构图：${Object.entries(OUTFIT_MACROS).map(([k, v]) => `${k}（${v[0]}）`).join('、')}。服装状态：${OUTFIT_STATES.map(s => `${s}（${OUTFIT_STATE_NOTES[s]}）`).join('、')}。`,
    '构图按这一幅画面能看到的范围选（特写用 closeup，半身 upper，全身 full，背影 back）；状态按身体此刻露出多少选；衣服的状态按穿得整不整齐选。一个角色可以同时写外貌宏和服装宏，如 $林澄-upper-covered$, $常服-upper-intact$。',
    '动作、表情、神情、视线、场景、光影仍然自己写，宏只管外貌和衣服。没有列在下面的角色照常写 tag。',
    '可用的：', ...rows
  ].join('\n');
}

/** What the text model is asked when it fills the parts from the 世界书 and the story. */
export function partsPrompt(name) {
  return [
    `你是出图提示词助手。读下面的资料，把「${name}」这个人的外貌和服装拆进部位，写成英文 danbooru tag。`,
    '只输出下面格式的行，不要别的话、不要引号、不要代码块；资料里没有说的部位整行不写，不要编：',
    ...CHAR_PARTS.map(([key, label, hint]) => `A.${key}：${label}（${hint}）`),
    `服装（资料里写了几套就写几套，没有就一套都不写）：O.套名.部位：tag，套名用资料里的叫法，不要带 - 和 $；部位只能是：${OUTFIT_PARTS.map(p => p[0] + '=' + p[1]).join('、')}`,
    '每个部位的写法：通用tag|[状态]tag|[状态]tag。通用 tag 是平时看得到的固定特征；状态层只有资料里明确写了才写：',
    `外貌状态 ${CHAR_STATES.join('/')}（exposed=局部露出，nude=全裸时才有的样子），服装状态 ${OUTFIT_STATES.join('/')}（disheveled=凌乱/敞开）。`,
    '外貌部位只写身体本身固定的样子，不写衣服、表情、动作；衣服只写进服装。颜色资料里写明了就原样用。',
    '每一行末尾必须附上资料里支撑它的原文，格式：〔原文：「从资料里一字不改抄下来的一小段」〕。原文抄不出来的行不要写。只翻译资料说的，不推断、不补充、不改颜色。'
  ].join('\n');
}
/** Text compared without spaces and punctuation, so a quote still matches when the model changed the spacing. */
const flat = text => String(text || '').replace(/[\s\p{P}\p{S}]+/gu, '').toLowerCase();
/**
 * The model's answer to partsPrompt as {appearanceParts, outfitSets, quotes, dropped}: lines 「A.部位：tag 〔原文：「…」〕」 and
 * 「O.套名.部位：tag 〔原文：「…」〕」. With `source` (the text the model was given) a line whose quote is not found in it is dropped,
 * so a part the model made up never reaches the role; `quotes` keeps the supporting text per part for the preview.
 */
export function parsePartsAnswer(text, source) {
  const appearance = {}, sets = new Map(), quotes = {}, hay = source === undefined ? null : flat(source);
  let dropped = 0;
  for (const line of String(text || '').split(/\r?\n/)) {
    const m = line.trim().match(/^([AO])\.([^：:]+?)(?:\.([a-z_]+))?\s*[:：]\s*(.+)$/i);
    if (!m) continue;
    let value = m[4].trim(), quote = '';
    const q = value.match(/\s*〔\s*原文\s*[:：]\s*[「"]?([\s\S]*?)[」"]?\s*〕\s*$/);
    if (q) { quote = q[1].trim(); value = value.slice(0, q.index).trim(); }
    if (!value || /^[（(]?(无|没有|未写|空)[）)]?$/.test(value)) continue;
    const isA = m[1].toUpperCase() === 'A';
    if (isA ? (m[3] || !CHAR_KEYS.has(m[2].trim())) : (!m[3] || !OUTFIT_KEYS.has(m[3]))) continue;
    if (hay !== null && (flat(quote).length < 2 || !hay.includes(flat(quote)))) { dropped++; continue; }
    if (isA) { appearance[m[2].trim()] = value; quotes[`A.${m[2].trim()}`] = quote; }
    else {
      const name = m[2].trim();
      if (!sets.has(name)) sets.set(name, {name, parts: {}});
      sets.get(name).parts[m[3]] = value;
      quotes[`O.${name}.${m[3]}`] = quote;
    }
  }
  return {appearanceParts: cleanCharParts(appearance), outfitSets: cleanOutfitSets([...sets.values()]), quotes, dropped};
}

/** A tag compared without case, spaces and underscores (「long hair」 = 「long_hair」). */
const tagKey = tag => String(tag || '').toLowerCase().replace(/[\s_]+/g, ' ').replace(/^[(\[{]+|[)\]}]+$/g, '').trim();
/**
 * 拆分现有外貌 tag: the role's own 外貌 tag pile is only sorted into the parts, nothing is added. The model puts each tag under
 * the part it belongs to; the code then keeps only tags that are in the pile, and a tag the model did not place goes to 外貌 (appearance),
 * so the parts hold exactly the tags the person already had.
 */
export const FIXED_SET = '原设';
export function sortPartsPrompt(name, tags, withSource = false, outfit = '') {
  return [
    `你是出图提示词助手。下面是角色「${name}」已有的外貌 tag${outfit ? '、固定着装 tag' : ''}${withSource ? '，和角色卡、世界书、聊天资料' : ''}。把它们分进部位，目标是尽量还原这个角色的细节。`,
    '规则：已有的每个 tag 都要保留、一字不改，只放进它所属的部位；整个人的特征（年龄、身高、体型、肤色、发型发色、瞳色）放 A.appearance、A.hair、A.face 这些对应的部位，不要放进腿、手、脚这类局部部位；拿不准的放 A.appearance（服装的放 O.style）。',
    ...(withSource ? ['另外：资料里明确写了、而已有 tag 里没有的细节（某个部位的特征，某件衣服或配饰），可以用英文 tag 新增到对应部位；有新增的那一行末尾必须附 〔原文：「从资料里一字不改抄下来的一小段」〕。抄不出原文的新增不要写，不推断、不补充、不改颜色。全裸的部位不写衣服，写 nude 即可。'] : ['不许新增、改写、翻译、合并；每个 tag 只放一个部位。']),
    '只输出下面格式的行，没有内容的部位整行不写，不要别的话、不要代码块：',
    ...CHAR_PARTS.map(([key, label, hint]) => `A.${key}：${label}（${hint}）的 tag，逗号分隔`),
    ...OUTFIT_PARTS.map(([key, label, hint]) => `O.${key}：服装的${label}（${hint}）的 tag，逗号分隔`),
    '', '【已有外貌 tag】', tags, ...(outfit ? ['', '【已有固定着装 tag】', outfit] : [])
  ].join('\n');
}
/**
 * The answer to sortPartsPrompt as {appearanceParts, outfitSets, added, quotes, dropped}. Every tag of the 外貌 pile (and of the 固定着装
 * pile) comes back once; one not in the pile is kept only when `source` is given and the line's 〔原文：「…」〕 is found in it
 * (added: {'A.hair': [tags], 'O.shoes': [tags]}). The clothes go into one set named 原设.
 */
export function parseSortedTags(text, tags, source, outfit = '') {
  const piles = {A: splitTags(tags), O: splitTags(outfit)}, parts = {A: {}, O: {}}, used = {A: new Set(), O: new Set()}, added = {}, quotes = {};
  const maps = {A: new Map(piles.A.map(t => [tagKey(t), t])), O: new Map(piles.O.map(t => [tagKey(t), t]))};
  const keys = {A: CHAR_KEYS, O: OUTFIT_KEYS}, hay = source === undefined ? null : flat(source);
  let dropped = 0;
  for (const line of String(text || '').split(/\r?\n/)) {
    const m = line.trim().match(/^([AO])\.([a-z_]+)\s*[:：]\s*(.+)$/i);
    if (!m) continue;
    const side = m[1].toUpperCase(), part = m[2];
    if (!keys[side].has(part)) continue;
    let value = m[3], quote = '';
    const q = value.match(/\s*〔\s*原文\s*[:：]\s*[「"]?([\s\S]*?)[」"]?\s*〕\s*$/);
    if (q) { quote = q[1].trim(); value = value.slice(0, q.index); }
    const backed = hay !== null && flat(quote).length >= 2 && hay.includes(flat(quote));
    for (const tag of splitTags(value)) {
      const key = tagKey(tag), own = maps[side].get(key);
      if (own) { if (used[side].has(key)) continue; used[side].add(key); (parts[side][part] ||= []).push(own); }
      else if (backed && !Object.values(parts[side]).some(l => l.some(x => tagKey(x) === key))) { (parts[side][part] ||= []).push(tag); (added[`${side}.${part}`] ||= []).push(tag); quotes[side === 'A' ? `A.${part}` : `O.${FIXED_SET}.${part}`] = quote; }
      else dropped++;
    }
  }
  for (const [side, fallback] of [['A', 'appearance'], ['O', 'style']]) {
    const rest = piles[side].filter(t => !used[side].has(tagKey(t)));
    if (rest.length) parts[side][fallback] = [...(parts[side][fallback] || []), ...rest];
  }
  const join = obj => Object.fromEntries(Object.entries(obj).map(([k, l]) => [k, l.join(', ')]));
  const outfitSets = Object.keys(parts.O).length ? cleanOutfitSets([{name: FIXED_SET, parts: join(parts.O)}]) : [];
  return {appearanceParts: cleanCharParts(join(parts.A)), outfitSets, sorted: true, added, quotes, dropped};
}
