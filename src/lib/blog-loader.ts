import { readFile } from 'node:fs/promises';
import { glob, type Loader } from 'astro/loaders';
import { extractFrontmatter } from 'astro/markdown';
import { parse } from 'yaml';

const files = glob({ pattern: '**/*.md', base: './src/content/blog' });

// YAML's timestamp conversion can roll February 30 into March. Use the core
// schema to retain both date strings for the collection's ISO date checks.
export function sourceDates(source: string) {
  const { date, updated } = parse(extractFrontmatter(source) ?? '', { schema: 'core', merge: true });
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
