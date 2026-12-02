import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const myumiRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const artifactsDir = path.resolve(myumiRoot, 'artifacts');
const environment = (process.argv[2] || process.env.MYUMI_RELEASE_NAME || 'production')
  .trim()
  .replace(/[^A-Za-z0-9._-]+/g, '-');

const requiredPaths = [
  'package.json',
  'package-lock.json',
  'README.md',
  'tsconfig.base.json',
  '.env.example',
  'shared/package.json',
  'shared/dist',
  'server/package.json',
  'server/dist',
  'server/drizzle',
  'web/package.json',
  'web/dist',
  'deploy',
];

for (const relativePath of requiredPaths) {
  if (!fs.existsSync(path.join(myumiRoot, relativePath))) {
    throw new Error(`required release path is missing: ${relativePath}`);
  }
}

const now = new Date();
const stamp = [
  now.getFullYear(),
  String(now.getMonth() + 1).padStart(2, '0'),
  String(now.getDate()).padStart(2, '0'),
  '-',
  String(now.getHours()).padStart(2, '0'),
  String(now.getMinutes()).padStart(2, '0'),
  String(now.getSeconds()).padStart(2, '0'),
].join('');

fs.mkdirSync(artifactsDir, { recursive: true });
const archivePath = path.join(artifactsDir, `open-myumi-${environment}-${stamp}.tar.gz`);
// Windows 的 GNU tar 会把 'C:\...' 里的冒号解析成远程主机, --force-local 强制按本地路径处理;
// Windows 自带的 bsdtar 没有该选项且本身能正确处理盘符路径, 因此只在 GNU tar 下追加。
const tarVersion = spawnSync('tar', ['--version'], { encoding: 'utf8' });
const isGnuTar = /GNU tar/i.test(tarVersion.stdout || '');
const tarArgs = ['-czf', archivePath];
if (process.platform === 'win32' && isGnuTar) tarArgs.push('--force-local');
tarArgs.push('--exclude=*.map', ...requiredPaths);

const result = spawnSync('tar', tarArgs, {
  cwd: myumiRoot,
  stdio: 'inherit',
});

if (result.error) throw result.error;
if (result.status !== 0) {
  throw new Error(`tar exited with status ${result.status ?? 'unknown'}`);
}

const size = fs.statSync(archivePath).size;
console.log(`[myumi:package] ${environment} -> ${archivePath} (${size} bytes)`);
