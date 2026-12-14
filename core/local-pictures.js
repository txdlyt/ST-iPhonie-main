// 正文图片只存在本机相册里时（「正文图片存到酒馆」关着），聊天里记的地址是 album:<相册图片 id>。
// 这里把它读成能放进 <img> 的本地地址（读一次，之后从缓存取）。
export const LOCAL_PICTURE = 'album:';
export const isLocalPicture = url => typeof url === 'string' && url.startsWith(LOCAL_PICTURE);
const made = new Map(), asked = new Map(), gone = new Set();
/** The address an <img> can use now; '' when it has not been read yet (call loadLocalPicture) or the photo is gone. */
export const localPictureSrc = url => made.get(url) || '';
export const localPictureGone = url => gone.has(url);
/** Reads the photo from the album once. Resolves true when it can be shown; false when it is gone (or could not be read now). */
export function loadLocalPicture(url, library) {
  if (!isLocalPicture(url)) return Promise.resolve(true);
  if (made.has(url)) return Promise.resolve(true);
  if (gone.has(url)) return Promise.resolve(false);
  if (asked.has(url)) return asked.get(url);
  const job = (async () => {
    try {
      const photo = await library.getPhoto(url.slice(LOCAL_PICTURE.length));
      if (!photo?.blob) { gone.add(url); return false; }
      made.set(url, URL.createObjectURL(photo.blob));
      return true;
    } catch { return false; } finally { asked.delete(url); }
  })();
  asked.set(url, job);
  return job;
}
