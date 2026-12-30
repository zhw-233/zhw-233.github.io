export type Catalog = Record<string, { version: string; title: string }>;
type Bookmark = { path: string; progress: number };
export interface Visit {
  last: number;
  previous?: number;
  seen: Record<string, string>;
  bookmark?: Bookmark;
  bookmarkRevision: number;
  catalogTime?: number;
}

function validBookmark(mark: unknown): Bookmark | undefined {
  if (!mark || typeof mark !== 'object') return;
  const { path, progress } = mark as { path?: unknown; progress?: unknown };
  if (typeof path === 'string' && Number.isFinite(progress) && (progress as number) > 0 && (progress as number) < 1) {
    return { path, progress: progress as number };
  }
}

export function normalizeVisitPath(pathname: string) {
  let decoded = pathname;
  try { decoded = decodeURI(pathname); } catch { /* 保留原始路径。 */ }
  return decoded.replace(/\/index\.html$/i, '/').replace(/\/?$/, '/');
}

export function readingProgress(
  rect: Pick<DOMRect, 'top' | 'bottom' | 'height'>,
  viewportHeight: number,
): number | undefined {
  if (!Number.isFinite(viewportHeight) || viewportHeight <= 0 || rect.height <= 0) return;
  if (rect.bottom <= viewportHeight) return 1;
  const distance = rect.height - viewportHeight;
  if (distance <= 0 || rect.top >= 0) return;
  return -rect.top / distance;
}

export function readVisit(raw: string | null): Visit | undefined {
  if (!raw) return;
  try {
    const visit = JSON.parse(raw);
    if (Number.isFinite(visit?.last) && visit.seen && typeof visit.seen === 'object' &&
        !Array.isArray(visit.seen) && Object.values(visit.seen).every(value => typeof value === 'string')) {
      const result: Visit = {
        last: visit.last,
        previous: Number.isFinite(visit.previous) ? visit.previous : undefined,
        seen: { ...visit.seen },
        bookmark: validBookmark(visit.bookmark),
        // Records saved before cross-tab synchronization have no revision.
        bookmarkRevision: Number.isSafeInteger(visit.bookmarkRevision) && visit.bookmarkRevision >= 0
          ? visit.bookmarkRevision : 0,
      };
      if (Number.isSafeInteger(visit.catalogTime) && visit.catalogTime >= 0) {
        result.catalogTime = visit.catalogTime;
      }
      return result;
    }
  } catch { /* 损坏的记录按初访处理。 */ }
}

export function visitPage(catalog: Catalog, path: string, now: number, saved?: Visit, catalogTime = 0): Visit {
  // 半小时之内的站内跳转算同一次来访。首次到访只记录基准，不把全站标成新内容。
  const previous = saved && now - saved.last >= 30 * 60_000 ? saved.last : saved?.previous;
  const savedTime = Number.isSafeInteger(saved?.catalogTime) && saved!.catalogTime! >= 0 ? saved!.catalogTime! : 0;
  const currentTime = Number.isSafeInteger(catalogTime) && catalogTime >= 0 ? catalogTime : 0;
  const stale = !!saved && currentTime < savedTime;

  if (stale) {
    // A bfcache-restored older page must never prune newer seen entries, re-add removed pages or drop newer bookmarks.
    return {
      last: now,
      previous: Number.isFinite(previous) ? previous : undefined,
      seen: { ...saved.seen },
      bookmark: validBookmark(saved.bookmark),
      bookmarkRevision: saved.bookmarkRevision,
      catalogTime: savedTime,
    };
  }

  const seen: Visit['seen'] = {};
  for (const [url, { version }] of Object.entries(catalog)) {
    if (!saved || url === path) seen[url] = version;
    else if (Object.hasOwn(saved.seen, url) && saved.seen[url]) seen[url] = saved.seen[url];
  }

  const mark = validBookmark(saved?.bookmark);
  const bookmark = mark && Object.hasOwn(catalog, mark.path)
    && saved?.seen[mark.path] === catalog[mark.path].version ? mark : undefined;
  const next: Visit = {
    last: now,
    previous: Number.isFinite(previous) ? previous : undefined,
    seen,
    bookmark,
    bookmarkRevision: saved?.bookmarkRevision ?? 0,
  };
  const nextCatalogTime = Math.max(currentTime, savedTime);
  if (nextCatalogTime > 0) next.catalogTime = nextCatalogTime;
  return next;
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
  let active = false;
  const listen = () => {
    active = true;
    view.addEventListener('scroll', onScroll, { passive: true });
  };
  // The inspector may already be open on a direct ?inspect=1 visit.
  if (!inspector || inspector.hidden) listen();
  if (!inspector) return { isActive: () => active };

  let cancelWait: (() => void) | undefined;
  inspector.addEventListener('beforeinspect', () => {
    cancelWait?.();
    active = false;
    view.removeEventListener('scroll', onScroll);
    flush();
  });
  inspector.addEventListener('afterinspect', () => {
    active = false;
    // Stop Tab's smooth scroll before it can override the reader's first swipe.
    view.scrollTo({ top: view.scrollY, behavior: 'instant' });
    // Ignore toolbar layout adjustments until two frames agree or the reader takes over.
    const inputs = new AbortController();
    const options = { passive: true, signal: inputs.signal };
    let lastY: number | undefined;
    let frame = view.requestAnimationFrame(settle);
    cancelWait = () => {
      view.cancelAnimationFrame(frame);
      inputs.abort();
      cancelWait = undefined;
    };
    function resume() {
      cancelWait?.();
      listen();
    }
    function settle() {
      const y = view.scrollY;
      if (lastY === y) return resume();
      lastY = y;
      frame = view.requestAnimationFrame(settle);
    }

    // Only a subsequent scroll should mark progress as pending.
    view.addEventListener('keydown', event => {
      if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
      if (!['PageUp', 'PageDown', 'ArrowUp', 'ArrowDown', 'Home', 'End', ' '].includes(event.key)) return;
      const activeEl = view.document.activeElement;
      if (activeEl?.closest('input, textarea, select, [contenteditable]')) return;
      if (event.key === ' ' && activeEl?.closest('button')) return;
      resume();
    }, options);
    view.addEventListener('wheel', event => {
      if (!event.defaultPrevented && !event.ctrlKey && event.deltaY) resume();
    }, options);
    view.addEventListener('touchmove', event => {
      if (!event.defaultPrevented && event.touches.length === 1) resume();
    }, options);
  });

  return { isActive: () => active };
}
