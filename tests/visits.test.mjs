import test from 'node:test';
import assert from 'node:assert/strict';
import { readVisit, visitPage } from '../src/lib/visits.ts';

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
