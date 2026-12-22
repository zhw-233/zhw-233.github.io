// Only link to component files and public content under src/ in the site's repository.
export function sourcePath(file: string) {
  const parts = file.split('/');
  if (parts.some(p => !p || p === '.' || p === '..' || p.includes('\\'))) return;
  if (!/^(?:(?:layouts|components|pages)\/.+\.astro|content\/(?:blog|projects)\/.+\.md)$/.test(file)) return;
  return parts.map(encodeURIComponent).join('/');
}

export function hexColor(color: string) {
  const match = color.match(/^rgb\(\s*(\d+),\s*(\d+),\s*(\d+)\s*\)$/);
  if (!match) return color;
  return '#' + match.slice(1).map(n => Number(n).toString(16).padStart(2, '0')).join('').toUpperCase();
}

export function spacing(top: number, right: number, bottom: number, left: number) {
  const values = [top, right, bottom, left].map(Math.round);
  if (values[1] === values[3]) {
    values.pop();
    if (values[0] === values[2]) {
      values.pop();
      if (values[0] === values[1]) values.pop();
    }
  }
  return values.join(' ');
}

type GapStyle = Pick<CSSStyleDeclaration, 'display' | 'flexDirection' | 'flexWrap' | 'gridTemplateColumns' | 'columnGap' | 'rowGap'>;
type Bounds = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>;

// Prefer a substantial visible section over a navigation bar or a sliver at
// the viewport edge. The desktop side panel need not obscure the page at all.
export function preferredBox<T extends { hidden: HTMLElement['hidden']; getBoundingClientRect(): Bounds }>(
  boxes: Iterable<T>, panel: Bounds, viewportHeight: number,
) {
  let best: T | undefined;
  let bestHeight = 0;
  for (const box of boxes) {
    if (box.hidden) continue;
    const rect = box.getBoundingClientRect();
    const overlaps = rect.left < panel.right && rect.right > panel.left;
    const bottom = overlaps ? Math.min(panel.top, viewportHeight) : viewportHeight;
    const visible = Math.max(0, Math.min(rect.bottom, bottom) - Math.max(0, rect.top));
    if (visible > 84) return box;
    if (visible > bestHeight) {
      best = box;
      bestHeight = visible;
    }
  }
  return best;
}

export function layoutGaps(css: GapStyle, items: Bounds[], innerWidth: number) {
  const grid = css.display.endsWith('grid');
  const flex = css.display.endsWith('flex');
  const vertical = css.flexDirection.startsWith('column');
  const wraps = flex && css.flexWrap !== 'nowrap';

  // A single gap declaration sets both axes, even on a single flex line.
  const hasColumns = (grid || wraps || (flex && !vertical)) && items.some(a =>
    items.some(b => a.right <= b.left && a.top < b.bottom && b.top < a.bottom));
  const hasRows = (grid || wraps || (flex && vertical)) && items.some(a =>
    items.some(b => a.bottom <= b.top && a.left < b.right && b.left < a.right));

  let column = parseFloat(css.columnGap);
  if (grid && hasColumns && !css.columnGap.endsWith('px')) {
    // The two mobile tracks resolve to pixels, but their gap can still be min(%, px).
    const tracks = css.gridTemplateColumns.split(' ').map(parseFloat);
    if (tracks.length === 2) column = innerWidth - tracks[0] - tracks[1];
  }
  return {
    columnGap: hasColumns ? Math.max(0, Math.round(column) || 0) : 0,
    rowGap: hasRows ? Math.max(0, Math.round(parseFloat(css.rowGap)) || 0) : 0,
  };
}
