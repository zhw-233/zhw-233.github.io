import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeVisitPath,
  observeReadingScroll,
  readingProgress,
  readVisit,
  recordProgress,
  visitPage,
} from '../src/lib/visits.ts';

const catalog = {
  '/blog/a/': { version: 'a1', title: '文章' },
  '/projects/b/': { version: 'b1', title: '项目' },
};
const first = visitPage(catalog, '/', 1000);

test('first visit establishes a baseline and normal navigation preserves the last visit time', () => {
  assert.deepEqual(first.seen, { '/blog/a/': 'a1', '/projects/b/': 'b1' });
  assert.equal(first.previous, undefined);
  const next = visitPage(catalog, '/', 3601000, first);
  assert.equal(next.previous, 1000);
  const within = visitPage(catalog, '/blog/', 3602000, next);
  assert.equal(within.previous, 1000);
  assert.equal(visitPage(catalog, '/', 7202000, within).previous, 3602000);
});

test('a new or edited entry stays unread until its detail page is visited', () => {
  const changed = {
    ...catalog,
    '/blog/a/': { ...catalog['/blog/a/'], version: 'a2' },
    '/projects/c/': { version: 'c1', title: '新项目' },
  };
  const home = visitPage(changed, '/', 2000, first);
  assert.equal(home.seen['/blog/a/'], 'a1');
  assert.equal(home.seen['/projects/c/'], undefined);
  const project = visitPage(changed, '/projects/c/', 3000, home);
  assert.equal(project.seen['/projects/c/'], 'c1');
  assert.equal(project.seen['/blog/a/'], 'a1');
  assert.equal(visitPage(changed, '/blog/a/', 4000, project).seen['/blog/a/'], 'a2');
});

test('bookmarks are valid only for the public article version they came from', () => {
  const bookmark = { path: '/blog/a/', progress: .42 };
  const saved = { ...first, bookmark };
  assert.deepEqual(visitPage(catalog, '/', 2000, saved).bookmark, bookmark);
  assert.equal(visitPage({}, '/', 2000, saved).bookmark, undefined);
  const revised = { '/blog/a/': { version: 'a2', title: '文章' } };
  assert.equal(visitPage(revised, '/blog/a/', 2000, saved).bookmark, undefined);
  assert.equal(visitPage(catalog, '/', 2000, { ...saved, bookmark: { ...bookmark, progress: 3 } }).bookmark, undefined);
});

test('unusable or missing local storage data falls back to an initial visit', () => {
  for (const raw of [null, '{', 'null', '{}', '{"last":1,"seen":{"x":1}}']) assert.equal(readVisit(raw), undefined);
  assert.deepEqual(readVisit(JSON.stringify(first))?.seen, first.seen);
});

test('delayed writes cannot rewind or restore a bookmark updated by another tab', () => {
  const a = '/blog/a/';
  const old = recordProgress(first, a, 'a1', .71, 0);
  const newer = recordProgress(old, a, 'a1', .85, old.bookmarkRevision);
  assert.equal(recordProgress(newer, a, 'a1', .71, old.bookmarkRevision), undefined);
  assert.equal(recordProgress(newer, a, 'a1', 1, old.bookmarkRevision), undefined);
  const finished = recordProgress(newer, a, 'a1', 1, newer.bookmarkRevision);
  assert.equal(finished.bookmark, undefined);
  const reopened = visitPage(catalog, '/', 4000, readVisit(JSON.stringify(finished)));
  assert.equal(recordProgress(reopened, a, 'a1', .71, old.bookmarkRevision), undefined);
  assert.equal(recordProgress(reopened, a, 'a1', .71, 0), undefined);
});

test('a newer bookmark for another article survives stale scroll and completion', () => {
  const a = '/blog/a/';
  const b = '/blog/b/';
  const old = recordProgress({ ...first, seen: { ...first.seen, [b]: 'b1' } }, a, 'a1', .37, 0);
  const latest = recordProgress(old, b, 'b1', .71, old.bookmarkRevision);
  assert.equal(recordProgress(latest, a, 'a1', .37, old.bookmarkRevision), undefined);
  assert.equal(recordProgress(latest, a, 'a1', 1, latest.bookmarkRevision), undefined);
  assert.deepEqual(latest.bookmark, { path: b, progress: .71 });
  const active = recordProgress(latest, a, 'a1', .58, latest.bookmarkRevision);
  assert.deepEqual(active.bookmark, { path: a, progress: .58 });
});

test('legacy records are readable and unchanged or obsolete positions do not write', () => {
  const saved = readVisit(JSON.stringify({ last: 1000, seen: first.seen, bookmark: { path: '/blog/a/', progress: .37 } }));
  assert.equal(saved.bookmarkRevision, 0);
  for (const progress of [0, .37, NaN]) assert.equal(recordProgress(saved, '/blog/a/', 'a1', progress, 0), undefined);
  assert.equal(recordProgress(saved, '/blog/a/', 'a2', .71, 0), undefined);
});

