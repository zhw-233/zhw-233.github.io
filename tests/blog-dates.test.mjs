import assert from 'node:assert/strict';
import test from 'node:test';
import { sourceDates } from '../src/lib/blog-loader.ts';

test('YAML keeps dates as written, including impossible days, for schema validation', () => {
  for (const quote of ['', '"', "'"]) {
    const dates = sourceDates(`---\ndate: ${quote}2025-02-29${quote}\nupdated: ${quote}2026-02-30${quote} # test\n---\n`);
    assert.deepEqual(dates, { date: '2025-02-29', updated: '2026-02-30' });
  }
});

test('a valid leap day is preserved and dates in the body are ignored', () => {
  const dates = sourceDates('---\r\ndate: 2024-02-29\r\n---\r\nupdated: 2030-01-01');
  assert.deepEqual(dates, { date: '2024-02-29', updated: undefined });
});

test('TOML dates keep their calendar day with or without quotes', () => {
  for (const date of ['2024-02-29', '"2024-02-29"', "'2024-02-29'"]) {
    for (const updated of ['2024-03-01', '"2024-03-01"']) {
      const dates = sourceDates(`+++\ndate = ${date} # leap day\nupdated = ${updated}\n+++\n`);
      assert.deepEqual(dates, { date: '2024-02-29', updated: '2024-03-01' });
    }
  }
});

test('only top-level TOML dates count, even with quoted keys and multiline text', () => {
  const source = [
    '\uFEFF+++', 'summary = """', 'updated = 2030-01-01', '"""', '"date" = 2024-02-29',
    '[extra]', 'updated = 2031-01-01', '+++', 'updated = 2032-01-01',
  ].join('\r\n');
  assert.deepEqual(sourceDates(source), { date: '2024-02-29', updated: undefined });
});

test('invalid unquoted TOML dates never roll into the following month', () => {
  assert.throws(() => sourceDates('+++\ndate = 2025-02-29\n+++\n'));
  assert.throws(() => sourceDates('+++\ndate = 2026-01-01\nupdated = 2026-02-30\n+++\n'));
});

test('empty or comment-only YAML frontmatter returns empty dates instead of throwing', () => {
  assert.deepEqual(sourceDates('---\n---\n正文'), { date: undefined, updated: undefined });
  assert.deepEqual(sourceDates('---\n# only comment\n---\n'), { date: undefined, updated: undefined });
});
