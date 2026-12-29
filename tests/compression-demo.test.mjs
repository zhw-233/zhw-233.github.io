import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const component = readFileSync(new URL('../src/components/CompressionDemo.astro', import.meta.url), 'utf8');
const css = component.match(/<style>([\s\S]*?)<\/style>/)[1];

test('switching samples only hides the inactive image and file link', () => {
  const toggles = [];
  for (const [, selectors, declarations] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const display = declarations.match(/\bdisplay\s*:\s*([^;]+)/)?.[1];
    if (!display) continue;
    for (const selector of selectors.split(',')) {
      if (/\.(original|compressed)\b/.test(selector)) toggles.push([selector.trim(), display.trim()]);
    }
  }
  assert.deepEqual(toggles.sort(), [
    ['.comparison:has(input[value="compressed"]:checked) .original', 'none'],
    ['.comparison:has(input[value="original"]:checked) .compressed', 'none'],
  ]);
});

test('touch screens center the file link text in a 44px target', () => {
  const link = css.match(/@media\s*\(pointer:\s*coarse\)\s*\{[^{}]*figcaption a\s*\{([^}]*)\}/)?.[1];
  assert.match(link, /min-height:\s*44px/);
  assert.match(link, /display:\s*inline-flex/);
  assert.match(link, /align-items:\s*center/);
});
