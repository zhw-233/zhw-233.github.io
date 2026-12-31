import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { buildPlan, parseMode } from '../scripts/check.mjs';

test('parseMode 解析默认、单步、帮助与非法参数', () => {
  assert.deepEqual(parseMode([]), { mode: 'all' });
  assert.deepEqual(parseMode(['all']), { mode: 'all' });
  assert.deepEqual(parseMode(['test']), { mode: 'test' });
  assert.deepEqual(parseMode(['preview']), { mode: 'preview' });
  assert.deepEqual(parseMode(['build']), { mode: 'build' });
  assert.deepEqual(parseMode(['--help']), { help: true });
  assert.deepEqual(parseMode(['-h']), { help: true });

  const unknown = parseMode(['invalid']);
  assert.ok(unknown.error);
  const extra = parseMode(['test', 'build']);
  assert.ok(extra.error);
});

test('buildPlan 默认先跑单测，再跑子路径构建，最后落回默认根路径构建', () => {
  const plan = buildPlan('all', { BASE_PATH: '/stale/', PATH: '/usr/bin' });
  assert.equal(plan.length, 3);
  assert.deepEqual(plan.map(step => step.args), [['test'], ['run', 'build'], ['run', 'build']]);

  assert.equal('BASE_PATH' in plan[0].env, false);
  assert.equal(plan[1].env.BASE_PATH, '/preview/');
  assert.equal(plan[1].env.SITE_URL, 'https://preview.invalid');
  assert.equal('BASE_PATH' in plan[2].env, false);
});

test('buildPlan 在外部提供 SITE_URL 时沿用该地址', () => {
  const [preview] = buildPlan('preview', { SITE_URL: 'https://example.com' });
  assert.equal(preview.env.BASE_PATH, '/preview/');
  assert.equal(preview.env.SITE_URL, 'https://example.com');
});

test('check.mjs CLI 对帮助返回 0，对非法参数返回 2', () => {
  const help = spawnSync(process.execPath, ['scripts/check.mjs', '--help'], { encoding: 'utf8' });
  assert.equal(help.status, 0);
  assert.match(help.stdout, /npm run check/);

  const bad = spawnSync(process.execPath, ['scripts/check.mjs', 'nope'], { encoding: 'utf8' });
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /未知或多余参数/);
});
