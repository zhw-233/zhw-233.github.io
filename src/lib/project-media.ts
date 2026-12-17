import { statSync } from 'node:fs';
import { join } from 'node:path';
import type { CollectionEntry } from 'astro:content';

type Project = CollectionEntry<'projects'>['data'];
type Comparison = NonNullable<Project['comparison']>;

export function projectCover({ cover, comparison }: Project) {
  if (cover || !comparison) return cover;
  return { path: comparison.compressed, alt: comparison.alt };
}

export function comparisonSizes(comparison: Comparison) {
  function size(path: string) {
    const bytes = statSync(join(process.cwd(), 'public', path)).size;
    return (bytes / 1024).toFixed(1) + ' KiB';
  }
  return { original: size(comparison.original), compressed: size(comparison.compressed) };
}
