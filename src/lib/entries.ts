import { getCollection, type CollectionEntry } from 'astro:content';
import { lastEditDate } from './last-edit-date';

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
  if (filePath && !data.draft) return lastEditDate(filePath);
}
