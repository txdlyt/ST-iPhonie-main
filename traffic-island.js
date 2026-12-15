// 流量小浮层：酒馆页顶部一个小药丸，实时显示下载/上传速度；点一下展开，看今天、近 7 天、累计和分类。
// ✕ 等于把设置里的「流量小浮层」关掉，到设置里再打开。统计在 core/traffic.js，这里只管显示和接浏览器的资源计时。

import {joinStack, stackTop} from './island-stack.js';
import {createTraffic, KINDS, bytesText} from './core/traffic.js';

const KEY = 'sttts.traffic', PLACE = 'sttts.trafficIsland.place';
const speedText = n => `${bytesText(n)}/s`;
// 数字、K/M/G 前缀（B 没有前缀就留空）各占固定位置；「B/s」写死在页面里，永远在同一个地方。
const parts = n => { const [num, unit = 'B'] = bytesText(n).split(' '); return [num.length > 4 ? String(Math.round(Number(num))) : num, unit.length > 1 ? unit[0] : '']; };

export function createTrafficIsland({doc = document, phoneOpen = () => false, enabled = () => true, off = () => {}} = {}) {
  const win = doc.defaultView;
  const store = win.localStorage;
  let el = null, expanded = false, timer = 0, leave = () => {}, observer = null, place = null, drag = null, moved = false;
  try { place = JSON.parse(store.getItem(PLACE) || 'null'); } catch { /* 默认在顶部中间 */ }
  const traffic = createTraffic({
    load: () => { try { return JSON.parse(store.getItem(KEY) || 'null'); } catch { return null; } },
    save: data => { try { store.setItem(KEY, JSON.stringify(data)); } catch { /* 存储不可用时只统计本次 */ } },
    change: () => schedule(),
  });
  function build() {
    el = doc.createElement('div');
    el.className = 'sttts-traffic-island';
    el.setAttribute('role', 'region');
    el.setAttribute('aria-label', '流量');
    el.innerHTML = `<button type="button" class="ti-pill" data-ti="toggle" aria-label="流量，点一下展开"><span class="ti-c ti-u"><b data-ti-up-n></b><small><span data-ti-up-p></span>B/S</small></span><span class="ti-c ti-d"><b data-ti-down-n></b><small><span data-ti-down-p></span>B/S</small></span></button>
      <div class="ti-card"><div class="ti-head"><b data-ti="toggle" aria-label="收起">流量 ⌃</b><span><button type="button" data-ti="reset">清零</button><button type="button" data-ti="close" aria-label="关掉流量浮层（到设置里再打开）">✕</button></span></div>
      <div class="ti-live" data-ti-live></div><div class="ti-rows" data-ti-rows></div><small data-ti-note></small></div>`;
    doc.body.append(el);
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-ti]'); if (!b || moved) return;
      const act = b.dataset.ti;
      if (act === 'toggle') { expanded = !expanded; el.dataset.expanded = expanded ? '1' : ''; render(); win.requestAnimationFrame(where); }
      else if (act === 'reset') { if (win.confirm('把今天和累计的流量都清零？')) { traffic.reset(); render(); } }
      else if (act === 'close') { expanded = false; el.dataset.expanded = ''; off(); refresh(); }
    });
    el.addEventListener('pointerdown', e => {
      if (e.button > 0 || e.target.closest('.ti-head button')) return;
      const r = el.getBoundingClientRect();
      drag = {id: e.pointerId, dx: e.clientX - (r.left + r.width / 2), dy: e.clientY - r.top, x0: e.clientX, y0: e.clientY, live: false};
      try { el.setPointerCapture(e.pointerId); } catch { /* 已经松手 */ }
    });
    el.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.id) return;
      if (!drag.live && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 6) return;
      drag.live = true; moved = true; el.dataset.dragging = '';
      place = {cx: (e.clientX - drag.dx) / win.innerWidth, y: (e.clientY - drag.dy) / win.innerHeight};
      where();
    });
    const drop = e => {
      if (!drag || e.pointerId !== drag.id) return;
      const was = drag.live; drag = null; delete el.dataset.dragging;
      try { el.releasePointerCapture(e.pointerId); } catch { /* 已经松手 */ }
      if (was) { try { store.setItem(PLACE, JSON.stringify(place)); } catch { /* 位置只在本次有效 */ } win.setTimeout(() => { moved = false; }, 0); }
    };
    el.addEventListener('pointerup', drop); el.addEventListener('pointercancel', drop);
    leave = joinStack({el, order: 5, free: () => !placed(), place: where});
  }
  const placed = () => place && Number.isFinite(place.cx) && Number.isFinite(place.y);
  /** 位置：拖过的按中心点（比例）记住，没拖过的在顶部中间、排在别的小岛下面。 */
  function where() {
    if (!el) return;
    el.style.transform = 'translateX(-50%)';
    if (!placed()) { el.style.left = '50%'; el.style.top = stackTop(el); return; }
    const w = el.offsetWidth || 120, h = el.offsetHeight || 26, vw = win.innerWidth, vh = win.innerHeight;
    el.style.left = Math.min(vw - w / 2 - 6, Math.max(w / 2 + 6, place.cx * vw)) + 'px';
    el.style.top = Math.min(vh - h - 6, Math.max(6, place.y * vh)) + 'px';
  }
  const set = (sel, text) => { const n = el.querySelector(sel); if (n.textContent !== text) n.textContent = text; };
  function render() {
    timer = 0;
    if (!el || el.hidden) return;
    const s = traffic.speed();
    for (const [key, value] of [['down', s.down], ['up', s.up]]) { const [num, prefix] = parts(value); set(`[data-ti-${key}-n]`, num); set(`[data-ti-${key}-p]`, prefix); }
    el.classList.toggle('ti-idle', !s.down && !s.up);
    if (expanded) {
      const snap = traffic.snapshot(), line = (name, o, cls = '') => `<div class="${cls}"><span class="k">${name}</span><span class="v"><span class="ti-d">↓ ${bytesText(o.down)}</span><span class="ti-u">↑ ${bytesText(o.up)}</span></span></div>`;
      el.querySelector('[data-ti-live]').innerHTML = line('现在', {down: s.down, up: s.up}).replace(/B</g, 'B/s<').replace(/\/s\/s/g, '/s');
      const kinds = Object.entries(KINDS).map(([k, name]) => { const v = snap.today[k] || [0, 0]; return v[0] || v[1] ? line(name, {down: v[0], up: v[1]}, 'sub') : ''; }).join('');
      el.querySelector('[data-ti-rows]').innerHTML = line('今天', snap.total, 'main') + kinds + line('近 7 天', snap.week) + line('累计', snap.all);
      set('[data-ti-note]', `累计从 ${new Date(snap.since).toLocaleDateString()} 起；只数插件自己的请求；${snap.unknown ? `有 ${snap.unknown} 次请求浏览器没给大小（跨域），没算进去；` : ''}命中缓存的算 0。`);
    }
    if (s.down || s.up) schedule(1500);
  }
  function schedule(ms = 500) { if (timer || !el) return; timer = win.setTimeout(render, ms); }
  /** 手机面板开着、或被收起时不显示。 */
  function refresh() {
    if (!el) return;
    let on = true; try { on = enabled(); } catch { /* 读不到设置就显示 */ }
    const hide = !on || phoneOpen();
    if (el.hidden !== hide) el.hidden = hide;
    if (!hide) { render(); where(); }
  }
  if (typeof win.PerformanceObserver === 'function') {
    try { observer = new win.PerformanceObserver(list => { for (const e of list.getEntries()) { try { traffic.entry(e); } catch { /* 一条算错不影响别的 */ } } }); observer.observe({type: 'resource'}); } catch { observer = null; }
  }
  build(); refresh();
  const onHide = () => traffic.flush();
  win.addEventListener('pagehide', onHide);
  return {
    traffic, refresh,
    dispose() { observer?.disconnect(); win.removeEventListener('pagehide', onHide); win.clearTimeout(timer); traffic.flush(); leave(); el?.remove(); el = null; },
  };
}
