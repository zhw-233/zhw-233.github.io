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
  const mixedCase = `<meta http-equiv="Content-Security-Policy" content="script-src 'self'">`;
  const multiToken = `<meta http-equiv="x Content-Security-Policy" content="script-src 'self'">`;
  const script = '<script src="./theme.js"></script>';
  writeFileSync(join(dist, 'theme.js'), '');
  check(policy + script);
  check(mixedCase + script);
  check(script + policy, /内容安全策略.*脚本/);
  check(multiToken + script, /内容安全策略.*脚本/);
  check(`<head><template>${policy}</template>${script}</head>`, /<head>|内容安全策略/);
  check(`<head><noscript>${policy}</noscript>${script}</head>`, /<head>|内容安全策略/);
  check(`<p>body</p>${policy}${script}`, /<head>|内容安全策略/);
});

test('subpath markdown rewrites raw HTML resources without breaking explicit IDs or <pre> blocks', async t => {
  const { dist, publicRoot, check } = createSite(t, { SITE_URL: 'https://example.org', BASE_PATH: '/preview/' });
  for (const root of [publicRoot, dist]) {
    mkdirSync(join(root, 'media'), { recursive: true });
    writeFileSync(join(root, 'media/a.webp'), 'a');
    writeFileSync(join(root, 'media/b.webp'), 'b');
    writeFileSync(join(root, 'media/poster.webp'), 'p');
  }
  const prevBase = process.env.BASE_PATH;
  process.env.BASE_PATH = '/preview/';
  let code;
  try {
    const mod = await import(`../astro.config.mjs?subpath-test=${Date.now()}`);
    const renderer = await mod.default.markdown.processor.createRenderer({ syntaxHighlight: 'prism' });
    ({ code } = await renderer.render([
      '## Same',
      '<h2 id="same">Explicit</h2>',
      '<pre id="example"><code>x</code></pre>',
      '<a href="/media/a.webp">原图</a>',
      '<picture><source srcset="/media/a.webp 1x, /media/b.webp 2x"><img src="/media/a.webp" alt="图"></picture>',
      '<video poster="/media/poster.webp"></video>',
    ].join('\n\n')));
  } finally {
    if (prevBase === undefined) delete process.env.BASE_PATH;
    else process.env.BASE_PATH = prevBase;
  }
  assert.match(code, /<h2 id="section-same">Same<\/h2>/);
  assert.match(code, /<h2 id="same">Explicit<\/h2>/);
  assert.match(code, /<pre id="example"><code>x<\/code><\/pre>/);
  assert.match(code, /href="\/preview\/media\/a\.webp"/);
  assert.match(code, /srcset="\/preview\/media\/a\.webp 1x, \/preview\/media\/b\.webp 2x"/);
  assert.match(code, /poster="\/preview\/media\/poster\.webp"/);
  check(code);
  check('<img srcset="/preview/media/missing.webp 2x" src="/preview/media/a.webp">', /missing\.webp（找不到目标文件/);
  check('<img srcset="/preview/media/a.webp nonsense" src="/preview/media/a.webp">', /srcset 描述符无效/);
  check('<div poster="/preview/media/poster.webp"></div><img src="/preview/media/a.webp"><img src="/preview/media/b.webp">', /poster\.webp.*没有公开页面引用/);
});

test('unreferenced public HTML cannot self-approve itself or another attachment', t => {
  const { dist, publicRoot, check } = createSite(t);
  const orphan = '<div id="top"></div><a href="#top">top</a><a href="/secret.txt">secret</a>';
  for (const root of [publicRoot, dist]) {
    writeFileSync(join(root, 'orphan.html'), orphan);
    writeFileSync(join(root, 'secret.txt'), 'secret');
  }
  check('<p>home</p>', /orphan\.html.*没有公开页面引用/);
});

test('an orphaned share image is rejected and a directory index cannot spoof a missing PNG', t => {
  const origin = 'https://example.org';
  const { dist, check } = createSite(t, { SITE_URL: origin, BASE_PATH: '/preview/' });
  mkdirSync(join(dist, 'share/blog'), { recursive: true });
  writeFileSync(join(dist, 'share/blog/orphan.png'), '');
  check('<a href="/preview/share/blog/orphan.png">preview</a>', /orphan\.png 没有对应的公开页面/);

  rmSync(join(dist, 'share/blog/orphan.png'));
  mkdirSync(join(dist, 'blog/post'), { recursive: true });
  mkdirSync(join(dist, 'share/blog/post.png'), { recursive: true });
  writeFileSync(join(dist, 'share/blog/post.png/index.html'), '');
  const image = origin + '/preview/share/blog/post.png';
  writeFileSync(
    join(dist, 'blog/post/index.html'),
    `<meta property="og:image" content="${image}"><meta name="twitter:image" content="${image}">`,
  );
  check('', /缺少公开页面对应的分享图 share\/blog\/post\.png/);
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
