import { spawnSync } from 'node:child_process';
import { basename, dirname } from 'node:path';

export function lastEditDate(filePath: string) {
  const log = spawnSync('git', [
    '--literal-pathspecs', 'log', '--follow', '--find-renames', '--diff-filter=MR',
    '--format=%cs', '--raw', '--no-abbrev', '--no-color', '--', basename(filePath),
  ], { cwd: dirname(filePath), encoding: 'utf8' });
  if (log.status !== 0) return;

  let date: string | undefined;
  for (const line of log.stdout.split(/\r?\n/)) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(line)) date = line;
    if (!line.startsWith(':')) continue;
    // --raw lists both file modes followed by the old and new blob IDs.
    // A rename or permission change alone leaves the blob untouched.
    const [, , before, after] = line.split(' ', 4);
    if (before !== after) return date;
  }
}
