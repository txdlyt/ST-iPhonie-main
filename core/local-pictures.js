// 正文图片只存在本机相册里时（「正文图片存到酒馆」关着），聊天里记的地址是 album:<相册图片 id>。
// 这里把它读成能放进 <img> 的本地地址。内存是紧的（手机会因此把网页重新载入），所以：
//  · 聊天气泡里用相册里存好的「中等尺寸图」（没有就用原图）；
//  · 原图只在看大图、下载、剧场背景时读，而且只留最近几张；
//  · 读过的地址有数量上限，超出的从最旧的开始放掉（页面上正在显示的不放）。
export const LOCAL_PICTURE = 'album:';
export const isLocalPicture = url => typeof url === 'string' && url.startsWith(LOCAL_PICTURE);
export const SHOWN_MAX = 40, FULL_MAX = 6;
const shown = new Map(), full = new Map(), askedShown = new Map(), askedFull = new Map(), gone = new Set();
const idOf = url => url.slice(LOCAL_PICTURE.length);

/** The blob: addresses an <img> in the page holds right now (those must not be let go). */
function inUse(doc = globalThis.document) {
  const set = new Set();
  try { for (const n of doc?.querySelectorAll?.('img[src^="blob:"], [style*="blob:"]') || []) { set.add(n.getAttribute('src') || ''); const m = /url\(["']?(blob:[^"')]+)/.exec(n.getAttribute('style') || ''); if (m) set.add(m[1]); } } catch { /* 没有页面（测试） */ }
  return set;
}
/** Keeps at most `max` addresses in `map` (insertion order = age): lets go of the oldest that nothing shows. */
export function trim(map, max, busy = inUse()) {
  if (map.size <= max) return;
  for (const [key, src] of [...map]) {
    if (map.size <= max) break;
    if (busy.has(src)) continue;
    map.delete(key);
    try { URL.revokeObjectURL(src); } catch { /* 已经放掉 */ }
  }
}
const touch = (map, key) => { const v = map.get(key); if (v !== undefined) { map.delete(key); map.set(key, v); } return v; };

/** The address an <img> in a bubble can use now; '' when it has not been read yet (call loadLocalPicture) or the photo is gone. */
export const localPictureSrc = url => touch(shown, url) || '';
/** The photo at full size, for the big viewer, a download or the stage; '' when not read yet (loadFullPicture). */
export const fullPictureSrc = url => touch(full, url) || '';
export const localPictureGone = url => gone.has(url);

/** source: {getPhoto(id) → {blob}, preview?(id) → blob|null}. A library with only getPhoto works too. */
function read(url, source, map, asked, max, wantPreview) {
  if (!isLocalPicture(url)) return Promise.resolve(true);
  if (map.has(url)) { touch(map, url); return Promise.resolve(true); }
  if (gone.has(url)) return Promise.resolve(false);
  if (asked.has(url)) return asked.get(url);
  const job = (async () => {
    try {
      let blob = null;
      if (wantPreview && typeof source?.preview === 'function') blob = await Promise.resolve(source.preview(idOf(url))).catch(() => null);
      if (!blob) {
        const photo = await source.getPhoto(idOf(url));
        if (!photo?.blob) { gone.add(url); return false; }
        blob = photo.blob;
      }
      map.set(url, URL.createObjectURL(blob));
      trim(map, max);
      return true;
    } catch { return false; } finally { asked.delete(url); }
  })();
  asked.set(url, job);
  return job;
}
export const loadLocalPicture = (url, source) => read(url, source, shown, askedShown, SHOWN_MAX, true);
export const loadFullPicture = (url, source) => read(url, source, full, askedFull, FULL_MAX, false);
/** Test hook. */
export const _state = () => ({shown, full});
