export type Catalog = Record<string, { version: string; title: string }>;
type Bookmark = { path: string; progress: number };
export interface Visit {
  last: number;
  previous?: number;
  seen: Record<string, string>;
  bookmark?: Bookmark;
  bookmarkRevision: number;
}

export function readVisit(raw: string | null): Visit | undefined {
  if (!raw) return;
  try {
    const visit = JSON.parse(raw);
    if (Number.isFinite(visit?.last) && visit.seen && typeof visit.seen === 'object' &&
        !Array.isArray(visit.seen) && Object.values(visit.seen).every(value => typeof value === 'string')) {
      // Records saved before cross-tab synchronization have no revision.
      if (!Number.isSafeInteger(visit.bookmarkRevision)) visit.bookmarkRevision = 0;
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
  return {
    last: now, previous: Number.isFinite(previous) ? previous : undefined,
    seen, bookmark, bookmarkRevision: saved?.bookmarkRevision ?? 0,
  };
}

export function recordProgress(visit: Visit, path: string, version: string, progress: number, revision: number) {
  // A clear also advances the revision, so a delayed save cannot resurrect a finished article.
  if (visit.bookmarkRevision !== revision || visit.seen[path] !== version) return;
  if (!Number.isFinite(progress) || progress < .01) return;
  const finished = progress >= .99;
  if (finished && visit.bookmark?.path !== path) return;
  if (!finished && visit.bookmark?.path === path && visit.bookmark.progress === progress) return;
  const bookmark = finished ? undefined : { path, progress };
  return { ...visit, bookmark, bookmarkRevision: revision + 1 };
}

export function observeReadingScroll(view: Window, onScroll: () => void, flush: () => void) {
  const inspector = view.document.querySelector<HTMLElement>('.inspector');
  const listen = () => view.addEventListener('scroll', onScroll, { passive: true });
  // The inspector may already be open on a direct ?inspect=1 visit.
  if (!inspector || inspector.hidden) listen();
  if (!inspector) return;

  let frame: number | undefined;
  inspector.addEventListener('beforeinspect', () => {
    if (frame !== undefined) view.cancelAnimationFrame(frame);
    view.removeEventListener('scroll', onScroll);
    flush();
  });
  inspector.addEventListener('afterinspect', () => {
    // The toolbar's extra scroll space disappears on close. Ignore the
    // browser's adjustments until two consecutive frames agree.
    let lastY: number | undefined;
    function settle() {
      const y = view.scrollY;
      if (lastY === y) {
        frame = undefined;
        return listen();
      }
      lastY = y;
      frame = view.requestAnimationFrame(settle);
    }
    frame = view.requestAnimationFrame(settle);
  });
}
