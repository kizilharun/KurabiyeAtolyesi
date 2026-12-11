/**
 * GitHub Pages önizlemesi (sunucusuz, statik).
 *   node tools/build_pages.mjs            → dist-pages/ klasörünü üretir
 *   node tools/build_pages.mjs --deploy   → ayrıca gh-pages dalına gönderir
 *
 * Statik sürümde: ürünler derleme anındaki data/products.json'dan okunur, yönetim paneli yoktur,
 * talep formları kayıt yerine WhatsApp mesajı hazırlar. Asıl site için `npm start` (Node sunucusu) kullanılır.
 */
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const BASE = process.env.BASE || '/KurabiyeAtolyesi/';
const out = path.join(root, 'dist-pages');
const run = (cmd, opts = {}) => execSync(cmd, { stdio: 'inherit', cwd: root, ...opts });

fs.rmSync(out, { recursive: true, force: true });
run(`npx vite build --outDir dist-pages --emptyOutDir`, { env: { ...process.env, BASE, VITE_STATIC: '1' } });

// ürün verisi: görsel yolları alt klasöre göre
const data = fs.readFileSync(path.join(root, 'data/products.json'), 'utf8').replaceAll('"/uploads/', `"${BASE}uploads/`);
fs.mkdirSync(path.join(out, 'api'), { recursive: true });
fs.writeFileSync(path.join(out, 'api/products.json'), data);

// yalnızca ürün görselleri (talep fotoğrafları asla)
const seen = new Set([...data.matchAll(/uploads\/([^"]+)"/g)].map((m) => m[1]));
for (const rel of seen) {
  const src = path.join(root, 'uploads', rel);
  if (!fs.existsSync(src) || rel.startsWith('requests/')) continue;
  const dst = path.join(out, 'uploads', rel);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
}
fs.writeFileSync(path.join(out, '.nojekyll'), '');
console.log(`\n✓ dist-pages hazır (${seen.size} ürün görseli)`);

if (process.argv.includes('--deploy')) {
  const remote = execSync('git remote get-url origin', { cwd: root }).toString().trim();
  const name = execSync('git config user.name', { cwd: root }).toString().trim();
  const email = execSync('git config user.email', { cwd: root }).toString().trim();
  const g = (cmd) => run(cmd, { cwd: out });
  g('git init -q -b gh-pages');
  g(`git config user.name "${name}"`);
  g(`git config user.email "${email}"`);
  g('git add -A');
  g('git commit -q -m "GitHub Pages önizlemesi"');
  g(`git push -q -f "${remote}" gh-pages`);
  fs.rmSync(path.join(out, '.git'), { recursive: true, force: true });
  console.log('✓ gh-pages dalına gönderildi');
}
