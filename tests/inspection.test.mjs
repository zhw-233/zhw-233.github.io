import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { hexColor, layoutGaps, preferredBox, sourcePath, spacing } from '../src/lib/inspection.ts';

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

test('the inspector only reports the gap axes used by visible flex items', () => {
  const style = { display: 'flex', flexDirection: 'column', flexWrap: 'wrap', columnGap: '6px', rowGap: '6px' };
  const heading = { left: 0, right: 64, top: 0, bottom: 36 };
  const filters = { left: 0, right: 195, top: 42, bottom: 86 };
  const sibling = { left: 210, right: 320, top: 0, bottom: 36 };
  assert.deepEqual(layoutGaps(style, [heading, filters], 324), { columnGap: 0, rowGap: 6 });
  assert.deepEqual(layoutGaps(style, [heading], 324), { columnGap: 0, rowGap: 0 });
  const row = { ...style, flexDirection: 'row', columnGap: '16px' };
  assert.deepEqual(layoutGaps(row, [heading, sibling], 324), { columnGap: 16, rowGap: 0 });
  assert.deepEqual(layoutGaps(row, [heading, sibling, filters], 324), { columnGap: 16, rowGap: 6 });
  assert.deepEqual(layoutGaps({ ...row, display: 'block' }, [heading, filters], 324), { columnGap: 0, rowGap: 0 });
});

test('mobile grid gaps use resolved track widths and visible rows', () => {
  const style = { display: 'grid', flexDirection: 'row', flexWrap: 'nowrap', gridTemplateColumns: '267.3px 48.6px',
    columnGap: 'min(2.5%, 12px)', rowGap: '10px' };
  const name = { left: 0, right: 267.3, top: 0, bottom: 40 };
  const icon = { left: 275.4, right: 324, top: 0, bottom: 40 };
  const summary = { left: 0, right: 324, top: 50, bottom: 75 };
  assert.deepEqual(layoutGaps(style, [icon, name, summary], 324), { columnGap: 8, rowGap: 10 });
  assert.deepEqual(layoutGaps(style, [summary], 324), { columnGap: 0, rowGap: 0 });
});

test('inspector replaces a hidden bookmark with a visible target outside the toolbar', () => {
  const box = (top, bottom, hidden = false) => ({
    hidden, getBoundingClientRect: () => ({ top, bottom, left: 20, right: 300 }),
  });
  const toolbar = { top: 580, bottom: 700, left: 12, right: 308 };
  const bookmark = box(180, 224, true);
  const clipped = box(-280, 12);
  const covered = box(570, 700);
  const row = box(330, 446);
  const footer = box(500, 558);
  assert.equal(preferredBox([bookmark, clipped, covered, row], toolbar, 720), row);
  assert.equal(preferredBox([clipped, covered, footer], toolbar, 720), footer);
  assert.equal(preferredBox([bookmark], toolbar, 720), undefined);
  assert.equal(preferredBox([box(0, 150, 'until-found'), row], toolbar, 720), row);
  assert.equal(preferredBox([box(-100, 0), box(590, 650), box(750, 800)], toolbar, 720), undefined);
  const sidebar = { top: 76, bottom: 450, left: 360, right: 540 };
  assert.equal(preferredBox([bookmark, row, footer], sidebar, 720), row);
});