function reader(inspecting = false) {
  const inspector = Object.assign(new EventTarget(), { hidden: !inspecting });
  const frames = new Map();
  let id = 0;
  let animation;
  const view = Object.assign(new EventTarget(), {
    document: { querySelector: () => inspector },
    requestAnimationFrame(callback) { frames.set(++id, callback); return id; },
    cancelAnimationFrame(handle) { frames.delete(handle); },
    scrollTo({ top, behavior }) {
      if (behavior === 'instant') frames.delete(animation);
      this.scrollY = top;
    },
    scrollY: 0,
  });
  let pending;
  const saves = [];
  function flush() {
    if (pending !== undefined) saves.push(pending);
    pending = undefined;
  }
  function scroll(y) {
    view.scrollY = y;
    view.dispatchEvent(new Event('scroll'));
  }
  const tracker = observeReadingScroll(view, () => { pending = view.scrollY; }, flush);
  return {
    saves, flush, scroll, tracker,
    input(type, props = {}) {
      view.dispatchEvent(Object.assign(new Event(type), props));
    },
    smoothScrollTo(y) { animation = view.requestAnimationFrame(() => scroll(y)); },
    open() { inspector.dispatchEvent(new Event('beforeinspect')); inspector.hidden = false; },
    close() { inspector.hidden = true; inspector.dispatchEvent(new Event('afterinspect')); },
    tick() {
      const callbacks = [...frames.values()];
      frames.clear();
      for (const callback of callbacks) callback();
    },
  };
}

test('inspection flushes pending reading and ignores scrolling through toolbar removal', () => {
  const page = reader();
  page.scroll(430);
  page.open();
  assert.deepEqual(page.saves, [430]);
  page.scroll(1098);
  page.close();
  page.tick();
  page.scroll(1000);
  page.tick();
  page.scroll(999);
  page.tick();
  page.tick();
  page.flush();
  assert.deepEqual(page.saves, [430]);
  page.scroll(1000);
  page.flush();
  assert.deepEqual(page.saves, [430, 1000]);
});

test('direct inspection and fast reopening stay paused until the final close settles', () => {
  const page = reader(true);
  page.scroll(1140);
  page.close();
  page.tick();
  page.open();
  page.tick();
  page.tick();
  page.scroll(1000);
  page.close();
  page.tick();
  page.tick();
  page.flush();
  assert.deepEqual(page.saves, []);
  page.scroll(650);
  page.flush();
  assert.deepEqual(page.saves, [650]);
});

test('a page turn, wheel or touch scroll takes over from unfinished inspector scrolling', () => {
  for (const [type, props] of [
    ['keydown', { key: 'PageUp' }],
    ['keydown', { key: 'PageDown' }],
    ['wheel', { deltaY: -120 }],
    ['touchmove', { touches: [{}] }],
  ]) {
    const page = reader();
    page.scroll(420);
    page.open();
    page.scroll(750);
    page.close();
    page.tick();
    page.scroll(940);
    page.tick();
    page.input(type, props);
    page.flush();
    assert.deepEqual(page.saves, [420], 'input alone must not write the inspector position');
    page.scroll(860);
    page.flush();
    assert.deepEqual(page.saves, [420, 860], props.key ?? type);
  }
});

test('an unfinished scroll to the footer cannot overwrite a swipe immediately after Escape', () => {
  const page = reader(true);
  page.scroll(720);
  page.smoothScrollTo(1000);
  page.close();
  page.input('touchmove', { touches: [{}] });
  page.scroll(600);
  page.tick();
  page.flush();
  assert.deepEqual(page.saves, [600]);
});

test('unrelated input and a rapid reopen cannot turn automatic scrolling into progress', () => {
  const page = reader(true);
  page.close();
  page.input('keydown', { key: 'Escape' });
  page.input('keydown', { key: 'PageUp', ctrlKey: true });
  page.input('wheel', { deltaY: 0, deltaX: 80 });
  page.input('wheel', { deltaY: 80, ctrlKey: true });
  page.input('touchmove', { touches: [{}, {}] });
  page.scroll(910);
  page.open();
  page.input('keydown', { key: 'PageUp' });
  page.scroll(760);
  page.close();
  page.scroll(700);
  page.flush();
  assert.deepEqual(page.saves, []);
  page.input('keydown', { key: 'ArrowUp' });
  page.scroll(650);
  page.flush();
  assert.deepEqual(page.saves, [650]);
});

