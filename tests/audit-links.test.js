const fs = require('fs');
const path = require('path');
const assert = require('assert');

const ROOT = path.resolve(__dirname, '..');
const htmlFiles = [
  'index.html',
  'web/index.html',
  'web/host.html',
  'web/qr-studio.html',
  'web/checkin.html',
  'web/display.html',
  'web/guide.html'
];

// 1. Verify every local href & src resolves to a real file, and no prod page links to spike.html
for (const rel of htmlFiles) {
  const full = path.join(ROOT, rel);
  assert.ok(fs.existsSync(full), `Missing HTML file: ${rel}`);
  const html = fs.readFileSync(full, 'utf8');
  const dir = path.dirname(full);

  const refs = [...html.matchAll(/\b(?:href|src)="([^"]+)"/g)].map(m => m[1]);
  for (const ref of refs) {
    if (/^(https?:|mailto:|tel:|data:|#)/i.test(ref)) continue;
    const cleanRef = ref.split('#')[0].split('?')[0];
    if (!cleanRef) continue;
    assert.ok(!cleanRef.includes('spike.html'), `Production page ${rel} should not link to spike.html`);
    const resolved = path.resolve(dir, cleanRef);
    assert.ok(fs.existsSync(resolved), `Broken link in ${rel}: ${ref} -> ${resolved}`);
  }
}

// 2. Verify every $('#id') selector in controller JS exists as id="..." in its HTML
const pairs = [
  ['web/qr-studio.html', 'web/js/studio-ui.js'],
  ['web/checkin.html', 'web/js/checkin.js'],
  ['web/host.html', 'web/js/host.js']
];

for (const [htmlRel, jsRel] of pairs) {
  const html = fs.readFileSync(path.join(ROOT, htmlRel), 'utf8');
  const js = fs.readFileSync(path.join(ROOT, jsRel), 'utf8');
  const idsInHtml = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
  const idsInJs = new Set([...js.matchAll(/\$\(\s*['"]#([A-Za-z0-9_-]+)['"]\s*\)/g)].map(m => m[1]));
  for (const id of idsInJs) {
    assert.ok(idsInHtml.has(id), `Missing id="${id}" in ${htmlRel} (referenced by ${jsRel})`);
  }
}

console.log('OK: Audit link, asset và DOM ID đều hợp lệ (0 broken links)');
