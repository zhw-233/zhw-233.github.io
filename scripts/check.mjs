import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const MODES = new Set(['all', 'test', 'preview', 'build']);
const USAGE = '用法：npm run check -- [all|test|preview|build]';
const REPO_ROOT = fileURLToPath(new URL('..', import.meta.url));

export function parseMode(argv = process.argv.slice(2)) {
  if (argv.length === 0) return { mode: 'all' };
  if (argv.length === 1 && (argv[0] === '--help' || argv[0] === '-h')) return { help: true };
  if (argv.length === 1 && MODES.has(argv[0])) return { mode: argv[0] };
  return { error: `未知或多余参数：${argv.join(' ')}\n${USAGE}` };
}

export function buildPlan(mode, baseEnv = process.env) {
  const cleanEnv = { ...baseEnv };
  delete cleanEnv.BASE_PATH;

  const previewEnv = {
    ...baseEnv,
    BASE_PATH: '/preview/',
    SITE_URL: baseEnv.SITE_URL || 'https://preview.invalid',
  };

  const steps = {
    test: { label: '单元测试（npm test）', args: ['test'], env: cleanEnv },
    preview: {
      label: '子路径构建与静态检查（BASE_PATH=/preview/）',
      args: ['run', 'build'],
      env: previewEnv,
    },
    build: {
      label: '默认根路径构建与静态检查（npm run build）',
      args: ['run', 'build'],
      env: cleanEnv,
    },
  };

  return mode === 'all' ? [steps.test, steps.preview, steps.build] : [steps[mode]];
}

function runNpm(args, env) {
  const npmExecPath = process.env.npm_execpath;
  if (npmExecPath && /\.[cm]?js$/i.test(npmExecPath)) {
    return spawnSync(process.execPath, [npmExecPath, ...args], {
      cwd: REPO_ROOT,
      env,
      stdio: 'inherit',
    });
  }
  const command = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  return spawnSync(command, args, {
    cwd: REPO_ROOT,
    env,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
}

export function main(argv = process.argv.slice(2)) {
  const parsed = parseMode(argv);
  if (parsed.help) {
    console.log(`${USAGE}\n默认 all 会串行执行：单元测试 -> /preview/ 构建检查 -> 默认根路径构建检查。`);
    return 0;
  }
  if (parsed.error) {
    console.error(parsed.error);
    return 2;
  }

  for (const step of buildPlan(parsed.mode)) {
    console.log(`\n[check] ${step.label}`);
    const result = runNpm(step.args, step.env);
    if (result.error) {
      console.error(`[check] 执行失败：${result.error.message}`);
      return 1;
    }
    if (result.signal) {
      console.error(`[check] 被信号中断：${result.signal}`);
      return 1;
    }
    if (result.status !== 0) return result.status ?? 1;
  }

  console.log(`\n[check] 全部通过（${parsed.mode}）。`);
  return 0;
}

const scriptPath = fileURLToPath(import.meta.url);
if (process.argv[1] && resolve(process.argv[1]) === scriptPath) {
  process.exit(main());
}
