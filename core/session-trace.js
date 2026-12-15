// (fork) 页面莫名重新载入时，日志里留一行：上次页面是怎么结束的。只记时间和类型，不记任何聊天或密钥内容。
// 原理：每次启动写 {clean:false}；页面正常关闭/刷新（pagehide）时改成 {clean:true}；被系统直接结束的页面来不及改。
// 下一次启动读到 clean:false，就说明上一次是被系统结束或崩溃；读到 clean:true 说明是页面自己关闭、刷新或跳转。
const KEY = 'sttts.session-trace';

/** Reads and rewrites the trace; returns the sentence for the log (or '' when there is nothing to say). */
export function sessionTrace({storage, now = Date.now(), navigation = '', hostname = ''} = {}) {
  let previous = null;
  try { previous = JSON.parse(storage?.getItem(KEY) || 'null'); } catch { /* 读不到就当第一次 */ }
  const write = value => { try { storage?.setItem(KEY, JSON.stringify(value)); } catch { /* 存储不可用 */ } };
  write({started: now, hidden: 0, clean: false});
  const ago = ms => ms < 90_000 ? `${Math.round(ms / 1000)} 秒` : `${Math.round(ms / 60_000)} 分钟`;
  const nav = {reload: '刷新', navigate: '新打开', back_forward: '前进/后退', prerender: '预渲染'}[navigation] || navigation || '未知';
  let text = '';
  if (previous && typeof previous.started === 'number') {
    const lived = previous.hidden && previous.hidden > previous.started ? `，最后一次切到后台在上次启动后 ${ago(previous.hidden - previous.started)}` : '';
    text = previous.clean
      ? `页面重新载入（${nav}）：上一次是页面自己关闭或刷新的${lived}`
      : `页面重新载入（${nav}）：上一次没有正常关闭，多半是被系统结束或崩溃${previous.hidden ? `；它最后一次切到后台在 ${ago(now - previous.hidden)} 前` : ''}${lived}`;
    if (previous.started && now - previous.started >= 0) text += `；上一次已开了 ${ago(now - previous.started)}`;
  }
  return {text, write: patch => write({started: now, hidden: 0, clean: false, ...patch})};
}

/** Wires the trace to a window; `report(text)` writes the log line. Returns the cleanup. */
export function installSessionTrace(win, report) {
  let storage = null;
  try { storage = win.localStorage; } catch { return () => {}; }
  let navigation = '';
  try { navigation = win.performance?.getEntriesByType?.('navigation')?.[0]?.type || ''; } catch { /* 没有 */ }
  const started = Date.now();
  const trace = sessionTrace({storage, now: started, navigation});
  if (trace.text) { try { report(trace.text); } catch { /* 日志不可用 */ } }
  let hidden = 0;
  const hide = () => { hidden = Date.now(); trace.write({hidden, clean: false}); };
  const visible = () => { if (win.document?.visibilityState === 'hidden') hide(); else trace.write({hidden: 0, clean: false}); };
  const leave = () => trace.write({hidden, clean: true});
  win.addEventListener('pagehide', leave);
  win.document?.addEventListener('visibilitychange', visible);
  return () => { win.removeEventListener('pagehide', leave); win.document?.removeEventListener('visibilitychange', visible); };
}
