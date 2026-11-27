import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const publicRoot = join(root, 'public');

function siteUrl() {
  if (process.env.BLOG_BASE_URL) return new URL(process.env.BLOG_BASE_URL).href;
  if (!process.env.CF_PAGES_URL) return 'http://localhost:8788/';
  const url = new URL(process.env.CF_PAGES_URL);
  const parts = url.hostname.split('.');
  if (process.env.CF_PAGES_BRANCH === 'main' && parts.length === 4 && url.hostname.endsWith('.pages.dev')) {
    url.hostname = parts.slice(1).join('.');
  }
  return url.href;
}

function runHugo() {
  const command = process.env.BLOG_HUGO || 'hugo';
  const args = ['--gc', '--minify', '--baseURL', siteUrl(), '--destination', publicRoot];
  const options = { cwd: root, stdio: 'inherit' };
  let result = spawnSync(command, args, options);
  if (result.error?.code === 'ENOENT' && !process.env.BLOG_HUGO && process.platform === 'win32' && process.env.LOCALAPPDATA) {
    const winget = join(process.env.LOCALAPPDATA, 'Microsoft', 'WinGet', 'Packages');
    const installed = readdirSync(winget, { throwIfNoEntry: false })?.find((directory) => directory.startsWith('Hugo.Hugo.Extended_'));
    if (installed) result = spawnSync(join(winget, installed, 'hugo.exe'), args, options);
  }
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

runHugo();
