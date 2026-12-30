import assert from 'node:assert/strict';
import test from 'node:test';
import { isDarkTheme, isNightPreview, resolveRestoredTheme } from '../src/lib/theme.ts';

test('isNightPreview only enables night preview on the home page with ?night=1', () => {
  assert.equal(isNightPreview(true, '?night=1'), true);
  assert.equal(isNightPreview(true, '?foo=bar&night=1'), true);
  assert.equal(isNightPreview(true, '?night=0'), false);
  assert.equal(isNightPreview(false, '?night=1'), false);
});

test('?night=1 keeps dark preview across bfcache and storage sync until toggled on the page', () => {
  // Saved light preference must not override ?night=1 preview on pageshow/storage.
  const preview = resolveRestoredTheme('light', { previewNight: true, manualOverride: false });
  assert.equal(preview, undefined);
  assert.equal(isDarkTheme({ theme: preview, hasNight: true, systemDark: false }), true);

  // After explicitly clicking the toggle on the preview page, restore respects saved preference.
  const afterToggle = resolveRestoredTheme('light', { previewNight: true, manualOverride: true });
  assert.equal(afterToggle, 'light');
  assert.equal(isDarkTheme({ theme: afterToggle, hasNight: true, systemDark: false }), false);

  // Regular pages always restore saved light/dark or clear invalid values.
  assert.equal(resolveRestoredTheme('light', { previewNight: false, manualOverride: false }), 'light');
  assert.equal(resolveRestoredTheme('dark', { previewNight: false, manualOverride: false }), 'dark');
  assert.equal(resolveRestoredTheme('sepia', { previewNight: false, manualOverride: false }), undefined);
  assert.equal(resolveRestoredTheme(null, { previewNight: false, manualOverride: false }), undefined);
});
