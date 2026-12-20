import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const [kind, slug, ...extra] = process.argv.slice(2);
if (!['project', 'blog'].includes(kind) || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug ?? '') || slug === 'index' || extra.length) {
  console.error(kind === 'blog' ? '用 npm run new:blog -- hello 新建文章。' : '用 npm run new:project -- my-tool 新建项目。');
  console.error('文件名用小写英文、数字和连字符，index 为目录页保留。');
  process.exit(1);
}

const collection = kind === 'blog' ? 'blog' : 'projects';
const directory = 'src/content/' + collection;
const path = directory + '/' + slug + '.md';
const today = new Date();
const date = [today.getFullYear(), today.getMonth() + 1, today.getDate()]
  .map(part => String(part).padStart(2, '0')).join('-');
const markdown = readFileSync('templates/' + kind + '.md', 'utf8')
  .replaceAll('{{date}}', date);
mkdirSync(directory, { recursive: true });
try {
  writeFileSync(path, markdown, { flag: 'wx' });
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
  console.error('此文件已存在：' + path);
  process.exit(1);
}
console.log(`已创建 ${path}。启动 npm run dev 后，打开 /${collection}/${slug}/ 预览草稿。`);
