// 后台保活：打开后在酒馆页面里循环播一段听不见的声音，让浏览器把这一页当成"正在播放音频"，
// 切到别的 App 时尽量不被系统冻结或回收。iPhone 要用户点过一次页面才允许出声，所以没点之前先等第一次触摸。
// 这是网页能做的办法，不是保证：内存紧张或系统强杀时，网页没有办法拦住。

/** 1 秒、8000 Hz、8 位单声道的 WAV：几乎是静音（±1 的微小起伏，纯 0 有的系统会当成没在播）。 */
export function silentWav() {
  const rate = 8000, n = rate, head = 44, bytes = new Uint8Array(head + n), view = new DataView(bytes.buffer);
  const text = (at, s) => { for (let i = 0; i < s.length; i++) bytes[at + i] = s.charCodeAt(i); };
  text(0, 'RIFF'); view.setUint32(4, 36 + n, true); text(8, 'WAVE'); text(12, 'fmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, rate, true); view.setUint32(28, rate, true); view.setUint16(32, 1, true); view.setUint16(34, 8, true);
  text(36, 'data'); view.setUint32(40, n, true);
  for (let i = 0; i < n; i++) bytes[head + i] = 128 + (i % 2 ? 1 : -1);
  return bytes;
}

export function createKeepAlive({doc = document, enabled = () => false} = {}) {
  const win = doc.defaultView;
  let audio = null, url = '', waiting = false, gone = false;
  const touch = ['touchend', 'pointerup', 'click'];
  const unwait = () => { if (!waiting) return; waiting = false; for (const t of touch) doc.removeEventListener(t, retry, true); };
  function retry() { unwait(); start(); }
  function build() {
    if (audio) return audio;
    url = win.URL.createObjectURL(new win.Blob([silentWav()], {type: 'audio/wav'}));
    audio = doc.createElement('audio');
    audio.src = url; audio.loop = true; audio.preload = 'auto'; audio.volume = 0.01;
    audio.setAttribute('playsinline', ''); audio.setAttribute('aria-hidden', 'true');
    audio.style.cssText = 'position:fixed;width:0;height:0;opacity:0;pointer-events:none';
    // Something else (a call, another player) paused it: asked to play again as soon as the page is looked at.
    audio.addEventListener('pause', () => { if (!gone && enabled() && !doc.hidden) start(); });
    doc.body.append(audio);
    try {
      const session = win.navigator.mediaSession;
      if (session && win.MediaMetadata) session.metadata = new win.MediaMetadata({title: 'ST-iPhonie 后台保活', artist: '设置里可以关掉'});
    } catch { /* 没有锁屏播放信息也能保活 */ }
    return audio;
  }
  function start() {
    if (gone || !enabled()) return;
    const el = build();
    let result;
    try { result = el.play(); } catch { result = null; }
    result?.catch?.(() => {
      // Not allowed before the first touch: waited for one.
      if (waiting || gone) return;
      waiting = true;
      for (const t of touch) doc.addEventListener(t, retry, {capture: true, passive: true});
    });
  }
  function stop() {
    unwait();
    if (!audio) return;
    try { audio.pause(); } catch { /* ignore */ }
    audio.remove(); audio = null;
    try { win.URL.revokeObjectURL(url); } catch { /* ignore */ }
    url = '';
    try { if (win.navigator.mediaSession) win.navigator.mediaSession.metadata = null; } catch { /* ignore */ }
  }
  const visible = () => { if (!doc.hidden && enabled() && audio?.paused) start(); };
  doc.addEventListener('visibilitychange', visible);
  return {
    refresh() { if (enabled()) start(); else stop(); },
    dispose() { gone = true; doc.removeEventListener('visibilitychange', visible); stop(); }
  };
}
