// PixAI 反代: a drawing engine whose server (PixAI Bridge, see docs/pixai-bridge/) speaks NovelAI's interface:
// POST {url}/ai/generate-image with a NovelAI body, answered with a ZIP whose first file is the picture. So the request
// is built by the same code as NovelAI's (buildImageRequest) and read by the same client; what differs is only
//   · where it goes (draw.pixai.url, never NovelAI's own host),
//   · the key: the bridge's own token, optional (the bridge checks it only when BRIDGE_TOKEN is set),
//   · bridge_batch: which picture of one request this is, so the bridge can draw 4 at once and hand them out one by one.
// A script that stands in for the bridge (another site's reverse proxy, a local ComfyUI wrapper …) only has to read this
// body: input, parameters.{width,height,seed,negative_prompt}, parameters.bridge_batch, parameters.characters.
import {NovelAIClient, relayUrl, normalizeDrawParams, expandChunks, unzipFirstImage} from './novelai.js';

export const PIXAI_NAME = 'PixAI 反代';
/**
 * Two ways to draw, each with its own settings (changing one never touches the other):
 *   api    — the bridge sends PixAI's own request: the model, the size, the pictures per task and the LoRA weight all travel with
 *            the request (`api` below), the PixAI page is not touched.
 *   still  — the bridge touches nothing on the page but the prompt (model, ratio, size, count, reference… are set by hand on the page; read back only).
 *   direct — the bridge clicks the PixAI page; the model, ratio, size and count are the page's own buttons (read back, not kept here).
 */
