import { htmlToHast } from 'satteri';

function* elements(node, parentTag = '') {
  if (node.type === 'element') {
    yield { ...node, inHead: parentTag === 'head' };
    for (const child of node.children ?? []) yield* elements(child, node.tagName);
    return;
  }
  for (const child of node.children ?? []) yield* elements(child, parentTag);
}

// Sätteri normalizes HTML attribute names and decodes their values once.
export function htmlElements(source, options) {
  return elements(htmlToHast(source, options));
}

const WIDTH_DESCRIPTOR = /^[1-9]\d*w$/;
const DENSITY_DESCRIPTOR = /^(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?x$/;

export function isValidSrcsetDescriptor(descriptor) {
  if (!descriptor) return true;
  if (WIDTH_DESCRIPTOR.test(descriptor)) return true;
  if (DENSITY_DESCRIPTOR.test(descriptor)) return Number(descriptor.slice(0, -1)) > 0;
  return false;
}

// Parse HTML srcset into [{ url, descriptor, valid }] while preserving commas inside URLs.
export function parseSrcset(value) {
  const text = Array.isArray(value) ? value.join(', ') : String(value ?? '');
  const candidates = [];
  let i = 0;
  const n = text.length;
  const isSpace = ch => ch === ' ' || ch === '\t' || ch === '\n' || ch === '\f' || ch === '\r';
  while (i < n) {
    while (i < n && (isSpace(text[i]) || text[i] === ',')) i++;
    if (i >= n) break;
    const urlStart = i;
    while (i < n && !isSpace(text[i])) i++;
    let url = text.slice(urlStart, i);
    if (url.endsWith(',')) {
      url = url.replace(/,+$/, '');
      if (url) candidates.push({ url, descriptor: '', valid: true });
      continue;
    }
    const descStart = i;
    let inParens = false;
    while (i < n) {
      const ch = text[i];
      if (ch === '(') inParens = true;
      else if (ch === ')') inParens = false;
      else if (ch === ',' && !inParens) break;
      i++;
    }
    const descriptor = text.slice(descStart, i).trim();
    if (url) candidates.push({ url, descriptor, valid: isValidSrcsetDescriptor(descriptor) });
    if (i < n && text[i] === ',') i++;
  }
  return candidates;
}

export function rewriteSrcset(value, rewrite) {
  return parseSrcset(value)
    .map(({ url, descriptor }) => {
      const next = rewrite(url);
      return descriptor ? `${next} ${descriptor}` : next;
    })
    .join(', ');
}

const RAW_TAG_ATTRS = new Map([
  ['a', new Set(['href'])],
  ['area', new Set(['href'])],
  ['use', new Set(['href'])],
  ['image', new Set(['href'])],
  ['img', new Set(['src', 'srcset'])],
  ['source', new Set(['src', 'srcset'])],
  ['video', new Set(['src', 'poster'])],
  ['audio', new Set(['src'])],
  ['track', new Set(['src'])],
  ['input', new Set(['src'])],
]);

// Rewrite root-relative resource attributes inside raw HTML fragments without
// reparsing or auto-closing split inline tags or stripping attributes on <pre>.
export function rewriteRawHtmlUrls(html, rewrite) {
  return html.replace(
    /<!--[\s\S]*?-->|<([a-zA-Z][a-zA-Z0-9-]*)(\s+(?:[^>"']|"[^"]*"|'[^']*')*)?(\s*\/?)>/g,
    (match, rawTag, rawAttrs, closing) => {
      if (!rawTag || !rawAttrs) return match;
      const tag = rawTag.toLowerCase();
      const allowed = RAW_TAG_ATTRS.get(tag);
      if (!allowed) return match;
      if (tag === 'input' && !/\btype\s*=\s*(?:"image"|'image'|image\b)/i.test(rawAttrs)) {
        return match;
      }
      const nextAttrs = rawAttrs.replace(
        /(\s+)([a-zA-Z_:][a-zA-Z0-9_.:-]*)(\s*=\s*)(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g,
        (attrMatch, space, name, eq, dq, sq, bare) => {
          const attr = name.toLowerCase();
          if (!allowed.has(attr)) return attrMatch;
          const quote = dq !== undefined ? '"' : sq !== undefined ? "'" : '';
          const value = dq ?? sq ?? bare;
          const next = attr === 'srcset' ? rewriteSrcset(value, rewrite) : rewrite(value);
          if (next === value) return attrMatch;
          return `${space}${name}${eq}${quote}${next}${quote}`;
        },
      );
      return nextAttrs === rawAttrs ? match : `<${rawTag}${nextAttrs}${closing}>`;
    },
  );
}
