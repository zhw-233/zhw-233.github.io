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
