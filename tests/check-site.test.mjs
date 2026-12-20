import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import config from '../astro.config.mjs';

const checker = fileURLToPath(new URL('../scripts/check-site.mjs', import.meta.url));

test('the production checker validates HTML IDs, headings and footnote links', async t => {
  const cwd = mkdtempSync(join(tmpdir(), 'site-check-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  mkdirSync(join(cwd, 'public'));
  mkdirSync(join(cwd, 'dist'));
  writeFileSync(join(cwd, 'dist/404.html'), '<button id="lost-cat"></button>');
  function check(html, error) {
    writeFileSync(join(cwd, 'dist/index.html'), html);
    const result = spawnSync(process.execPath, [checker], { cwd, encoding: 'utf8' });
    assert.equal(result.status, error ? 1 : 0, result.stderr);
    if (error) assert.match(result.stderr, error);
  }

  const renderer = await config.markdown.processor.createRenderer({ syntaxHighlight: false });
  const { code } = await renderer.render('## 中文\n\n[目录](#中文) 重复引用[^注释]和[^注释]。\n\n[^注释]: 说明');
  assert.match(code, /data-footnote-backref/);
  check(code + '<span id=note></span><a HREF="#note">链接</a>');
  check('<div ID=note></div><p id="&#110;ote"></p>', /重复 ID/);
  check('<div iD=" "></div>', /空白 ID/);
  check('<a href="#不存在">链接</a>', /找不到目标标题或锚点/);
  check('<i data-comment-term="same"></i><b data-comment-term="same"></b>', /相同的评论标识/);
});
