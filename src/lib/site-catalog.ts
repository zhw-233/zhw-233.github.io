import { createHash } from 'node:crypto';
import { getCollection } from 'astro:content';
import { sitePath } from './site';
import type { Catalog } from './visits';

export interface SiteCatalog {
  catalog: Catalog;
  builtAt: number;
}

let cached: Promise<SiteCatalog> | undefined;

async function buildSiteCatalog(): Promise<SiteCatalog> {
  const groups = await Promise.all([getCollection('projects'), getCollection('blog')]);
  const catalog: Catalog = {};
  for (const { collection, id, data, body } of groups.flat()) {
    if (data.draft) continue;
    const version = createHash('sha256').update(JSON.stringify([data, body])).digest('hex').slice(0, 16);
    catalog[sitePath(collection + '/' + id + '/')] = { version, title: data.title };
  }
  return { catalog, builtAt: Date.now() };
}

export function getSiteCatalog(): Promise<SiteCatalog> {
  if (import.meta.env.DEV) return buildSiteCatalog();
  if (!cached) {
    cached = buildSiteCatalog().catch(error => {
      cached = undefined;
      throw error;
    });
  }
  return cached;
}
