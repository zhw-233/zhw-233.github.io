import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { hexColor, sourcePath, spacing } from '../src/lib/inspection.ts';

test('all static inspector targets point to real component files', () => {
  const files = readdirSync('src', { recursive: true }).filter(path => path.endsWith('.astro'));
  const targets = new Set();
  for (const file of files) {
    const text = readFileSync(join('src', file), 'utf8');
    for (const [, path] of text.matchAll(/data-source="([^"]+)"/g)) targets.add(path);
  }
  assert.ok(targets.has('components/ProjectRow.astro'));
  for (const path of targets) {
    assert.equal(decodeURIComponent(sourcePath(path)), path);
    assert.ok(existsSync(join('src', path)), path);
  }
});

test('GitHub source links encode individual segments and stay under known source folders', () => {
  assert.equal(sourcePath('pages/blog/[...id].astro'), 'pages/blog/%5B...id%5D.astro');
  assert.equal(sourcePath('content/blog/a b/#1.md'), 'content/blog/a%20b/%231.md');
  for (const path of ['../main', 'components/../x.astro', 'content/private/blog.md', 'https://example.org/a.astro']) {
    assert.equal(sourcePath(path), undefined);
  }
});

test('inspector converts the site palette to hex and formats CSS padding in order', () => {
  assert.equal(hexColor('rgb(14, 31, 255)'), '#0E1FFF');
  assert.equal(hexColor('rgb(0,0,0)'), '#000000');
  assert.equal(spacing(8, 8, 8, 8), '8');
  assert.equal(spacing(18, 0, 18, 0), '18 0');
  assert.equal(spacing(44, 0, 48, 0), '44 0 48');
  assert.equal(spacing(1.7, 5, 12.2, 6), '2 5 12 6');
});
