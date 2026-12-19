import type { APIRoute, GetStaticPaths, InferGetStaticPropsType } from 'astro';
import { getCollection } from 'astro:content';
import { renderShareImage } from '../../lib/share-image';

export const getStaticPaths = (async () => {
  const [posts, projects] = await Promise.all([getCollection('blog'), getCollection('projects')]);
  return [...posts, ...projects].filter(entry => !entry.data.draft).map(entry => ({
    params: { id: entry.collection + '/' + entry.id },
    props: { title: entry.data.title, summary: entry.data.summary, collection: entry.collection },
  }));
}) satisfies GetStaticPaths;

type Props = InferGetStaticPropsType<typeof getStaticPaths>;
export const GET: APIRoute<Props> = async ({ props }) => {
  const image = await renderShareImage(props);
  return new Response(new Uint8Array(image), { headers: { 'Content-Type': 'image/png' } });
};
