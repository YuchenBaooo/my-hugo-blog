import { createCipheriv, createHash, randomBytes } from 'node:crypto';
import { readdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const privateRoot = join(root, 'surprise');
const inviteFile = join(root, '.together-link.txt');
const output = join(root, 'assets', 'pages', 'surprise.enc.json');
const types = {
  html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8',
  json: 'application/json; charset=utf-8', webp: 'image/webp', woff2: 'font/woff2',
};

const names = ['index.html', 'app.css', 'app.js', 'map.json'];
names.push(...(await readdir(join(privateRoot, 'media'))).map((name) => `media/${name}`));
const assets = await Promise.all(names.map(async (name) => {
  const type = types[name.split('.').at(-1)];
  if (!type) throw new Error(`Unsupported private asset format: ${name}`);
  const route = name === 'index.html' ? '/together/' : `/together/${name}`;
  return [route, { type, bytes: await readFile(join(privateRoot, name)) }];
}));

let link;
try {
  link = (await readFile(inviteFile, 'utf8')).trim();
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
  const existing = await readFile(output).catch((readError) => {
    if (readError.code !== 'ENOENT') throw readError;
    return null;
  });
  if (existing) throw new Error('Restore .together-link.txt before repacking an existing surprise');
  link = `/invite/#${randomBytes(32).toString('hex')}`;
  await writeFile(inviteFile, `${link}\n`, { flag: 'wx', mode: 0o600 });
}

const key = link.match(/(?:^|\/)invite\/#([a-f0-9]{64})$/)?.[1];
if (!key) throw new Error('Invalid invitation in .together-link.txt');
const secret = Buffer.from(key, 'hex');
const hash = createHash('sha256').update(key).digest('hex');
const files = Object.fromEntries(assets.map(([route, { type, bytes }]) => {
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', secret, nonce);
  cipher.setAAD(Buffer.from(route));
  const encrypted = Buffer.concat([cipher.update(bytes), cipher.final(), cipher.getAuthTag()]);
  return [route, [type, nonce.toString('base64'), encrypted.toString('base64')]];
}));

const temporary = `${output}.${randomBytes(8).toString('hex')}.tmp`;
await writeFile(temporary, `${JSON.stringify({ hash, files })}\n`, { flag: 'wx' });
await rename(temporary, output);
console.log(`Packed ${assets.length} encrypted files.`);
