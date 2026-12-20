import { spawnSync } from 'node:child_process';
import { basename, dirname } from 'node:path';

export function lastEditDate(filePath: string) {
  const log = spawnSync('git', [
    '--literal-pathspecs', 'log', '--follow', '--find-renames', '--diff-filter=MR',
    '--format=%cs', '--name-status', '--no-color', '--', basename(filePath),
  ], { cwd: dirname(filePath), encoding: 'utf8' });
  if (log.status !== 0) return;

  // Git reports a pure rename as R100 and a rename with edits as e.g. R092.
  let date;
  for (const line of log.stdout.split(/\r?\n/)) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(line)) date = line;
    else if (/^(M|R0\d{2})\t/.test(line)) return date;
  }
}
