import test from 'node:test';
import assert from 'node:assert/strict';
import {silentWav, createKeepAlive} from '../keep-alive.js';

test('silentWav is a valid 1-second WAV that is nearly silent', () => {
  const b = silentWav(), text = (at, n) => String.fromCharCode(...b.slice(at, at + n));
  assert.equal(text(0, 4), 'RIFF'); assert.equal(text(8, 4), 'WAVE'); assert.equal(text(36, 4), 'data');
  assert.equal(new DataView(b.buffer).getUint32(40, true), b.length - 44);
  assert.ok([...b.slice(44)].every(v => v === 127 || v === 129));
});

test('keep-alive starts when on, waits for a touch when the browser refuses, stops when off', async () => {
  const listeners = {}, played = [];
  let refuse = true, on = true;
  const audio = {style: {}, attrs: {}, setAttribute() {}, addEventListener() {}, remove() { this.gone = true; }, pause() { this.paused = true; }, paused: true,
    play() { played.push(1); return refuse ? Promise.reject(new Error('NotAllowedError')) : Promise.resolve(); }};
  const doc = {hidden: false, body: {append() {}}, createElement: () => audio,
    addEventListener: (t, f) => { (listeners[t] ||= []).push(f); }, removeEventListener: (t, f) => { listeners[t] = (listeners[t] || []).filter(x => x !== f); },
    defaultView: {URL: {createObjectURL: () => 'blob:x', revokeObjectURL() {}}, Blob: class {}, navigator: {}, MediaMetadata: class {}}};
  const keep = createKeepAlive({doc, enabled: () => on});
  keep.refresh(); await new Promise(r => setTimeout(r, 0));
  assert.equal(played.length, 1);
  assert.equal(listeners.touchend?.length, 1, 'waits for the first touch');
  refuse = false; listeners.touchend[0](); await new Promise(r => setTimeout(r, 0));
  assert.equal(played.length, 2); assert.equal(listeners.touchend.length, 0);
  on = false; keep.refresh(); assert.equal(audio.gone, true);
  keep.dispose();
});