test('a stale cached catalog cannot delete newer seen entries or bookmarks on bfcache restore', () => {
  const newerCatalog = {
    ...catalog,
    '/blog/a/': { version: 'a2', title: '文章（新版）' },
    '/blog/new/': { version: 'n1', title: '新文章' },
  };
  const onNewHome = visitPage(newerCatalog, '/blog/new/', 2000, first, 2000);
  const bookmarked = recordProgress(onNewHome, '/blog/new/', 'n1', .71, onNewHome.bookmarkRevision);
  // Restoring an older cached home page (catalogTime = 1000 < 2000) must preserve newer data.
  const restored = visitPage(catalog, '/', 2500, bookmarked, 1000);
  assert.deepEqual(restored.bookmark, { path: '/blog/new/', progress: .71 });
  assert.equal(restored.seen['/blog/new/'], 'n1');
  assert.equal(restored.catalogTime, 2000);

  // Restoring an older cached detail page for /blog/a/ must not downgrade its newer seen version.
  const readNewA = visitPage(newerCatalog, '/blog/a/', 2600, bookmarked, 2000);
  const staleA = visitPage(catalog, '/blog/a/', 2700, readNewA, 1000);
  assert.equal(staleA.seen['/blog/a/'], 'a2');

  // Restoring an older cached page for an article deleted in the newer catalog must not re-add it to seen.
  const removedCatalog = { '/blog/new/': { version: 'n1', title: '新文章' } };
  const afterRemoval = visitPage(removedCatalog, '/', 3000, bookmarked, 3000);
  assert.equal(afterRemoval.seen['/blog/a/'], undefined);
  const staleRemoved = visitPage(catalog, '/blog/a/', 3100, afterRemoval, 1000);
  assert.equal(staleRemoved.seen['/blog/a/'], undefined);
  assert.equal(recordProgress(staleRemoved, '/blog/a/', 'a1', .5, staleRemoved.bookmarkRevision), undefined);
});

test('observeReadingScroll exposes inactive state while inspecting and settling after exit', () => {
  const page = reader();
  assert.equal(page.tracker.isActive(), true);
  page.open();
  assert.equal(page.tracker.isActive(), false);
  page.close();
  assert.equal(page.tracker.isActive(), false);
  page.tick();
  assert.equal(page.tracker.isActive(), false);
  page.tick();
  assert.equal(page.tracker.isActive(), true);
});

test('normalizeVisitPath handles index.html suffixes, encoded segments and malformed escapes', () => {
  assert.equal(normalizeVisitPath('/blog/a'), '/blog/a/');
  assert.equal(normalizeVisitPath('/blog/a/'), '/blog/a/');
  assert.equal(normalizeVisitPath('/blog/a/index.html'), '/blog/a/');
  assert.equal(normalizeVisitPath('/preview/blog/a/index.html'), '/preview/blog/a/');
  assert.equal(normalizeVisitPath('/index.html'), '/');
  assert.equal(normalizeVisitPath('/blog/%E4%B8%AD%E6%96%87/'), '/blog/中文/');
  assert.equal(normalizeVisitPath('/blog/%ZZ'), '/blog/%ZZ/');
});

test('readingProgress clears bookmarks when an article fits inside a wider viewport', () => {
  // Short article completely visible inside viewport -> finished (1).
  assert.equal(readingProgress({ top: 180, bottom: 620, height: 440 }, 800), 1);
  // Short article still partly below fold -> not finished yet.
  assert.equal(readingProgress({ top: 450, bottom: 890, height: 440 }, 800), undefined);
  // Hidden / unmeasured element must never falsely finish.
  assert.equal(readingProgress({ top: 0, bottom: 0, height: 0 }, 800), undefined);
  // Normal long article mid-read & top.
  assert.equal(readingProgress({ top: 100, bottom: 2100, height: 2000 }, 800), undefined);
  assert.equal(readingProgress({ top: -600, bottom: 1400, height: 2000 }, 800), 0.5);
  assert.equal(readingProgress({ top: -1200, bottom: 800, height: 2000 }, 800), 1);

  const bookmarked = recordProgress(first, '/blog/a/', 'a1', .42, 0);
  const cleared = recordProgress(bookmarked, '/blog/a/', 'a1', 1, bookmarked.bookmarkRevision);
  assert.equal(cleared.bookmark, undefined);
  assert.equal(cleared.bookmarkRevision, bookmarked.bookmarkRevision + 1);
});

test('readVisit sanitizes corrupted optional fields while keeping valid visit history', () => {
  const sanitized = readVisit(JSON.stringify({
    last: 1000,
    previous: 'bad',
    seen: { '/blog/a/': 'a1' },
    bookmark: { path: 123, progress: 2 },
    bookmarkRevision: -5,
    catalogTime: -1,
  }));
  assert.deepEqual(sanitized, {
    last: 1000,
    previous: undefined,
    seen: { '/blog/a/': 'a1' },
    bookmark: undefined,
    bookmarkRevision: 0,
  });
});
