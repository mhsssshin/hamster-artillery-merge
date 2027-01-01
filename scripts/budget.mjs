// Bundle budget gate (ARCHITECTURE §10.1): initial transfer <= 1.5MB gzip,
// hard cap 2.0MB; CrazyGames build limit 20MB. Run after `npm run build`.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
if (!existsSync(dist)) {
  console.error('dist/ missing: run npm run build first');
  process.exit(1);
}
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]);
let raw = 0;
let gz = 0;
for (const file of walk(dist)) {
  const data = readFileSync(file);
  raw += data.length;
  gz += gzipSync(data).length;
  console.log(`${file.slice(root.length + 1)}  ${(statSync(file).size / 1024).toFixed(1)} KiB  gzip ${(gzipSync(data).length / 1024).toFixed(1)} KiB`);
}
console.log(`dist total ${(raw / 1024).toFixed(1)} KiB raw, ${(gz / 1024).toFixed(1)} KiB gzip`);
const single = join(root, 'dist-single', 'index.html');
if (existsSync(single)) {
  const data = readFileSync(single);
  console.log(`dist-single/index.html ${(data.length / 1024).toFixed(1)} KiB raw, ${(gzipSync(data).length / 1024).toFixed(1)} KiB gzip`);
}
if (gz > 2.0 * 1024 * 1024) { console.error('FAIL: over 2.0MB gzip hard cap'); process.exit(1); }
if (raw > 20 * 1024 * 1024) { console.error('FAIL: over CrazyGames 20MB build limit'); process.exit(1); }
console.log(gz > 1.5 * 1024 * 1024 ? 'WARN: over 1.5MB gzip target' : 'budget OK');
