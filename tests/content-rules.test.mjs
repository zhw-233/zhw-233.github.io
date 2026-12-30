import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { escapeUTF8 } from 'entities';
import sharp from 'sharp';
import config from '../astro.config.mjs';
import { parseSrcset, rewriteRawHtmlUrls, rewriteSrcset } from '../scripts/html-elements.mjs';
import {
  entryIdFromFile,
  hasVisibleText,
  isSafePublicAssetPath,
  normalizeShareText,
  tocSections,
  withUniqueIds,
} from '../src/lib/content-rules.ts';
import { comparisonSizes } from '../src/lib/project-media.ts';

test('Astro fails the build on conflicting prerendered routes or content slugs', () => {
  assert.equal(config.prerenderConflictBehavior, 'error');
});

test('entryIdFromFile rejects frontmatter slug, reserved index names and URL-ambiguous characters', () => {
  assert.equal(entryIdFromFile({ entry: 'hello-world.md', data: {} }), 'hello-world');
  assert.equal(entryIdFromFile({ entry: 'notes/first-post.md', data: {} }), 'notes/first-post');
  assert.equal(entryIdFromFile({ entry: '🚀.md', data: {} }), '🚀');
  assert.throws(() => entryIdFromFile({ entry: 'hello.md', data: { slug: 'other' } }), /slug/);
  for (const bad of ['index.md', 'INDEX.md', 'notes/index.md', '../escape.md', '.md', 'a#b.md', 'a?b.md', '100%.md']) {
    assert.throws(() => entryIdFromFile({ entry: bad, data: {} }), bad);
  }
});

test('withUniqueIds rejects case-insensitive ID collisions including pre-populated store entries', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'unique-ids-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const first = join(dir, 'first.md');
  const second = join(dir, 'second.md');
  writeFileSync(first, 'a');
  writeFileSync(second, 'b');

  const fakeLoader = {
    name: 'fake',
    async load(context) {
      await context.parseData({ id: 'hello-world', data: {}, filePath: first });
      await context.parseData({ id: 'hello-world', data: {}, filePath: first });
      await context.parseData({ id: 'Hello-World', data: {}, filePath: second });
    },
  };
  await assert.rejects(
    () => withUniqueIds(fakeLoader).load({
      collection: 'blog',
      store: new Map(),
      config: { root: new URL('file://' + dir + '/') },
      parseData: async input => input.data,
    }),
    /冲突的内容 ID/,
  );

  // Even when a cached store already has colliding entries and parseData is skipped, load must fail.
  const cachedStore = new Map([
    ['hello-world', { id: 'hello-world', filePath: 'first.md' }],
    ['Hello-World', { id: 'Hello-World', filePath: 'second.md' }],
  ]);
  await assert.rejects(
    () => withUniqueIds({ name: 'noop', async load() {} }).load({
      collection: 'blog',
      store: cachedStore,
      config: { root: new URL('file://' + dir + '/') },
      parseData: async input => input.data,
    }),
    /冲突的内容 ID/,
  );
});

test('visible text and share-image text reject default-ignorable and control characters', async () => {
  assert.equal(hasVisibleText('Hello'), true);
  assert.equal(hasVisibleText('👨‍👩‍👧 测试'), true);
  assert.equal(hasVisibleText('🚀'), true);
  for (const blank of ['', '   \t\n', '\u200B', '\uFEFF\u200D\u2060', '\u3164', '\u0000', 'hi\u0000there']) {
    assert.equal(hasVisibleText(blank), false, JSON.stringify(blank));
  }
  for (const fallback of ['', '\u200B', '\u3164', '\u0000']) {
    assert.equal(normalizeShareText(fallback), '…');
  }
  assert.equal(normalizeShareText('👨‍👩‍👧 测试'), '👨‍👩‍👧 测试');

  // Verify Sharp renders normalized fallback, default-ignorable chars and escaped symbols safely.
  process.env.PANGOCAIRO_BACKEND = 'fc';
  process.env.FONTCONFIG_FILE = resolve('src/lib/share-fonts.conf');
  const fontfile = resolve('node_modules/jiki-fonts/lxgw-wenkai-regular.ttf');
  for (const sample of ['\u200B', '\u3164', '\u0000', 'A\u0000B', '<title> & "quote"']) {
    const text = normalizeShareText(sample);
    const { info } = await sharp({
      text: {
        text: `<span foreground="#141c33">${escapeUTF8(text)}</span>`,
        font: 'LXGW WenKai 36', fontfile, rgba: true, width: 400, wrap: 'word-char',
      },
    }).png().toBuffer({ resolveWithObject: true });
    assert.ok(info.width > 0 && info.height > 0);
  }
});

