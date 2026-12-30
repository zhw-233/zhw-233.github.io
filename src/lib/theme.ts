export type ThemeChoice = 'light' | 'dark';

export function isNightPreview(isHome: boolean, search: string) {
  return isHome && new URLSearchParams(search).get('night') === '1';
}

export function resolveRestoredTheme(
  saved: string | null,
  options: { previewNight: boolean; manualOverride: boolean },
): ThemeChoice | undefined {
  // Keep ?night=1 preview in dark mode until the visitor explicitly toggles on this page.
  if (options.previewNight && !options.manualOverride) return undefined;
  if (saved === 'light' || saved === 'dark') return saved;
  return undefined;
}

export function isDarkTheme(state: {
  theme?: string;
  hasNight: boolean;
  systemDark: boolean;
}) {
  return state.theme ? state.theme === 'dark' : state.hasNight || state.systemDark;
}
