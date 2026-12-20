import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { lastEditDate } from '../src/lib/last-edit-date.ts';

test('only content edits advance the date across Git renames and permission changes', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'post-history-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' });
  git('init', '-q');
  git('config', 'user.name', 'Test');
  git('config', 'user.email', 'test@example.invalid');
  function commit(day, ...modeChange) {
    git('add', '--all');
    if (modeChange.length) git('update-index', ...modeChange);
    execFileSync('git', ['commit', '-qm', day, '--no-gpg-sign'], {
      cwd, env: { ...process.env, GIT_COMMITTER_DATE: day + 'T12:00:00Z' },
    });
  }

  writeFileSync(join(cwd, 'one.md'), '正文内容\n'.repeat(30));
  commit('2026-01-01', '--chmod=-x', 'one.md');
  commit('2026-01-02', '--chmod=+x', 'one.md');
  assert.match(git('diff', '--raw', 'HEAD^', 'HEAD'), /^:100644 100755 /);
  assert.equal(lastEditDate(join(cwd, 'one.md')), undefined);
  appendFileSync(join(cwd, 'one.md'), '修改\n');
  commit('2026-01-03', '--chmod=-x', 'one.md');
  git('mv', 'one.md', 'two.md');
  commit('2026-01-04');
  assert.equal(lastEditDate(join(cwd, 'two.md')), '2026-01-03');

  git('mv', 'two.md', 'three.md');
  appendFileSync(join(cwd, 'three.md'), '改名的同时修改正文\n');
  commit('2026-01-05');
  assert.equal(lastEditDate(join(cwd, 'three.md')), '2026-01-05');
  git('mv', 'three.md', '最后 一篇.md');
  commit('2026-01-06');
  commit('2026-01-07', '--chmod=+x', '最后 一篇.md');
  assert.equal(lastEditDate(join(cwd, '最后 一篇.md')), '2026-01-05');
});