test('public asset paths and comparisonSizes reject traversal, symlinks, directories and encoded tricks', t => {
  for (const ok of ['media/desk.webp', 'files/demo-1.zip', 'favicon.png']) {
    assert.equal(isSafePublicAssetPath(ok), true, ok);
  }
  for (const bad of [
    '', ' ', ' media/desk.webp', '../README.md', 'media/../desk.webp', '/media/desk.webp',
    'media\\desk.webp', 'https://example.org/a.png', 'media/a.png?v=1', 'media/a.png#top',
    'media//a.png', 'files/100%.zip', 'media/%2e%2e/favicon.png',
  ]) {
    assert.equal(isSafePublicAssetPath(bad), false, bad);
    assert.throws(() => comparisonSizes({ original: bad, compressed: 'media/desk.webp', alt: 'test' }), bad);
  }

  const cwd = mkdtempSync(join(tmpdir(), 'media-bounds-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  mkdirSync(join(cwd, 'public/media'), { recursive: true });
  mkdirSync(join(cwd, 'outside'), { recursive: true });
  writeFileSync(join(cwd, 'outside/secret.txt'), 'secret-data');
  writeFileSync(join(cwd, 'public/media/sample.bin'), Buffer.alloc(2048));
  symlinkSync(join(cwd, 'outside/secret.txt'), join(cwd, 'public/media/file-link.txt'));
  symlinkSync(join(cwd, 'outside'), join(cwd, 'public/dir-link'));

  const prevCwd = process.cwd();
  process.chdir(cwd);
  try {
    assert.throws(() => comparisonSizes({ original: 'media', compressed: 'media/sample.bin', alt: 'test' }), /普通文件/);
    assert.throws(() => comparisonSizes({ original: 'media/file-link.txt', compressed: 'media/sample.bin', alt: 'test' }), /符号链接/);
    assert.throws(() => comparisonSizes({ original: 'dir-link/secret.txt', compressed: 'media/sample.bin', alt: 'test' }), /符号链接/);
    assert.deepEqual(
      comparisonSizes({ original: 'media/sample.bin', compressed: 'media/sample.bin', alt: 'test' }),
      { original: '2.0 KiB', compressed: '2.0 KiB' },
    );
  } finally {
    process.chdir(prevCwd);
  }
});

test('tocSections excludes footnote labels and image-only headings while keeping authored headings', async () => {
  const layout = readFileSync(new URL('../src/layouts/EntryLayout.astro', import.meta.url), 'utf8');
  assert.match(layout, /\btocSections\s*\(/);

  const renderer = await config.markdown.processor.createRenderer({ syntaxHighlight: false });
  const { metadata } = await renderer.render([
    '## 第一节',
    '## Footnote label',
    '## Footnotes',
    '## ![猫](/media/desk.webp)',
    '### 三级标题',
    '',
    '正文[^1]。',
    '',
    '[^1]: 注释内容',
  ].join('\n\n'));
  const sections = tocSections(metadata.headings);
  assert.deepEqual(sections.map(s => [s.slug, s.text]), [
    ['第一节', '第一节'],
    ['section-footnote-label', 'Footnote label'],
    ['footnotes', 'Footnotes'],
  ]);
});

test('srcset parser and raw HTML rewriter handle descriptors, comments, SVG and input[type=image]', () => {
  const raw = '/media/a,b.webp 1x, https://cdn.example/c.webp 2x, /media/d.webp 800w, /media/e.webp bogus';
  assert.deepEqual(parseSrcset(raw), [
    { url: '/media/a,b.webp', descriptor: '1x', valid: true },
    { url: 'https://cdn.example/c.webp', descriptor: '2x', valid: true },
    { url: '/media/d.webp', descriptor: '800w', valid: true },
    { url: '/media/e.webp', descriptor: 'bogus', valid: false },
  ]);
  const prefix = url => (url.startsWith('/') && !url.startsWith('//') ? '/preview' + url : url);
  assert.equal(
    rewriteSrcset('/media/a,b.webp 1x, https://cdn.example/c.webp 2x', prefix),
    '/preview/media/a,b.webp 1x, https://cdn.example/c.webp 2x',
  );
  assert.equal(
    rewriteRawHtmlUrls(
      '<!-- <a href="/comment"> --><svg><use href="/icons.svg#a"></use><image href="/media/a.webp"></image></svg><input type="image" src="/media/a.webp"><input type="text" src="/ignored">',
      prefix,
    ),
    '<!-- <a href="/comment"> --><svg><use href="/preview/icons.svg#a"></use><image href="/preview/media/a.webp"></image></svg><input type="image" src="/preview/media/a.webp"><input type="text" src="/ignored">',
  );
});
