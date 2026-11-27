import assert from 'node:assert/strict';
import { createCipheriv, createHash, randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { createWorker } from '../assets/pages/worker.mjs';

const origin = 'https://example.pages.dev';
const key = '0123456789abcdef'.repeat(4);
const hash = createHash('sha256').update(key).digest('hex');
const privateText = 'A private travel diary';

function encrypted(path, type, source) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', Buffer.from(key, 'hex'), nonce);
  cipher.setAAD(Buffer.from(path));
  const content = Buffer.concat([cipher.update(source), cipher.final(), cipher.getAuthTag()]);
  return [type, nonce.toString('base64'), content.toString('base64')];
}

const files = {
  '/together/': encrypted('/together/', 'text/html; charset=utf-8', privateText),
  '/together/map.json': encrypted('/together/map.json', 'application/json', '[]'),
  '/together/wrong-path.json': encrypted('/together/other.json', 'application/json', '[]'),
};
const env = { ASSETS: { fetch: () => new Response('Public blog') } };
const worker = createWorker(files, hash);
const request = (path, options) => worker.fetch(new Request(origin + path, options), env);
const redeem = (token, from = origin) => request('/invite/', {
  method: 'POST', headers: { Origin: from, 'Content-Type': 'text/plain' }, body: token,
});

test('private pages and map assets require an invitation session', async () => {
  for (const path of ['/together/', '/together/map.json']) {
    const response = await request(path);
    assert.equal(response.status, 404);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
  }
  assert.equal(await (await request('/posts/')).text(), 'Public blog');
});

test('the special link can open a private session without putting the key in navigation', async () => {
  assert.equal((await request('/invite/')).status, 200);
  const response = await redeem(key);
  assert.equal(response.status, 204);
  const cookie = response.headers.get('set-cookie');
  assert.match(cookie, /^__Host-together=/);
  assert.match(cookie, /; Secure; HttpOnly; SameSite=Strict/);
  const headers = { Cookie: cookie.split(';')[0] };
  const page = await request('/together/', { headers });
  assert.equal(await page.text(), privateText);
  assert.equal(page.headers.get('x-robots-tag'), 'noindex, nofollow, noarchive');
  assert.equal(await (await request('/together/map.json', { headers })).text(), '[]');
  assert.equal((await request('/together/wrong-path.json', { headers })).status, 404);
});

test('wrong keys and cross-origin requests cannot create a session', async () => {
  for (const response of [await redeem('a'.repeat(64)), await redeem(key, 'https://another.example')]) {
    assert.equal(response.status, 404);
    assert.equal(response.headers.get('set-cookie'), null);
  }
});
