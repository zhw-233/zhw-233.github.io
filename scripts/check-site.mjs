import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { htmlElements } from './html-elements.mjs';

const dist = resolve('dist');
const origin = new URL(process.env.SITE_URL || 'https://preview.invalid').origin;
const base = '/' + (process.env.BASE_PATH || '').split('/').filter(Boolean).join('/');
const mount = base === '/' ? '/' : base + '/';
const files = new Set();
const pages = new Map();
const linkedFiles = new Set();
const publicRoot = resolve('public');
const standaloneFiles = new Set(['licenses/Geist-OFL.txt', 'robots.txt', 'CNAME']);
const commentPages = new Map();
const errors = [];

for (const item of readdirSync(dist, { recursive: true, withFileTypes: true })) {
  const file = relative(dist, join(item.parentPath, item.name)).split(sep).join('/');
  if (item.isSymbolicLink() || item.name.startsWith('.')) {
    errors.push(`构建目录包含隐藏文件或符号链接，请检查 ${file}。`);
    continue;
  }
  if (!item.isFile()) continue;
  files.add(file);
  if (!file.endsWith('.html')) continue;
  const ids = new Set();
  const links = new Set();
  const images = new Map();
  let hasCsp = false;
  const html = readFileSync(join(dist, file), 'utf8');
  for (const { tagName, properties } of htmlElements(html)) {
    const { id, href, src, property, content, dataCommentTerm: term } = properties;
    if (tagName === 'meta' && properties.httpEquiv?.includes('content-security-policy') && content?.trim()) {
      hasCsp = true;
    }
    if (tagName === 'script' && !hasCsp) errors.push(`${file} 在内容安全策略生效前加载了脚本。`);
    if (id !== undefined) {
      if (!id.trim()) errors.push(`${file} 存在空白 ID（<${tagName}>）。`);
      else if (ids.has(id)) errors.push(`${file} 存在重复 ID「${id}」。`);
      ids.add(id);
    }
    if (href) links.add(href);
    if (src) links.add(src);
    // Giscus loads these stylesheets on demand, without a <link> in the page.
    if (id === 'comments' && properties.className?.includes('giscus')) {
      const { dataLightTheme, dataDarkTheme } = properties;
      if (!dataLightTheme?.trim() || !dataDarkTheme?.trim()) {
        errors.push(`${file} 的 Giscus 评论区缺少浅色或深色主题地址。`);
      } else {
        links.add(dataLightTheme);
        links.add(dataDarkTheme);
      }
    }
    const key = property || properties.name;
    if (tagName === 'meta' && (key === 'og:image' || key === 'twitter:image') && content) {
      images.set(key, content);
      links.add(content);
    }
    if (term) {
      const other = commentPages.get(term);
      if (other) errors.push(`${other} 和 ${file} 使用了相同的评论标识「${term}」，请检查 commentId。`);
      commentPages.set(term, file);
    }
  }
  const entry = file.match(/^((?:blog|projects)\/.+)\/index\.html$/);
  if (entry) {
    const path = mount + 'share/' + entry[1] + '.png';
    const expected = process.env.SITE_URL ? new URL(path, origin).href : path;
    if (images.get('og:image') !== expected || images.get('twitter:image') !== expected) {
      errors.push(`${file} 的分享图应指向 ${expected}`);
    }
  }
  pages.set(file, { ids, links });
}

function checkLink(link, from) {
  const url = new URL(link, from);
  if (!['https:', 'http:', 'mailto:', 'tel:'].includes(url.protocol)) {
    throw new Error('不支持的链接协议 ' + url.protocol);
  }
  if (url.origin !== origin) return;
  if (url.pathname !== base && !url.pathname.startsWith(mount)) {
    if (/^(https?:)?\/\//i.test(link)) return; // Another site on the same host.
    throw new Error('链接指向站点目录以外');
  }
  const path = decodeURIComponent(url.pathname.slice(mount.length));
  const file = files.has(path) ? path : (path ? path.replace(/\/?$/, '/') : '') + 'index.html';
  if (!files.has(file)) throw new Error('找不到目标文件');
  linkedFiles.add(file);
  const fragment = url.hash.slice(1).split(':~:')[0];
  const ids = pages.get(file)?.ids;
  // Footnotes may use percent-encoded IDs; regular Chinese headings use plain text.
  if (fragment && ids && !ids.has(fragment) && !ids.has(decodeURIComponent(fragment))) {
    throw new Error('找不到目标标题或锚点');
  }
}

for (const [file, { links }] of pages) {
  const from = new URL(mount + file.replace(/(^|\/)index\.html$/, '$1'), origin);
  for (const link of links) {
    try {
      checkLink(link, from);
    } catch (error) {
      errors.push(`${file} → ${link}（${error.message}）`);
    }
  }
}
if (!pages.has('index.html')) errors.push('缺少首页 dist/index.html');
if (!pages.get('404.html')?.ids.has('lost-cat')) errors.push('缺少自定义 404 页面。');

// Astro copies public/ verbatim, including files used only by drafts.
for (const item of readdirSync(publicRoot, { recursive: true, withFileTypes: true })) {
  if (item.isDirectory()) continue;
  const file = relative(publicRoot, join(item.parentPath, item.name)).split(sep).join('/');
  if (item.isSymbolicLink() || (!linkedFiles.has(file) && !standaloneFiles.has(file))) {
    errors.push(`public/${file} 是符号链接或没有公开页面引用，请核对后再发布。私人附件请移出仓库。`);
  }
}
for (const file of files) {
  if (file.startsWith('share/') && file.endsWith('.png') && !linkedFiles.has(file)) {
    errors.push(`分享图 ${file} 没有对应的公开页面，请检查草稿设置。`);
  }
}
if (errors.length) {
  console.error(errors.join('\n'));
  process.exitCode = 1;
} else {
  console.log(`已检查 ${pages.size} 个静态页面的站内链接、锚点与引用文件（${mount}）。`);
}
