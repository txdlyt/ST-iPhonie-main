// 漫画页的分段协议: the storyboard model writes, for each page, a <comic_plan> and an <image> block in sections
//   @page (the page as a whole)   @panel P1 (one panel)   @character C1 (one person in it, + @negative)   @non_character
// and the words to put on the picture after a "Text:" line. This reads the reply into pages that can be drawn (one NovelAI request
// per page, one caption per person) and that have their words laid on afterwards by composePage. The protocol is the one the
// 漫画台 preset and the 智库 extension use, so presets and worldbooks made for them (e.g. 770) can be used here.
const IMAGE = /<image\b[^>]*>([\s\S]*?)<\/image>/gi, PLAN = /<comic_plan\b[^>]*>([\s\S]*?)<\/comic_plan>/gi;
const clamp01 = n => Math.max(0, Math.min(1, n));
const LINE_MAX = 3, LINE_CHARS = 60;

/** A section's text split at its "Text:" line: the picture words before it, the words to write on the picture after it. */
export function splitText(value) {
  const text = String(value || '').trim(), m = /(?:^|\n)[ \t]*Text[ \t]*[:：]/i.exec(text);
  return m ? {visual: text.slice(0, m.index).trim(), text: text.slice(m.index + m[0].length).trim()} : {visual: text, text: ''};
}

/** The sections of one block → {page, panels, manual} or {ok:false, reason}. */
function readSections(body) {
  const data = {page: {base: '', non_character: ''}, panels: [], manual: false};
  let panel = null, character = null, target = null, buf = [], hasPage = false;
  const flush = () => { if (target) target.o[target.k] = buf.join('\n').trim(); buf = []; };
  const lines = String(body || '').replace(/\r\n?/g, '\n').split('\n');
  for (let i = 0; i < lines.length; i++) {
    const m = /^\s*@(page|panel|character|negative|non_character|position|center)\b(?:[ \t]+(.*?))?[ \t]*$/i.exec(lines[i]);
    if (!m) { if (target) buf.push(lines[i]); else if (lines[i].trim()) return {ok: false, reason: `第 ${i + 1} 行不属于任何段落`}; continue; }
    flush(); target = null;
    const kind = m[1].toLowerCase(), value = String(m[2] || '').trim();
    if (kind === 'position') data.manual = value === 'manual';
    else if (kind === 'page') { if (hasPage) return {ok: false, reason: '一页只能有一个 @page'}; hasPage = true; target = {o: data.page, k: 'base'}; }
    else if (kind === 'panel') { if (!hasPage) return {ok: false, reason: '@panel 要写在 @page 后面'}; panel = {id: value || `P${data.panels.length + 1}`, description: '', non_character: '', characters: []}; data.panels.push(panel); character = null; target = {o: panel, k: 'description'}; }
    else if (kind === 'character') { if (!panel) return {ok: false, reason: '@character 要写在某个 @panel 里'}; character = {id: value || `C${panel.characters.length + 1}`, positive: '', negative: ''}; panel.characters.push(character); target = {o: character, k: 'positive'}; }
    else if (kind === 'negative') { if (!character) return {ok: false, reason: '@negative 要跟在某个 @character 后面'}; target = {o: character, k: 'negative'}; }
    else if (kind === 'non_character') { character = null; target = {o: panel || data.page, k: 'non_character'}; }
    else if (kind === 'center') {
      const [x, y] = value.split(/[,，]/).map(Number);
      if (character && Number.isFinite(x) && Number.isFinite(y)) character.center = {x: clamp01(x), y: clamp01(y)};
    }
  }
  flush();
  if (!hasPage) return {ok: false, reason: '缺少 @page'};
  return {ok: true, data};
}

/** Where each panel is on the page (fractions of it), from the position words each @panel starts with (top, bottom, left, right, middle). */
export function panelBoxes(panels, pageText = '') {
  const n = panels.length;
  if (!n) return [];
  const words = p => String(p.description || '').toLowerCase().trim().match(/^(?:top|upper|bottom|lower|middle|center|centre|left|right)\b[^,\n]*/)?.[0] || '';
  const rowOf = t => /\b(top|upper)\b/.test(t) ? 0 : /\b(bottom|lower)\b/.test(t) ? 2 : /\b(middle|center|centre)\b/.test(t) ? 1 : null;
  const colOf = t => /\bleft\b/.test(t) ? 0 : /\bright\b/.test(t) ? 2 : null;
  const info = panels.map(p => { const t = words(p); return {row: rowOf(t), col: colOf(t)}; });
  let rows = [];
  if (info.every(x => x.row !== null)) {
    const keys = [...new Set(info.map(x => x.row))].sort((a, b) => a - b);
    rows = keys.map(k => info.map((x, i) => x.row === k ? i : -1).filter(i => i >= 0));
  } else if (info.every(x => x.col === null) && n === 4 && /2\s*[x×]\s*2|grid|four[- ]panel/i.test(pageText)) {
    rows = [[0, 1], [2, 3]];
  } else {
    for (let i = 0; i < n; i++) {
      const row = rows[rows.length - 1], last = row && info[row[row.length - 1]];
      if (!row || info[i].col === null || !last || last.col === null || info[i].col <= last.col) rows.push([i]); else row.push(i);
    }
  }
  const boxes = [];
  rows.forEach((row, r) => {
    row.sort((a, b) => (info[a].col ?? 1) - (info[b].col ?? 1) || a - b);
    row.forEach((i, c) => { boxes[i] = {x: c / row.length, y: r / rows.length, w: 1 / row.length, h: 1 / rows.length}; });
  });
  return boxes;
}

