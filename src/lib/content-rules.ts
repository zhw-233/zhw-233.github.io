import { existsSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Loader } from 'astro/loaders';

const INVISIBLE = /[\s\p{Cf}\p{Cc}\p{Cs}\p{Default_Ignorable_Code_Point}]+/gu;
const DISALLOWED_TEXT_CONTROLS = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/;
const CONTROL_CHARS = /[\x00-\x1f\x7f]/;
const URL_SCHEME = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;

export function hasVisibleText(value: string) {
  if (DISALLOWED_TEXT_CONTROLS.test(value)) return false;
  return value.replace(INVISIBLE, '').length > 0;
}

export function normalizeShareText(value: string, limit = 60) {
  const cleaned = value.replace(DISALLOWED_TEXT_CONTROLS, '');
  if (!hasVisibleText(cleaned)) return '…';
  const chars = Array.from(cleaned.replace(/\s+/gu, ' ').trim());
  return chars.length > limit ? chars.slice(0, limit - 1).join('') + '…' : chars.join('');
}

export function isSafePublicAssetPath(value: string) {
  if (!value || value.trim() !== value) return false;
  if (value.startsWith('/') || value.includes('\\') || value.includes('?') || value.includes('#') || value.includes('%')) {
    return false;
  }
  if (CONTROL_CHARS.test(value) || URL_SCHEME.test(value)) return false;
  const segments = value.split('/');
  return segments.every(segment => segment !== '' && segment !== '.' && segment !== '..');
}

export function entryIdFromFile({ entry, data }: { entry: string; data: Record<string, unknown> }) {
  if ('slug' in data && data.slug !== undefined) {
    throw new Error(`条目「${entry}」不支持 frontmatter slug，网址由文件名决定；改名时请用 commentId 保留原评论。`);
  }
  const normalized = entry.replace(/\\/g, '/');
  const id = normalized.replace(/\.md$/i, '');
  const segments = id.split('/');
  if (
    !id ||
    CONTROL_CHARS.test(id) ||
    /[?#%]/.test(id) ||
    segments.some(segment => !segment || segment === '.' || segment === '..') ||
    segments.at(-1)?.toLowerCase() === 'index'
  ) {
    throw new Error(`条目「${entry}」生成了无效或保留的内容 ID「${id}」，请更换文件名。`);
  }
  return id;
}

function canonicalFile(path: string) {
  try { return realpathSync.native(path); } catch { return path; }
}

export function withUniqueIds(loader: Loader): Loader {
  return {
    name: loader.name,
    async load(context) {
      const root = context.config?.root ? fileURLToPath(context.config.root) : process.cwd();
      const seen = new Map<string, { id: string; file: string }>();

      function record(id: string, filePath?: string) {
        const key = id.toLowerCase();
        const file = filePath ? canonicalFile(resolve(root, filePath)) : id;
        const previous = seen.get(key);
        if (previous && previous.file !== file && (!filePath || existsSync(previous.file))) {
          throw new Error(`集合「${context.collection}」存在冲突的内容 ID「${id}」：${previous.file} 与 ${file}。`);
        }
        if (previous && previous.file === file && previous.id !== id) {
          context.store.delete(previous.id);
        }
        seen.set(key, { id, file });
      }

      for (const [id, entry] of context.store.entries()) {
        if (!entry.filePath) continue;
        const full = resolve(root, entry.filePath);
        if (existsSync(full)) record(id, full);
      }

      await loader.load({
        ...context,
        async parseData(input) {
          record(input.id, input.filePath);
          return context.parseData(input);
        },
      });

      // Re-check store entries after load to catch cached or watcher-driven collisions.
      const finalSeen = new Map<string, { id: string; file: string }>();
      for (const [id, entry] of context.store.entries()) {
        const key = id.toLowerCase();
        const file = entry.filePath ? canonicalFile(resolve(root, entry.filePath)) : id;
        const previous = finalSeen.get(key);
        if (previous) {
          if (previous.file === file) {
            context.store.delete(previous.id);
          } else {
            throw new Error(`集合「${context.collection}」存在冲突的内容 ID「${id}」：${previous.file} 与 ${file}。`);
          }
        }
        finalSeen.set(key, { id, file });
      }
    },
  };
}

export function tocSections<T extends { depth: number; slug: string; text: string }>(headings: readonly T[]): T[] {
  return headings.filter(heading =>
    heading.depth === 2 &&
    !(heading.slug === 'footnote-label' && heading.text === 'Footnotes') &&
    hasVisibleText(heading.text),
  );
}
