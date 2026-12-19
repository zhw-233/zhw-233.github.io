import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { decodeHTMLAttribute } from 'entities';
import { ELEMENT_NODE, parse, walkSync } from 'ultrahtml';

const dist = resolve('dist');
const origin = new URL(process.env.SITE_URL || 'https://preview.invalid').origin;
const base = '/' + (process.env.BASE_PATH || '').split('/').filter(Boolean).join('/');
const mount = base === '/' ? '/' : base + '/';
const files = new Set();
const pages = new Map();
const linkedFiles = new Set();
const commentPages = new Map();
const errors = [];

for (const item of readdirSync(dist, { recursive: true, withFileTypes: true })) {
  if (!item.isFile()) continue;
  const file = relative(dist, join(item.parentPath, item.name)).split(sep).join('/');
  files.add(file);
  if (!file.endsWith('.html')) continue;
  const ids = new Set();
  const links = new Set();
  const images = new Map();
  const html = parse(readFileSync(join(dist, file), 'utf8'));
  walkSync(html, node => {
    if (node.type !== ELEMENT_NODE) return;
    const { id, href, src, property, content } = node.attributes;
    if (id) ids.add(decodeHTMLAttribute(id));
    if (href) links.add(decodeHTMLAttribute(href));
    if (src) links.add(decodeHTMLAttribute(src));
    const key = property || node.attributes.name;
    if (node.name === 'meta' && (key === 'og:image' || key === 'twitter:image') && content) {
      const url = decodeHTMLAttribute(content);
      images.set(key, url);
      links.add(url);
    }
    if (node.attributes['data-comment-term']) {
      const term = decodeHTMLAttribute(node.attributes['data-comment-term']);
      const other = commentPages.get(term);
      if (other) errors.push(`${other} 和 ${file} 使用了相同的评论标识「${term}」，请检查 commentId。`);
      commentPages.set(term, file);
    }
  });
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
  const fragment = decodeURIComponent(url.hash.slice(1).split(':~:')[0]);
  if (fragment && pages.has(file) && !pages.get(file).ids.has(fragment)) {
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
  const unlinked = [...files].filter(file => /^(media|files)\//.test(file) && !linkedFiles.has(file));
  if (unlinked.length) {
    console.warn('以下素材没有出现在正式页面的直接链接中，清理前请核对草稿、样式和脚本。');
    for (const file of unlinked.sort()) console.warn('  public/' + file);
  }
}
