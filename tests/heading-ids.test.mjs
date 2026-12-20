import assert from 'node:assert/strict';
import test from 'node:test';
import { ELEMENT_NODE, parse, walkSync } from 'ultrahtml';
import config from '../astro.config.mjs';

const renderer = await config.markdown.processor.createRenderer({ syntaxHighlight: false });

async function renderHeadings(markdown) {
  const { code, metadata } = await renderer.render(markdown);
  const ids = new Set(['top', 'main', 'theme-toggle', 'comments']);
  const headings = [];
  walkSync(parse(code), node => {
    if (node.type !== ELEMENT_NODE) return;
    const { id } = node.attributes;
    if (id !== undefined) {
      assert.ok(id.trim());
      assert.ok(!ids.has(id), 'Duplicate ID: ' + id);
      ids.add(id);
    }
    if (/^h[1-6]$/.test(node.name)) headings.push(id);
  });
  assert.deepEqual(headings, metadata.headings.map(heading => heading.slug));
  return headings;
}

test('page controls, emoji and duplicate Chinese headings have distinct targets', async () => {
  const markdown = '## `main()`\n## Top\n## 🚀\n### Theme toggle\n## Comments\n## 中文\n## 中文';
  const ids = await renderHeadings(markdown);
  assert.deepEqual(ids, ['section-main', 'section-top', 'section', 'section-theme-toggle', 'section-comments', '中文', '中文-1']);
  assert.deepEqual(await renderHeadings(markdown), ids);
});

test('new anchors leave existing headings and inline HTML targets intact', async () => {
  const ids = await renderHeadings('## Main\n## Section main\n## 🚀\n## Section\n## Note\n\n<div id="note"></div>');
  assert.deepEqual(ids, ['section-main-1', 'section-main', 'section-1', 'section', 'section-note']);
});

test('footnotes keep the label targeted by their references', async () => {
  const ids = await renderHeadings('## Footnote label\n\nText[^1]\n\n[^1]: Note');
  assert.deepEqual(ids, ['section-footnote-label', 'footnote-label']);
});
