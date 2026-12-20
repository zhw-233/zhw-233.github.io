import { spawnSync } from 'node:child_process';
import { getCollection, type CollectionEntry } from 'astro:content';

export async function listProjects(includeDrafts = false) {
  const projects = await getCollection('projects', ({ data }) => includeDrafts || !data.draft);
  return projects.sort((a, b) => a.data.order - b.data.order || a.id.localeCompare(b.id));
}

export async function listPosts() {
  const posts = await getCollection('blog', ({ data }) => import.meta.env.DEV || !data.draft);
  return posts.sort((a, b) => b.data.date.localeCompare(a.data.date) || a.id.localeCompare(b.id));
}

export function postUpdateDate({ data, filePath }: CollectionEntry<'blog'>) {
  if (data.updated) return data.updated;
  if (!filePath || data.draft) return;

  // Count edits, not the initial add or the checkout time on GitHub Pages.
  const log = spawnSync('git', ['log', '--follow', '-1', '--format=%cs', '--diff-filter=M', '--', filePath], {
    encoding: 'utf8',
  });
  if (log.status === 0) return log.stdout.trim() || undefined;
}