export const PIXAI_MODES = ['api', 'direct', 'still'];
// source: 'preset' — the model, LoRA and Recipe are the bridge's preset (each of LoRA / Recipe can be switched off);
//         'page'   — the model, LoRA, Recipe, steps … are what was set on the PixAI page and recorded by the bridge: this side only decides the prompt and the size.
// tplId: which recorded page setting is in use; tplKnown: the records seen so far (null = none yet), so a newly recorded one is noticed; tplLoras: per record, per LoRA {on, weight}.
export const defaultPixaiApi = () => ({tplId: '', tplKnown: null, tplLoras: {}, tplCovers: {}, tplNames: {}, tplOrder: [], tplRes: {}, source: 'page', model: '', useLora: true, useRecipe: true, ratio: '', size: '', width: 0, height: 0, count: 4, loraWeight: 0.7});
export const defaultPixai = () => ({url: '', style: '', mode: 'api', refStrength: 0.55, parallel: 3, api: defaultPixaiApi()});
export function normalizePixaiApi(value) {
  const a = value && typeof value === 'object' ? value : {}, d = defaultPixaiApi();
  const dim = v => (Number.isInteger(v) && v >= 64 && v <= 8192 ? v : 0);
  const weight = Number.isFinite(Number(a.loraWeight)) ? Math.round(Math.min(1, Math.max(0, Number(a.loraWeight))) * 20) / 20 : d.loraWeight;
  const ratio = typeof a.ratio === 'string' && /^\d+:\d+$/.test(a.ratio.trim()) ? a.ratio.trim() : '', size = typeof a.size === 'string' && /^[A-Za-z]{1,3}$/.test(a.size.trim()) ? a.size.trim().toUpperCase() : '';
  const width = dim(a.width), height = dim(a.height);
  const text = (v, n) => (typeof v === 'string' && /^[\w-]{1,40}$/.test(v) ? v.slice(0, n) : '');
  const tplLoras = {};
  for (const [tid, map] of Object.entries(a.tplLoras && typeof a.tplLoras === "object" ? a.tplLoras : {}).slice(0, 24)) {
    if (!text(tid, 40) || !map || typeof map !== 'object') continue;
    tplLoras[tid] = Object.fromEntries(Object.entries(map).slice(0, 20).filter(([k, v]) => /^\d{1,30}$/.test(k) && v && typeof v === 'object').map(([k, v]) => [k, {on: v.on !== false, weight: Number.isFinite(Number(v.weight)) ? Math.round(Math.min(1, Math.max(0, Number(v.weight))) * 20) / 20 : 0.7}]));
  }
  const tplCovers = {}, path = v => typeof v === 'string' && /^\/?user\/images\/[^"\\?#]+$/.test(v);
  for (const [tid, c] of Object.entries(a.tplCovers && typeof a.tplCovers === 'object' ? a.tplCovers : {}).slice(0, 24)) if (text(tid, 40) && c && path(c.thumb) && path(c.full)) tplCovers[tid] = {thumb: c.thumb, full: c.full};
  const tplOrder = [...new Set((Array.isArray(a.tplOrder) ? a.tplOrder : []).map(x => text(x, 40)).filter(Boolean))].slice(0, 24);
  const tplRes = {};
  for (const [tid, r] of Object.entries(a.tplRes && typeof a.tplRes === 'object' ? a.tplRes : {}).slice(0, 24)) if (text(tid, 40) && r && Number.isInteger(r.width) && Number.isInteger(r.height)) tplRes[tid] = {ratio: text(r.ratio, 12), size: text(r.size, 4), width: r.width, height: r.height};
  const tplNames = {};
  for (const [tid, n] of Object.entries(a.tplNames && typeof a.tplNames === 'object' ? a.tplNames : {}).slice(0, 24)) if (text(tid, 40) && typeof n === 'string' && n.trim()) tplNames[tid] = n.trim().slice(0, 40);
  return {tplId: text(a.tplId, 40), tplCovers, tplNames, tplOrder, tplRes, tplKnown: Array.isArray(a.tplKnown) ? a.tplKnown.map(x => text(x, 40)).filter(Boolean).slice(0, 12) : null, tplLoras, source: 'page', useLora: a.useLora !== false, useRecipe: a.useRecipe !== false, model: typeof a.model === 'string' && /^[\w.-]{0,40}$/.test(a.model) ? a.model : '', ratio, size, width: width && height ? width : 0, height: width && height ? height : 0, count: Number(a.count) === 1 ? 1 : 4, loraWeight: weight};
}
export function normalizePixai(value) {
  const p = value && typeof value === 'object' ? value : {};
  let url = '';
  try { url = relayUrl(p.url, ''); } catch { url = ''; }
  return {url, style: typeof p.style === 'string' ? p.style.slice(0, 64) : '', mode: PIXAI_MODES.includes(p.mode) ? p.mode : 'api', parallel: Number.isInteger(Number(p.parallel)) && Number(p.parallel) >= 1 && Number(p.parallel) <= 6 ? Number(p.parallel) : 3, refStrength: Number.isFinite(Number(p.refStrength)) ? Math.round(Math.min(1, Math.max(0, Number(p.refStrength))) * 100) / 100 : 0.55, api: normalizePixaiApi(p.api)};
}

/** The NovelAI client of this engine: no NovelAI host, and no key is fine (the bridge may not ask for one). */
/** What a proxy or gateway in front of the bridge says when it gives up waiting: the bridge may still be drawing, and have drawn it. */
export const PIXAI_CUT = new Set([408, 502, 503, 504, 520, 521, 522, 523, 524]);

export class PixaiClient extends NovelAIClient {
  get configured() { return !!this.relay; }
  headers() {
    const headers = {'Content-Type': 'application/json'};
    if (this.key) headers.Authorization = 'Bearer ' + this.key;
    return headers;
  }
  /**
   * One request, with its answer read here (not by NovelAIClient.generate) so that a cut can be told apart: the bridge sends the
   * response head early and then a space every few seconds while PixAI draws, so the body is read in pieces, and a body that
   * fails ("Load failed" on iPhone: the connection was cut after the picture was drawn) or goes silent for 90 s is `lost`.
   */
  async #once(body, signal) {
    const response = await this.call('/ai/generate-image', {method: 'POST', headers: this.headers(), body: JSON.stringify(body), signal});
    const parts = [];
    try {
      const reader = response.body?.getReader?.();
      if (reader) {
        for (;;) {
          let timer;
          const idle = new Promise((_, no) => { timer = setTimeout(() => { reader.cancel().catch(() => {}); no(Error('连接 90 秒没有任何数据')); }, 90000); });
          const piece = await Promise.race([reader.read(), idle]).finally(() => clearTimeout(timer));
          if (piece.done) break;
          parts.push(piece.value);
        }
      } else parts.push(new Uint8Array(await response.arrayBuffer()));
    } catch (error) {
      if (signal?.aborted || error?.name === 'AbortError') throw error;
      throw Object.assign(error, {lost: true});
    }
    const bytes = new Uint8Array(parts.reduce((n, x) => n + x.length, 0));
    let at = 0;
    for (const x of parts) { bytes.set(x, at); at += x.length; }
    // The bridge failed after it had sent the head (status 201 already out): the reason comes as plain text in the body.
    if (bytes.length < 4000 && !(bytes[0] === 0x50 && bytes[1] === 0x4b) && bytes[0] !== 0x89) {
      const said = new TextDecoder().decode(bytes).trim();
      if (said) throw Object.assign(Error(said), {bridgeSaid: true});
    }
    return unzipFirstImage(bytes.buffer);
  }
  async generate(body, signal) {
    if (!this.relay) throw Error('还没有填写 PixAI 反代地址');
    let sent = body;
    for (let attempt = 0; ; attempt++) {
      try { return await this.#once(sent, signal); }
      catch (error) {
        if (signal?.aborted || error?.name === 'AbortError') throw error;
        // The request got there but its answer did not come back (the connection was cut, or a proxy gave up): the bridge keeps what
        // it draws for 10 minutes, so the same picture is asked for again (bridge_batch.recover), which never draws or pays again.
        // Asked after a pause, up to 6 times; a bridge that no longer has it says 410 and the plugin draws anew, as it always did.
        const cut = error?.lost || PIXAI_CUT.has(error?.status);
        if (cut && attempt < 6) {
          if (attempt === 0) sent = {...body, parameters: {...body.parameters, bridge_batch: {...(body.parameters?.bridge_batch || {}), recover: true}}};
          await new Promise((resolve, reject) => {
            const timer = setTimeout(resolve, Math.min(15000, 3000 * (attempt + 1)));
            signal?.addEventListener('abort', () => { clearTimeout(timer); reject(Object.assign(Error('已取消'), {cancelled: true, name: 'AbortError'})); }, {once: true});
          });
          continue;
        }
        // 410: asked to only fetch a picture (bridge_batch.recover) the bridge no longer has: it was not drawn again.
        if (error?.status === 410) throw Object.assign(Error('PixAI 反代里已经没有这张图了（超过 10 分钟，或反代重启过）。点「重试」会重新画一张，会再扣一次积分'), {status: 410, code: 'PIXAI_EXPIRED'});
        if (PIXAI_CUT.has(error?.status)) throw Object.assign(Error(`连接在 PixAI 出图途中被切断了（${error.status}，多半是反代前面的 nginx / Cloudflare / 酒馆转发等得太久），自动取回了几次也没取到。图可能已经画好了：点「重新获取」取回，不会重画`), {status: error.status, cut: true});
        if (error?.lost) throw Object.assign(Error(`和 PixAI 反代的连接断了（${error.message}），自动取回了几次也没成功。图可能已经画好了：点「重新获取」取回，不会重画`), {cut: true});
        // The client is NovelAI's: what it says about "NovelAI" is about this engine here.
        if (error && typeof error.message === 'string') error.message = error.message.replace(/NovelAI/g, PIXAI_NAME);
        throw error;
      }
    }
  }
}

/** The first of these that is a usable pixel size, as it is: the page's own resolution (720×1280) is not rounded to NovelAI's multiples of 64. */
/** The size picked for PixAI, turned the way the picture asked (orient: 'portrait' | 'landscape'); as picked when it asked nothing. */
export const orientedSize = (width, height, orient) => {
  if (!(width > 0 && height > 0)) return {width, height};
  const long = Math.max(width, height), short = Math.min(width, height);
  return orient === 'portrait' ? {width: short, height: long} : orient === 'landscape' ? {width: long, height: short} : {width, height};
};
export const exactSize = (...values) => values.find(v => Number.isInteger(v) && v >= 64 && v <= 8192);

/** {run, index, size} of one picture in a request for several, or null: what the bridge reads as one drawing of `size` pictures. */
export function normalizeBatch(value) {
  if (!value || typeof value !== 'object') return null;
  const run = typeof value.run === 'string' ? value.run.slice(0, 80) : '', index = Number(value.index), size = Number(value.size);
  if (!run || !Number.isInteger(index) || !Number.isInteger(size) || size < 1 || size > 64 || index < 0 || index >= size) return null;
  return {run, index, size, ...(value.recover === true ? {recover: true} : {})};
}

/**
 * The body sent to the bridge: NovelAI's text-to-image shape, with the whole picture in `input` (PixAI has one prompt box:
 * everyone's caption follows the scene tags, as NovelAI V3 does) and none of NovelAI's own additions (no quality tags, no
 * 底图, no 角色参考, no vibes). parameters.characters keeps the people apart, for a script that wants them.
 */
export function pixaiRequest({prompt, negative = '', characters = [], params, batch, chunks = [], pixai = null, ref = null, refs = []}) {
  const p = normalizeDrawParams(params), expand = text => expandChunks(String(text || ''), chunks).trim();
  const people = (characters || []).filter(c => c?.enabled !== false && String(c?.prompt || '').trim()).map(c => ({prompt: expand(c.prompt), negative: expand(c.negative)}));
  const seed = p.seed >= 0 ? p.seed : Math.floor(Math.random() * 4294967295);
  const input = [expand(prompt), ...people.map(c => c.prompt)].filter(Boolean).join(', ');
  const unwanted = [expand(negative), ...people.map(c => c.negative)].filter(Boolean).join(', ');
  // API mode: the size picked in the plugin's own PixAI settings is the size, whatever the caller's NovelAI-style params say
  // (automatic drawing and re-draws pass none, and would otherwise draw at the NovelAI size).
  const own = pixai?.mode === 'api' && pixai.api?.width && pixai.api?.height ? pixai.api : null;
  const turned = own ? orientedSize(own.width, own.height, params?.orient) : null;
  const width = exactSize(turned?.width, params?.width, p.width), height = exactSize(turned?.height, params?.height, p.height);
  const parameters = {width, height, seed, n_samples: 1, negative_prompt: unwanted, characters: people,
    // A picture that is alone in its request still says so: the bridge then draws one, not four.
    bridge_batch: normalizeBatch(batch) || {run: crypto.randomUUID(), index: 0, size: 1},
    // Which way to draw, so the bridge does what this plugin's settings say (an older bridge ignores it).
    ...(pixai ? {bridge_mode: pixai.mode === 'still' ? {mode: 'still'} : pixai.mode === 'direct' ? {mode: 'direct', ...(['portrait', 'landscape'].includes(params?.orient) ? {orient: params.orient} : {}), ...(ref?.image ? {ref: {image: ref.image, strength: pixai.refStrength ?? 0.55}} : {}), ...(Array.isArray(refs) && refs.some(x => x?.image) ? {refs: refs.filter(x => x?.image).slice(0, 3).map(x => ({image: x.image}))} : {})} : {mode: 'api', parallel: pixai.parallel || 3, source: pixai.api?.source === 'page' ? 'page' : 'preset', model: pixai.api?.model || '', loraWeight: pixai.api?.loraWeight ?? 0.7, useLora: pixai.api?.useLora !== false, useRecipe: pixai.api?.useRecipe !== false, template: pixai.api?.tplId || '', loraTweaks: pixai.api?.tplLoras?.[pixai.api?.tplId] || {}}} : {})};
  return {body: {input, model: p.model, action: 'generate', parameters}, seed, params: {width, height}};
}
