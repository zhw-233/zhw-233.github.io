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

  let cancelWait: (() => void) | undefined;
  inspector.addEventListener('beforeinspect', () => {
    cancelWait?.();
    view.removeEventListener('scroll', onScroll);
    flush();
  });
  inspector.addEventListener('afterinspect', () => {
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
      const active = view.document.activeElement;
      if (active?.closest('input, textarea, select, [contenteditable]')) return;
      if (event.key === ' ' && active?.closest('button')) return;
      resume();
    }, options);
    view.addEventListener('wheel', event => {
      if (!event.defaultPrevented && !event.ctrlKey && event.deltaY) resume();
    }, options);
    view.addEventListener('touchmove', event => {
      if (!event.defaultPrevented && event.touches.length === 1) resume();
    }, options);
  });
}
