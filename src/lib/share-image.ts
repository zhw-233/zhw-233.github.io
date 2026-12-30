import { resolve } from 'node:path';
import { escapeUTF8 } from 'entities';
import sharp from 'sharp';
import { normalizeShareText } from './content-rules';
import { site } from './site';
import paper from './share-paper.svg?raw';

// Use the same font on macOS and the Linux builder, even without installed CJK fonts.
process.env.PANGOCAIRO_BACKEND = 'fc';
process.env.FONTCONFIG_FILE = resolve('src/lib/share-fonts.conf');
const fontfile = resolve('node_modules/jiki-fonts/lxgw-wenkai-regular.ttf');
let staticLayers: Promise<[Buffer, Buffer]> | undefined;

function loadStaticLayers() {
  return Promise.all([
    sharp(resolve('public', site.avatar)).resize(88).png().toBuffer(),
    sharp(resolve('public', site.illustration.path)).resize(338).png().toBuffer(),
  ]);
}

function sharedLayers() {
  if (import.meta.env?.DEV) return loadStaticLayers();
  if (!staticLayers) {
    staticLayers = loadStaticLayers().catch(error => {
      staticLayers = undefined;
      throw error;
    });
  }
  return staticLayers;
}

async function lettering(value: string, size: number, color: string, maxHeight: number, limit = 60) {
  const text = normalizeShareText(value, limit);
  // Allow a little extra line length before wrapping, then fit the left column.
  const width = 718;
  const render = (height?: number) => sharp({
    text: {
      text: `<span foreground="${color}">${escapeUTF8(text)}</span>`,
      font: `LXGW WenKai ${size}`, fontfile, rgba: true,
      width: height ? width : Math.round(width * 1.2), height, wrap: 'word-char',
    },
  }).resize({ width, withoutEnlargement: true }).png().toBuffer({ resolveWithObject: true });

  // Only shrink long text. Automatically fitting short names would make them enormous.
  const layer = await render();
  return layer.info.height > maxHeight ? render(maxHeight) : layer;
}

interface ShareEntry {
  title: string;
  summary: string;
  collection: 'projects' | 'blog';
}

export async function renderShareImage({ title, summary, collection }: ShareEntry) {
  try {
    const [heading, description, author, section, [avatar, desk]] = await Promise.all([
      lettering(title, 72, '#141c33', 196),
      lettering(summary, 33, '#58637a', 94, 45),
      lettering(site.name, 46, '#3659de', 56),
      lettering(collection === 'blog' ? '博客' : '项目', 34, '#3659de', 40),
      sharedLayers(),
    ]);
    const top = 348 - Math.round((heading.info.height + 32 + description.info.height) / 2);
    return await sharp(Buffer.from(paper)).composite([
      { input: avatar, left: 72, top: 60 },
      { input: author.data, left: 181, top: 82 },
      { input: section.data, left: 1050 - Math.round(section.info.width / 2), top: 86 },
      { input: heading.data, left: 72, top },
      { input: description.data, left: 74, top: top + heading.info.height + 32 },
      { input: desk, left: 812, top: 237 },
    ]).png().toBuffer();
  } catch (error) {
    throw new Error(`生成分享图失败（${collection}/${title}）：${error instanceof Error ? error.message : String(error)}`, { cause: error });
  }
}
