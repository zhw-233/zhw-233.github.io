import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { blogLoader } from './lib/blog-loader';
import { entryIdFromFile, hasVisibleText, isSafePublicAssetPath, withUniqueIds } from './lib/content-rules';

const visibleText = () => z.string().trim().refine(hasVisibleText, { message: '内容不能为空或仅含不可见字符' });
const publicPath = () => z.string().trim().refine(isSafePublicAssetPath, {
  message: '请填写 public/ 内的未编码相对文件路径（不要以 / 开头，也不要包含 ..、\\、%、? 或 #）',
});

const entry = z.object({
  title: visibleText(),
  summary: visibleText(),
  homeSummary: visibleText().optional(),
  category: visibleText(),
  // Only an explicit draft: false makes an entry public.
  draft: z.boolean().default(true),
  comments: z.boolean().default(true),
  commentId: visibleText().optional(),
});

const projects = defineCollection({
  loader: withUniqueIds(glob({ pattern: '**/*.md', base: './src/content/projects', generateId: entryIdFromFile })),
  schema: entry.extend({
    status: visibleText().optional(),
    cover: z.object({ path: publicPath(), alt: visibleText() }).optional(),
    order: z.number().int().nonnegative().default(100),
    stack: z.array(visibleText()).default([]),
    repo: z.url({ protocol: /^https?$/ }).optional(),
    sourceDownload: publicPath().optional(),
    icon: z.enum(['code', 'chart', 'image']).default('code'),
    comparison: z.object({
      original: publicPath(),
      compressed: publicPath(),
      alt: visibleText(),
    }).optional(),
  }),
});

const blog = defineCollection({
  loader: blogLoader,
  schema: entry.extend({
    date: z.iso.date(),
    updated: z.iso.date().optional(),
    tags: z.array(visibleText()).default([]),
  }).refine(({ date, updated }) => !updated || updated >= date, {
    path: ['updated'], message: '更新日期不能早于发布日期',
  }),
});

export const collections = { projects, blog };
