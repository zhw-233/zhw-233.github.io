import { readFile } from 'node:fs/promises';
import { glob, type Loader } from 'astro/loaders';
import { extractFrontmatter } from 'astro/markdown';
import { getStaticTOMLValue, parseTOML } from 'toml-eslint-parser';
import { parse as parseYAML } from 'yaml';
import { entryIdFromFile, withUniqueIds } from './content-rules.ts';

const files = withUniqueIds(glob({ pattern: '**/*.md', base: './src/content/blog', generateId: entryIdFromFile }));

function tomlDates(raw: string) {
  const dates: { date?: unknown; updated?: unknown } = {};
  const [root] = parseTOML(raw, { tomlVersion: '1.1' }).body;
  for (const entry of root.body) {
    if (entry.type !== 'TOMLKeyValue' || entry.key.keys.length !== 1) continue;
    const key = getStaticTOMLValue(entry.key.keys[0]);
    if (key !== 'date' && key !== 'updated') continue;
    const { value } = entry;
    // A local date has no time zone. Read its spelling, not a UTC timestamp.
    dates[key] = value.type === 'TOMLValue' && value.kind === 'local-date'
      ? value.datetime
      : getStaticTOMLValue(value);
  }
  return dates;
}

// Preserve the original dates for validation before JS can roll February 30 into March.
export function sourceDates(source: string) {
  const raw = extractFrontmatter(source) ?? '';
  const parsed = source.trimStart().startsWith('+++')
    ? tomlDates(raw)
    : parseYAML(raw, { schema: 'core', merge: true });
  const { date, updated } = parsed && typeof parsed === 'object' ? parsed : {};
  return { date, updated };
}

export const blogLoader: Loader = {
  name: 'blog-loader',
  load(context) {
    return files.load({
      ...context,
      async parseData(input) {
        const { filePath, data } = input;
        if (filePath && (data.date instanceof Date || data.updated instanceof Date)) {
          const dates = sourceDates(await readFile(filePath, 'utf8'));
          return context.parseData({ ...input, data: { ...data, ...dates } });
        }
        return context.parseData(input);
      },
    });
  },
};
