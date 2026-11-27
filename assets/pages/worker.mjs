const cookieName = '__Host-together';
const hexKey = /^[a-f0-9]{64}$/;
const encoder = new TextEncoder();

const protectedHeaders = {
  'Cache-Control': 'private, no-store',
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
};

const invitePage = `<!doctype html>
<html lang="zh-CN">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>打开邀请</title><link rel="stylesheet" href="/invite.css"><script src="/invite.js" defer></script></head>
<body><main><p aria-hidden="true" class="seal">✦</p><h1>打开邀请</h1>
<p id="message" role="status">请用收到的完整链接打开。</p></main></body></html>`;

const inviteScript = `
const key = window.location.hash.slice(1);
const message = document.querySelector('#message');
if (key) {
  window.history.replaceState(null, '', '/invite/');
  message.textContent = '正在打开…';
  fetch('/invite/', { method: 'POST', body: key, cache: 'no-store' })
    .then((response) => {
      if (response.status === 204) window.location.replace('/together/');
      else message.textContent = '这条邀请无法打开，请确认链接完整。';
    })
    .catch(() => { message.textContent = '连接失败，请用邀请链接重试。'; });
}`;

const inviteStyles = `
:root{font-family:system-ui,sans-serif;color:#183a33;background:#f6f3e9;color-scheme:light}
body{margin:0;min-height:100dvh;display:grid;place-items:center;padding:1rem;box-sizing:border-box;text-align:center}
main{width:min(23rem,100%);box-sizing:border-box;padding:2.5rem 1.5rem;border-radius:1.5rem;background:#fffdf6;border:1px solid #e5dfd1}
h1{font-family:Georgia,'Songti SC',serif;margin:.7rem 0}
p{margin:0;line-height:1.6}.seal{font-size:2rem;color:#96754a}`;

function respond(body, status, type = 'text/plain; charset=utf-8', extra = {}) {
  return new Response(body, {
    status,
    headers: { ...protectedHeaders, 'Content-Type': type, ...extra },
  });
}

const missing = () => respond('Not found', 404);

async function matchesKey(key, expected) {
  if (!hexKey.test(key) || !hexKey.test(expected)) return false;
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(key));
  const actual = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
  let difference = 0;
  for (let index = 0; index < actual.length; index++) {
    difference |= actual.charCodeAt(index) ^ expected.charCodeAt(index);
  }
  return difference === 0;
}

async function readKey(request) {
  if (!request.body || Number(request.headers.get('Content-Length')) > 64) return '';
  const reader = request.body.getReader();
  const bytes = new Uint8Array(64);
  let length = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (length + value.length > bytes.length) {
        await reader.cancel();
        return '';
      }
      bytes.set(value, length);
      length += value.length;
    }
    return length === bytes.length ? new TextDecoder().decode(bytes) : '';
  } finally {
    reader.releaseLock();
  }
}

function sessionKey(request) {
  const cookies = request.headers.get('Cookie') ?? '';
  return cookies.match(/(?:^|;\s*)__Host-together=([a-f0-9]{64})(?:;|$)/)?.[1] ?? '';
}

function decodeAsset(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

async function decryptAsset(key, pathname, nonce, ciphertext) {
  const raw = new Uint8Array(32);
  for (let index = 0; index < raw.length; index++) raw[index] = Number.parseInt(key.slice(2 * index, 2 * index + 2), 16);
  const cipher = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
  return crypto.subtle.decrypt({
    name: 'AES-GCM', iv: decodeAsset(nonce), additionalData: encoder.encode(pathname),
  }, cipher, decodeAsset(ciphertext));
}

export function createWorker(files, hash) {
  return {
    async fetch(request, env) {
      const { origin, pathname } = new URL(request.url);
      const { method } = request;
      const canRead = method === 'GET' || method === 'HEAD';
      const headOnly = method === 'HEAD';
      if (pathname === '/invite/' || pathname === '/invite') {
        if (canRead) return respond(headOnly ? null : invitePage, 200, 'text/html; charset=utf-8');
        if (method !== 'POST' || request.headers.get('Origin') !== origin) return missing();
        const key = await readKey(request);
        if (!await matchesKey(key, hash)) return missing();
        return respond(null, 204, undefined, {
          'Set-Cookie': `${cookieName}=${key}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=2592000`,
        });
      }
      if (pathname === '/invite.js' && canRead) {
        return respond(headOnly ? null : inviteScript, 200, 'text/javascript; charset=utf-8');
      }
      if (pathname === '/invite.css' && canRead) {
        return respond(headOnly ? null : inviteStyles, 200, 'text/css; charset=utf-8');
      }
      if (pathname === '/together' || pathname.startsWith('/together/')) {
        const key = sessionKey(request);
        if (!canRead || !await matchesKey(key, hash)) return missing();
        if (pathname === '/together') return respond(null, 308, undefined, { Location: '/together/' });
        if (!Object.hasOwn(files, pathname)) return missing();
        const [type, nonce, ciphertext] = files[pathname];
        if (headOnly) return respond(null, 200, type);
        try {
          return respond(await decryptAsset(key, pathname, nonce, ciphertext), 200, type);
        } catch {
          return missing();
        }
      }
      return env.ASSETS.fetch(request);
    },
  };
}
