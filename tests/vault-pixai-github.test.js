import test from 'node:test';
import assert from 'node:assert/strict';
import {cleanVaultKeys, VAULT_ENGINES} from '../core/key-vault.js';
test('保险箱也收 PixAI 和图床 token', () => {
  assert.ok(VAULT_ENGINES.includes('pixai') && VAULT_ENGINES.includes('github'));
  const out = cleanVaultKeys({pixai: 'sk-abcdefghijklmnop', github: 'ghp_abcdefghijklmnopqrstuvwxyz', nope: 'x'});
  assert.deepEqual(Object.keys(out).sort(), ['github', 'pixai']);
});
