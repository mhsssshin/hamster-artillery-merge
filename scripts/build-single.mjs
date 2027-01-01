// Single-file build: inline the JS bundle and favicon into one index.html
// (CrazyGames prefers a single file; also the fallback when a portal rejects .zip).
// Output: dist-single/index.html
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
execFileSync(process.execPath, [join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'build'], {
  cwd: root, stdio: 'inherit',
});

let html = readFileSync(join(root, 'dist', 'index.html'), 'utf8');
const favicon = readFileSync(join(root, 'dist', 'favicon.svg'), 'utf8');
const faviconUri = `data:image/svg+xml,${encodeURIComponent(favicon)}`;
html = html.replaceAll('./favicon.svg', faviconUri);

const scriptMatch = html.match(/<script type="module" crossorigin src="\.\/(assets\/[^"]+)"><\/script>/);
if (!scriptMatch) throw new Error('built script tag not found in dist/index.html');
const js = readFileSync(join(root, 'dist', scriptMatch[1]), 'utf8').replaceAll('</script', '<\\/script');
html = html.replace(scriptMatch[0], `<script type="module">\n${js}\n</script>`);

mkdirSync(join(root, 'dist-single'), { recursive: true });
const out = join(root, 'dist-single', 'index.html');
writeFileSync(out, html);
console.log(`single-file build: ${out} (${(html.length / 1024).toFixed(1)} KiB)`);
