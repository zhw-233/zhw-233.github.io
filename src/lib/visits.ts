export type Catalog = Record<string, { version: string; title: string }>;
type Bookmark = { path: string; progress: number };
export interface Visit {
  last: number;
  previous?: number;
  seen: Record<string, string>;
  bookmark?: Bookmark;
}

export function readVisit(raw: string | null): Visit | undefined {
  if (!raw) return;
  try {
    const visit = JSON.parse(raw);
    if (Number.isFinite(visit?.last) && visit.seen && typeof visit.seen === 'object' &&
        !Array.isArray(visit.seen) && Object.values(visit.seen).every(value => typeof value === 'string')) {
      return visit;
    }
  } catch { /* 损坏的记录按初访处理。 */ }
}

export function visitPage(catalog: Catalog, path: string, now: number, saved?: Visit): Visit {
  // 半小时之内的站内跳转算同一次来访。首次到访只记录基准，不把全站标成新内容。
  const previous = saved && now - saved.last >= 30 * 60_000 ? saved.last : saved?.previous;
  const seen: Visit['seen'] = {};
  for (const [url, { version }] of Object.entries(catalog)) {
    if (!saved || url === path) seen[url] = version;
    else if (saved.seen[url]) seen[url] = saved.seen[url];
  }

  const mark = saved?.bookmark;
  const bookmark = mark && typeof mark.path === 'string' && Object.hasOwn(catalog, mark.path)
    && saved.seen[mark.path] === catalog[mark.path].version
    && Number.isFinite(mark.progress) && mark.progress > 0 && mark.progress < 1 ? mark : undefined;
  return { last: now, previous: Number.isFinite(previous) ? previous : undefined, seen, bookmark };
}