const paragraphs = t => String(t || '').split(/\n\s*\n|\n/).map(x => x.trim()).filter(Boolean);
const kindOf = (t, said) => /^[（(].*[）)]$/.test(t) ? 'think' : said ? 'say' : 'narr';
const strip = t => t.replace(/^[「『“"（(]+|[」』”"）)]+$/g, '').trim();

/** One <image> block → a page {protocol, inner, plan, visual, chars, panels:[{scene, who, lines}], boxes, spread} or {ok:false, reason}. */
export function readPage(inner, plan = '') {
  const body = String(inner || '').trim(), r = readSections(body);
  if (!r.ok) return r;
  const {data} = r, pieces = [splitText(data.page.base), splitText(data.page.non_character)], chars = [];
  const panels = data.panels.map(p => {
    const d = splitText(p.description), n = splitText(p.non_character), lines = [];
    for (const t of paragraphs(n.text)) lines.push({who: '', text: strip(t), kind: 'narr'});
    pieces.push(d, n);
    for (const c of p.characters) {
      const positive = splitText(c.positive);
      if (positive.visual) chars.push({prompt: positive.visual, negative: String(c.negative || '').trim(), ...(data.manual && c.center ? {center: c.center} : {})});
      for (const t of paragraphs(positive.text)) lines.push({who: '', text: strip(t), kind: kindOf(t, true)});
    }
    for (const t of paragraphs(d.text)) lines.push({who: '', text: strip(t), kind: kindOf(t, false)});
    return {scene: d.visual, who: [], lines: lines.filter(l => l.text).slice(0, LINE_MAX).map(l => ({...l, text: l.text.slice(0, LINE_CHARS)}))};
  });
  const pageLines = paragraphs([pieces[0].text, pieces[1].text].filter(Boolean).join('\n')).map(t => ({who: '', text: strip(t).slice(0, LINE_CHARS), kind: 'narr'})).filter(l => l.text);
  if (pageLines.length && panels.length) panels[0].lines = [...pageLines, ...panels[0].lines].slice(0, LINE_MAX);
  const visual = pieces.map(p => p.visual.replace(/[,，]\s*$/, '')).filter(Boolean).join(', ');
  if (!visual) return {ok: false, reason: '这页没有画面描述'};
  if (!panels.length) return {ok: false, reason: '这页没有 @panel'};
  const spread = /見開き|double-page spread|2-page spread|wide spread/i.test(visual);
  const one = panels.length === 1;
  return {ok: true, page: {protocol: true, kind: one ? 'splash' : 'page', inner: body, plan: String(plan || '').trim(), visual, chars, panels, boxes: panelBoxes(data.panels, data.page.base), spread}};
}

/** The model's reply → the pages in it, in order (each <image> block with the <comic_plan> before it). At most maxPages. */
export function readPages(reply, {maxPages = 12} = {}) {
  const src = String(reply || ''), pages = [], bad = [];
  let last = 0;
  for (const m of src.matchAll(IMAGE)) {
    const plan = [...src.slice(last, m.index).matchAll(PLAN)].at(-1);
    last = m.index + m[0].length;
    const got = readPage(m[1], plan?.[1]);
    if (got.ok) pages.push(got.page); else bad.push(got.reason);
  }
  if (!pages.length) throw Error(bad.length ? '分镜写出来了，但这一页读不了：' + bad[0] : '文字模型没有按格式写出漫画页（要有 <image>@page …</image>）');
  return pages.slice(0, maxPages);
}

/**
 * The macros the preset and worldbook files carry, for the entries in the order they are sent: {{// note}} is dropped, {{setvar::a::b}} keeps b
 * under a (and shows nothing), {{getvar::a}} shows it; the <% … %> script blocks of a template extension cannot run here and are dropped.
 * `vars`: the variables kept so far (a Map), shared by all the entries of one request.
 */
export function runMacros(text, vars = new Map()) {
  let t = String(text ?? '');
  if (!t.includes('{{') && !t.includes('<%')) return t;
  t = t.replace(/<%[\s\S]*?%>/g, '');
  for (let guard = 0; guard < 40; guard++) {
    const next = t.replace(/\{\{((?:(?!\{\{)[\s\S])*?)\}\}/, (all, body) => {
      if (body.startsWith('//')) return '';
      const m = /^(setvar|getvar)::([^:]*?)(?:::([\s\S]*))?$/.exec(body);
      if (!m) return all.replace(/\{\{/, '\u0001');
      if (m[1] === 'setvar') { vars.set(m[2].trim(), m[3] ?? ''); return ''; }
      return vars.get(m[2].trim()) ?? '';
    });
    if (next === t) break;
    t = next;
  }
  return t.replaceAll('\u0001', '{{').replace(/\n{3,}/g, '\n\n').trim();
}
