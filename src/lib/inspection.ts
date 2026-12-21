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
