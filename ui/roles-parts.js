// 分部位外貌 / 服装档案 in the 角色 App's editor (core/look-parts.js): the planner writes $名称-构图-状态$ and the phone puts the parts in.
import {CHAR_PARTS, OUTFIT_PARTS, CHAR_MACROS, OUTFIT_MACROS, CHAR_STATES, OUTFIT_STATES, LIMITS as PART_LIMITS} from '../core/look-parts.js';


/** deps: {esc, btn, icon} from ui/common.js and ui/icons.js. */
export function partsDetails(r, {esc, btn, icon, canRead = false}) {
  const partBox = (key, [, label, hint], value) => `<label class="field"><span>${esc(label)}</span><textarea data-part="${esc(key)}" aria-label="${esc(label)}" rows="1" maxlength="${PART_LIMITS.part}" placeholder="${esc(hint)}" class="code">${esc(value || '')}</textarea></label>`;
  const have = Object.values(r.appearanceParts || {}).filter(x => String(x).trim()).length, sets = Array.isArray(r.outfitSets) ? r.outfitSets : [];
  const sample = r.name ? '$' + r.name + '-upper-exposed$' : '$角色名-upper-exposed$';
  return `<details data-group="role-parts"><summary>分部位外貌与服装档案<small class="fold-note">${have || sets.length ? `${have} 个部位${sets.length ? ` · ${sets.length} 套服装` : ''}` : '没写（可选）'}</small></summary><div class="fold-body">
      <p class="help-copy">可选。写了部位，出图规划就会用宏（如 ${esc(sample)}）按画面范围和身体露出程度挑要的部位，不用整段外貌；没写部位的角色照旧用上面的外貌 tag。</p>
      <p class="help-copy">每个部位写法：<code>通用 tag|[状态]tag|[状态]tag</code>。通用 tag 总会带上；状态层只在宏指定该状态时才带。外貌状态：${CHAR_STATES.join('、')}；服装状态：${OUTFIT_STATES.join('、')}。外貌构图：${Object.keys(CHAR_MACROS).join('、')}。</p>
      ${canRead ? `<div class="actions">${btn('role-parts-read', icon('chat') + '拆成部位', 'secondary')}</div><p class="help-copy">有外貌 tag：现有的 tag 全部保留并分进部位，再补上资料里写了的细节（带原文出处）。没有外貌 tag：读世界书和聊天。</p>` : ''}
      <h4 class="group-title">外貌部位</h4>
      ${CHAR_PARTS.map(p => partBox('a:' + p[0], p, r.appearanceParts?.[p[0]])).join('')}
      <h4 class="group-title">服装档案（专属这个角色，名字里的 - 会换成 _）</h4>
      ${sets.map((set, i) => `<details class="role-outfit-set"><summary>${esc(set.name || '新服装')}<small class="fold-note">${esc(set.name ? '$' + String(set.name).replace(/-/g, '_') + '-full-intact$' : '先写名字')}</small></summary><div class="fold-body">
        <label class="field"><span>名字</span><input data-part="o:${i}:name" maxlength="${PART_LIMITS.setName}" value="${esc(set.name || '')}" aria-label="服装名"></label>
        ${OUTFIT_PARTS.map(p => partBox(`o:${i}:${p[0]}`, p, set.parts?.[p[0]])).join('')}
        <div class="actions">${btn('role-outfit-del', icon('trash') + '删除这套服装', 'text-button danger-text', `data-i="${i}"`)}</div></div></details>`).join('')}
      ${sets.length < PART_LIMITS.sets ? `<div class="actions">${btn('role-outfit-add', '添加服装档案', 'secondary')}</div>` : ''}
      <p class="help-copy">服装构图：${Object.keys(OUTFIT_MACROS).join('、')}。</p>
    </div></details>`;
}

/** One edited box into the role being edited. key: 「a:部位」 for the look, 「o:套序号:部位」 or 「o:套序号:name」 for a clothes set. */
export function setPart(role, key, value) {
  const [kind, a, b] = String(key).split(':');
  if (kind === 'a') { role.appearanceParts = {...(role.appearanceParts || {}), [a]: value}; return true; }
  const set = (role.outfitSets || [])[Number(a)];
  if (kind !== 'o' || !set) return false;
  if (b === 'name') set.name = value; else set.parts = {...(set.parts || {}), [b]: value};
  return true;
}
export function addOutfitSet(role) { (role.outfitSets ||= []).push({id: 'set-' + Date.now().toString(36) + (role.outfitSets.length), name: '', parts: {}}); }
export function removeOutfitSet(role, index) {
  if (!role.outfitSets?.[index]) return false;
  role.outfitSets.splice(index, 1);
  return true;
}

/** What the model read, as lines for the person to look at before anything is written. */
const quoteOf = (got, id, esc) => got.quotes?.[id] ? `<div class="muted">原文：${esc(got.quotes[id])}</div>` : '';
export function partsPreview(got, esc) {
  const rows = [];
  for (const [key, text] of Object.entries(got.appearanceParts || {})) rows.push(`<div><b>${esc(CHAR_PARTS.find(p => p[0] === key)?.[1] || key)}</b>　${esc(text)}${got.added?.['A.' + key]?.length ? `<div class="muted">新增：${esc(got.added['A.' + key].join(', '))}</div>` : ''}${quoteOf(got, 'A.' + key, esc)}</div>`);
  for (const set of got.outfitSets || []) for (const [key, text] of Object.entries(set.parts)) rows.push(`<div><b>${esc(set.name)} · ${esc(OUTFIT_PARTS.find(p => p[0] === key)?.[1] || key)}</b>　${esc(text)}${got.added?.['O.' + key]?.length ? `<div class="muted">新增：${esc(got.added['O.' + key].join(', '))}</div>` : ''}${quoteOf(got, 'O.' + set.name + '.' + key, esc)}</div>`);
  if (got.filled) rows.unshift(`<div><b>外貌 tag（原来是空的，先读出来）</b>　${esc(got.filled.appearance)}</div>${got.filled.outfitFixed ? `<div><b>固定着装（原来是空的）</b>　${esc(got.filled.outfitFixed)}</div>` : ''}`);
  if (got.dropped) rows.push(`<div class="muted">有 ${got.dropped} 项在原文里找不到出处，已丢掉。</div>`);
  return rows.join('') || '（没读出来）';
}
/** Puts what the model read into the role being edited: parts it gave replace those parts, a set of the same name is replaced, others stay. */
export function applyParts(role, got) {
  // 外貌 tag and 固定着装 that were empty and read first are written too (what was already there stays).
  if (got.filled) { role.appearance = role.appearance || got.filled.appearance || ''; role.outfitFixed = role.outfitFixed || got.filled.outfitFixed || ''; }
  role.appearanceParts = {...(role.appearanceParts || {}), ...(got.appearanceParts || {})};
  const have = Array.isArray(role.outfitSets) ? role.outfitSets : [];
  for (const set of got.outfitSets || []) {
    const at = have.findIndex(x => String(x.name).toLowerCase() === set.name.toLowerCase());
    if (at >= 0) have[at] = {...have[at], parts: {...(have[at].parts || {}), ...set.parts}}; else if (have.length < PART_LIMITS.sets) have.push({...set});
  }
  role.outfitSets = have;
}
