import test from 'node:test';
import assert from 'node:assert/strict';
const revoked = [];
let n = 0;
globalThis.URL.createObjectURL = () => 'blob:x/' + (++n);
globalThis.URL.revokeObjectURL = u => revoked.push(u);
const {loadLocalPicture, loadFullPicture, localPictureSrc, fullPictureSrc, SHOWN_MAX, FULL_MAX} = await import('../core/local-pictures.js');
const photoCalls = [];
const source = {getPhoto: async id => { photoCalls.push(id); return {blob: new Blob(['full' + id])}; }, preview: async id => id.startsWith('np') ? null : new Blob(['pre' + id])};

test('气泡用中等尺寸图，没有才读原图', async () => {
  assert.equal(await loadLocalPicture('album:p1', source), true);
  assert.ok(localPictureSrc('album:p1').startsWith('blob:'));
  assert.deepEqual(photoCalls, []);
  assert.equal(await loadLocalPicture('album:np1', source), true);
  assert.deepEqual(photoCalls, ['np1']);
});
test('读过的地址有上限，超出的放掉最旧的', async () => {
  revoked.length = 0;
  for (let i = 0; i < SHOWN_MAX + 5; i++) await loadLocalPicture('album:q' + i, source);
  assert.equal(localPictureSrc('album:q0'), '');
  assert.ok(localPictureSrc('album:q' + (SHOWN_MAX + 4)));
  assert.ok(revoked.length >= 5);
});
test('原图只留最近几张，读原图不走预览', async () => {
  photoCalls.length = 0;
  for (let i = 0; i < FULL_MAX + 2; i++) await loadFullPicture('album:f' + i, source);
  assert.equal(photoCalls.length, FULL_MAX + 2);
  assert.equal(fullPictureSrc('album:f0'), '');
  assert.ok(fullPictureSrc('album:f' + (FULL_MAX + 1)));
});
test('相册里没有的图记为已丢失', async () => {
  const none = {getPhoto: async () => null};
  assert.equal(await loadLocalPicture('album:gone1', none), false);
  assert.equal(await loadLocalPicture('album:gone1', none), false);
});
