import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const entry = z.object({
  title: z.string().min(1),
  summary: z.string().min(1),
  homeSummary: z.string().trim().min(1).optional(),
  category: z.string().min(1),
  // Only an explicit draft: false makes an entry public.
  draft: z.boolean().default(true),
  comments: z.boolean().default(true),
  commentId: z.string().trim().min(1).optional(),
});

const projects = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/projects' }),
  schema: entry.extend({
    status: z.string().trim().min(1).optional(),
    cover: z.object({ path: z.string().min(1), alt: z.string().min(1) }).optional(),
    order: z.number().int().nonnegative().default(100),
    stack: z.array(z.string()).default([]),
    repo: z.url({ protocol: /^https?$/ }).optional(),
    sourceDownload: z.string().optional(),
    icon: z.enum(['code', 'chart', 'image']).default('code'),
    comparison: z.object({
      original: z.string().min(1),
      compressed: z.string().min(1),
      alt: z.string().min(1),
    }).optional(),
  }),
});

// YAML reads unquoted dates as UTC Date objects and quoted dates as strings.
const day = z.union([z.iso.date(), z.date().transform(date => date.toISOString().slice(0, 10))]);

const blog = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/blog' }),
  schema: entry.extend({
    date: day,
    updated: day.optional(),
    tags: z.array(z.string().min(1)).default([]),
  }).refine(({ date, updated }) => !updated || updated >= date, {
    path: ['updated'], message: '更新日期不能早于发布日期',
  }),
});

export const collections = { projects, blog };
