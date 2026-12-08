// 流量统计：只数插件自己发出的请求。
// 下载字节来自浏览器的资源计时（transferSize：真正走网络的字节，命中缓存算 0）；上传字节是请求体大小。
// 跨域且对方没开 Timing-Allow-Origin 时，浏览器不告诉大小：有 content-length 就用它，没有就记「大小未知」。
// 插件的图片/文件不经过 fetch，按地址里的 ST-iPhonie 认出来。

export const KINDS = {image: '图片', voice: '语音', model: '模型', draw: '生图', music: '音乐', other: '其他'};
const SOURCE = {'语音模型': 'voice', '文字模型接口': 'model', '向量模型': 'model', '绘图接口': 'draw', 'NovelAI': 'draw', '写歌接口': 'music', '音乐音源': 'music', '网页与搜索': 'other', '酒馆转发': 'other'};
const KEEP_DAYS = 31, WINDOW = 3000, PENDING_MS = 10 * 60 * 1000;
export const kindOfSource = source => SOURCE[source] || 'other';
const IMAGE = /\.(png|jpe?g|webp|gif|avif|bmp|svg)(\?|#|$)/i;

export const day = t => { const d = new Date(t), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };

/** 请求体大概多大（字节）。 */
export function bodyBytes(body) {
  if (body == null) return 0;
  if (typeof body === 'string') return new TextEncoder().encode(body).length;
  if (typeof body.size === 'number') return body.size;
  if (typeof body.byteLength === 'number') return body.byteLength;
  if (typeof URLSearchParams !== 'undefined' && body instanceof URLSearchParams) return new TextEncoder().encode(body.toString()).length;
  if (typeof FormData !== 'undefined' && body instanceof FormData) { let n = 0; for (const [k, v] of body.entries()) n += new TextEncoder().encode(k).length + (typeof v === 'string' ? new TextEncoder().encode(v).length : v.size || 0); return n; }
  return 0;
}

export function createTraffic({now = () => Date.now(), load = () => null, save = () => {}, change = () => {}} = {}) {
  let store = null;
  try { store = load(); } catch { store = null; }
  if (!store || typeof store !== 'object' || typeof store.days !== 'object') store = {since: now(), days: {}};
  const pending = [], recent = [];
  let unknown = 0, saveTimer = null;
  const bucket = kind => { const d = (store.days[day(now())] ??= {}); return (d[kind] ??= [0, 0]); };
  const prune = () => { const keys = Object.keys(store.days).sort(); while (keys.length > KEEP_DAYS) delete store.days[keys.shift()]; };
  const flush = () => { saveTimer = null; prune(); try { save(store); } catch { /* storage may be full or blocked */ } };
  const touch = () => { if (saveTimer === null) saveTimer = setTimeout(flush, 3000); change(); };
  function add(kind, down, up) {
    down = Math.max(0, Number(down) || 0); up = Math.max(0, Number(up) || 0);
    if (!down && !up) return;
    const b = bucket(kind); b[0] += down; b[1] += up;
    recent.push([now(), down, up]); touch();
  }
  return {
    /** 一次 fetch 发出去：记上传，等资源计时来补下载。返回凭据。 */
    request(source, url, up = 0) {
      const t = now(); while (pending.length && t - pending[0].at > PENDING_MS) pending.shift();
      const kind = kindOfSource(source), item = {at: t, url: String(url), kind, length: 0};
      pending.push(item); add(kind, 0, up); return item;
    },
    /** 响应头到了：有 content-length 就记下，资源计时没给大小时用它。 */
    response(item, length) { if (item) item.length = Number(length) > 0 ? Number(length) : 0; },
    /** 浏览器给了一条资源计时：{name, initiatorType, transferSize, encodedBodySize}。 */
    entry(e) {
      const i = pending.findIndex(p => p.url === e.name);
      const sent = e.transferSize > 0 ? e.transferSize : 0;
      if (i >= 0) {
        const [p] = pending.splice(i, 1);
        if (sent) add(p.kind, sent, 0);
        else if (!(e.encodedBodySize > 0)) { if (p.length) add(p.kind, p.length, 0); else { unknown++; change(); } }
        return;
      }
      // 不是 fetch 发的：只认插件自己的图片和文件
      if (!String(e.name).includes('ST-iPhonie')) return;
      const kind = IMAGE.test(e.name) || e.initiatorType === 'img' ? 'image' : 'other';
      if (sent) add(kind, sent, 0);
      else if (!(e.encodedBodySize > 0)) { unknown++; change(); }
    },
    /** 现在的速度（字节/秒）：最近几秒的平均。 */
    speed() {
      const t = now(); while (recent.length && t - recent[0][0] > WINDOW) recent.shift();
      let d = 0, u = 0; for (const r of recent) { d += r[1]; u += r[2]; }
      return {down: d / (WINDOW / 1000), up: u / (WINDOW / 1000)};
    },
    snapshot() {
      const today = store.days[day(now())] || {}, sum = days => { const o = {down: 0, up: 0}; for (const d of days) for (const v of Object.values(d)) { o.down += v[0]; o.up += v[1]; } return o; };
      const keys = Object.keys(store.days).sort(), week = keys.slice(-7).map(k => store.days[k]);
      return {since: store.since, unknown, today, total: sum([today]), week: sum(week), all: sum(Object.values(store.days))};
    },
    reset() { store = {since: now(), days: {}}; unknown = 0; recent.length = 0; pending.length = 0; flush(); change(); },
    flush,
  };
}

export function bytesText(n) {
  n = Number(n) || 0;
  if (n < 1000) return `${Math.round(n)} B`;
  if (n < 1e6) return `${(n / 1e3).toFixed(n < 1e4 ? 1 : 0)} KB`;
  if (n < 1e9) return `${(n / 1e6).toFixed(n < 1e7 ? 2 : 1)} MB`;
  return `${(n / 1e9).toFixed(2)} GB`;
}
