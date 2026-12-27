// Build : minifie src/* vers public/* (JS via esbuild, CSS/HTML/SVG par filtres surs).
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'src');
const out = path.join(root, 'public');

const minCss = (css) => css
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/\s+/g, ' ')
  .replace(/\s*([{};,>])\s*/g, '$1')
  .replace(/\s*:\s*/g, ':')
  .replace(/;}/g, '}')
  .trim();

const minHtml = (html) => html
  .replace(/<!--[\s\S]*?-->/g, '')
  .replace(/>\s+</g, '><')
  .replace(/\s{2,}/g, ' ')
  .trim();

const minSvg = (svg) => svg
  .replace(/<!--[\s\S]*?-->/g, '')
  .replace(/>\s+</g, '><')
  .replace(/\s{2,}/g, ' ')
  .trim();

async function buildJs(outfile) {
  let esbuild = null;
  try { esbuild = await import('esbuild'); } catch { /* fallback binaire */ }
  if (esbuild) {
    await esbuild.build({
      entryPoints: [path.join(src, 'game.js')],
      outfile,
      bundle: true,
      minify: true,
      target: 'es2020',
      legalComments: 'none',
    });
    return;
  }
  const relEntry = path.relative(root, path.join(src, 'game.js')).split(path.sep).join('/');
  const relOut = path.relative(root, outfile).split(path.sep).join('/');
  const attempts = [
    process.env.BUN_BIN || process.env.FREEBUFF_BUN,
    'bun',
    process.env.ESBUILD_BIN,
    'esbuild',
  ].filter(Boolean);
  const errors = [];
  for (const bin of attempts) {
    const isBun = /bun(\.exe)?$/i.test(bin);
    const args = isBun
      ? ['build', relEntry, '--minify', '--target=browser', '--outfile=' + relOut]
      : [relEntry, '--minify', '--target=es2020', '--legal-comments=none', '--outfile=' + relOut];
    const r = spawnSync(bin, args, { cwd: root, stdio: 'pipe', encoding: 'utf8' });
    if (r.status === 0) return;
    errors.push(bin + ' -> ' + (r.error ? r.error.message : 'code ' + r.status + ' ' + String(r.stderr || '').slice(0, 200)));
  }
  throw new Error('Minification impossible (npm install pour esbuild, ou bun). ' + errors.join(' | '));
}

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });

await buildJs(path.join(out, 'game.js'));
await writeFile(path.join(out, 'index.html'), minHtml(await readFile(path.join(src, 'index.html'), 'utf8')));
await writeFile(path.join(out, 'style.css'), minCss(await readFile(path.join(src, 'style.css'), 'utf8')));
await writeFile(path.join(out, 'favicon.svg'), minSvg(await readFile(path.join(src, 'favicon.svg'), 'utf8')));
await writeFile(path.join(out, 'menu-bg.svg'), minSvg(await readFile(path.join(src, 'menu-bg.svg'), 'utf8')));
try { await writeFile(path.join(out, 'og.jpg'), await readFile(path.join(src, 'og.jpg'))); } catch (e) { console.warn('og.jpg absent (image Discord)'); }
await writeFile(path.join(out, 'manifest.webmanifest'), JSON.stringify(JSON.parse(await readFile(path.join(src, 'manifest.webmanifest'), 'utf8'))));

console.log('Build OK ->', out);
