import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import config from '../astro.config.mjs';

const checker = fileURLToPath(new URL('../scripts/check-site.mjs', import.meta.url));

function createSite(t, env = {}) {
  const cwd = mkdtempSync(join(tmpdir(), 'site-check-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const dist = join(cwd, 'dist');
  const publicRoot = join(cwd, 'public');
  mkdirSync(publicRoot);
  mkdirSync(dist);
  writeFileSync(join(dist, '404.html'), '<button id="lost-cat"></button>');
  function check(html, error) {
    writeFileSync(join(dist, 'index.html'), html);
    const result = spawnSync(process.execPath, [checker], {
      cwd, encoding: 'utf8', env: { ...process.env, ...env },
    });
    assert.equal(result.status, error ? 1 : 0, result.stderr);
    if (error) assert.match(result.stderr, error);
  }
  return { dist, publicRoot, check };
}

test('the production checker validates HTML IDs, headings and footnote links', async t => {
  const { check } = createSite(t);
  const renderer = await config.markdown.processor.createRenderer({ syntaxHighlight: false });
  const { code } = await renderer.render('## 中文\n\n[目录](#中文) 重复引用[^注释]和[^注释]。\n\n[^注释]: 说明');
  assert.match(code, /data-footnote-backref/);
  check(code + '<span id=note></span><a HREF="#note">链接</a>');
  check('<div ID=note></div><p id="&#110;ote"></p>', /重复 ID/);
  check('<div iD=" "></div>', /空白 ID/);
  check('<a href="#不存在">链接</a>', /找不到目标标题或锚点/);
  check('<i data-comment-term="same"></i><b data-comment-term="same"></b>', /相同的评论标识/);
});

test('the checker follows both Giscus theme URLs on a subpath and skips offline previews', t => {
  const origin = 'https://example.org';
  const { dist, check } = createSite(t, { SITE_URL: origin, BASE_PATH: '/preview/' });
  const comments = `<div class="giscus" id="comments"
    data-light-theme="${origin}/preview/light.css" data-dark-theme="${origin}/preview/dark.css"></div>`;
  check('<div class="gsc-comment-box" id="comments"></div>');
  check(comments, /light\.css（找不到目标文件/);
  writeFileSync(join(dist, 'light.css'), '');
  check(comments, /dark\.css（找不到目标文件/);
  writeFileSync(join(dist, 'dark.css'), '');
  check(comments);
  check(comments.replace('data-light-theme', 'data-removed'), /缺少.*主题地址/);
});

test('the CSP must precede the first script in the generated document', t => {
  const { dist, check } = createSite(t);
  const policy = `<meta http-equiv="content-security-policy" content="script-src 'self'">`;
  const script = '<script src="./theme.js"></script>';
  writeFileSync(join(dist, 'theme.js'), '');
  check(policy + script);
  check(script + policy, /内容安全策略.*脚本/);
});

test('an external link with the same path does not count as a reference to a public attachment', t => {
  const { dist, publicRoot, check } = createSite(t, { SITE_URL: 'https://example.org', BASE_PATH: '/preview/' });
  for (const root of [publicRoot, dist]) {
    mkdirSync(join(root, 'files'));
    writeFileSync(join(root, 'files', '示例 1.txt'), 'example');
  }
  const path = '/preview/files/' + encodeURIComponent('示例 1.txt');
  check(`<a href="https://other.invalid${path}">附件</a>`, /示例 1\.txt.*没有公开页面引用/);
  check(`<a href="${path}">附件</a>`);
});

test('the checker rejects orphaned share images and checks both social tags on a subpath', t => {
  const origin = 'https://example.org';
  const { dist, check } = createSite(t, { SITE_URL: origin, BASE_PATH: '/preview/' });
  mkdirSync(join(dist, 'share/blog'), { recursive: true });
  writeFileSync(join(dist, 'share/blog/post.png'), '');
  check('', /post\.png 没有对应的公开页面/);

  mkdirSync(join(dist, 'blog/post'), { recursive: true });
  const page = join(dist, 'blog/post/index.html');
  const image = origin + '/preview/share/blog/post.png';
  const og = `<meta property="og:image" content="${image}">`;
  const twitter = `<meta name="twitter:image" content="${image}">`;
  for (const tag of [og, twitter]) {
    writeFileSync(page, tag);
    check('', /分享图应指向/);
  }
  writeFileSync(page, og + twitter);
  check('');
});
