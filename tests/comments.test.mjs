import assert from 'node:assert/strict';
import test from 'node:test';
import { GISCUS_HOST, setupComments } from '../src/lib/comments.ts';

function createMockComments({ origin = 'https://zhw-233.github.io', href = 'https://zhw-233.github.io/blog/a/', dark = false } = {}) {
  const win = new EventTarget();
  const timers = new Map();
  let nextTimer = 1;
  win.location = { origin, href };
  win.setTimeout = fn => {
    const id = nextTimer++;
    timers.set(id, fn);
    return id;
  };
  win.clearTimeout = id => { timers.delete(id); };

  function makeEl(tag) {
    const attrs = new Map();
    const el = Object.assign(new EventTarget(), {
      tagName: tag.toUpperCase(),
      hidden: false,
      textContent: '',
      tabIndex: 0,
      dataset: {},
      children: [],
      parentNode: null,
      src: '',
      crossOrigin: '',
      onload: null,
      onerror: null,
      contentWindow: tag === 'iframe' ? { posted: [], postMessage(msg, target) { this.posted.push([msg, target]); } } : null,
      setAttribute(name, value) { attrs.set(name, String(value)); },
      getAttribute(name) { return attrs.has(name) ? attrs.get(name) : null; },
      removeAttribute(name) { attrs.delete(name); },
      focus() { doc.activeElement = el; },
      remove() {
        if (!el.parentNode) return;
        el.parentNode.children = el.parentNode.children.filter(c => c !== el);
        el.parentNode = null;
      },
      replaceChildren(...nodes) {
        for (const old of el.children) old.parentNode = null;
        el.children = nodes;
        for (const n of nodes) n.parentNode = el;
      },
      querySelector(sel) {
        if (sel === 'iframe') return el.children.find(c => c.tagName === 'IFRAME') ?? null;
        return null;
      },
      querySelectorAll(sel) {
        if (sel === 'iframe') return el.children.filter(c => c.tagName === 'IFRAME');
        return [];
      },
    });
    return el;
  }

  const section = makeEl('section');
  section.dataset.commentTerm = 'blog/a';
  const feedback = makeEl('div');
  feedback.hidden = true;
  const button = makeEl('button');
  button.textContent = '加载评论';
  const status = makeEl('span');
  const container = makeEl('div');
  container.dataset = {
    origin: 'https://zhw-233.github.io',
    repo: 'zhw-233/zhw-233.github.io',
    repoId: 'R_1',
    category: 'Comments',
    categoryId: 'C_1',
    lightTheme: 'https://zhw-233.github.io/_astro/light.css',
    darkTheme: 'https://zhw-233.github.io/_astro/dark.css',
  };
  const toggle = makeEl('button');
  toggle.dataset.dark = String(dark);

  container.closest = sel => (sel === '.comments' ? section : null);
  section.querySelector = sel => (sel === '.feedback' ? feedback : null);
  feedback.querySelector = sel => (sel === 'span' ? status : sel === 'button' ? button : null);

  const observers = [];
  class MockObserver {
    constructor(cb) { this.cb = cb; this.target = null; observers.push(this); }
    observe(target) { this.target = target; }
    trigger() { this.cb(); }
  }

  const doc = {
    activeElement: null,
    createElement: makeEl,
    querySelector: sel => (sel === '#theme-toggle' ? toggle : null),
  };

  setupComments(container, { win, doc, MutationObserverCtor: MockObserver, timeoutMs: 15000 });

  return {
    win, doc, section, feedback, button, status, container, toggle, timers,
    fireMessage(originHeader, source, data) {
      win.dispatchEvent(Object.assign(new Event('message'), { origin: originHeader, source, data }));
    },
    triggerThemeChange(isDark) {
      toggle.dataset.dark = String(isDark);
      for (const obs of observers) if (obs.target === toggle) obs.trigger();
    },
    // Mimic real giscus/client.ts: replace .giscus contents with a newly bound iframe.
    executeGiscusClient(script) {
      const iframe = makeEl('iframe');
      iframe.setAttribute('class', 'giscus-frame');
      iframe.src = `${GISCUS_HOST}/zh-CN/widget?theme=${encodeURIComponent(script.dataset.theme ?? '')}`;
      container.replaceChildren(iframe);
      script.onload?.();
      return iframe;
    },
  };
}

test('origin mismatch displays a preview notice instead of an empty comment block', () => {
  const ctx = createMockComments({ origin: 'http://localhost:4321', href: 'http://localhost:4321/blog/a/' });
  assert.equal(ctx.feedback.hidden, false);
  assert.equal(ctx.button.hidden, true);
  assert.match(ctx.status.textContent, /预览域名/);
});

test('in-flight script retry avoids competing client.js injections and recovers when the script settles', () => {
  const ctx = createMockComments();
  ctx.button.focus();
  ctx.button.dispatchEvent(new Event('click'));

  // Button stays visible with aria-disabled/aria-busy so keyboard focus is preserved.
  assert.equal(ctx.button.hidden, false);
  assert.equal(ctx.button.getAttribute('aria-disabled'), 'true');
  assert.equal(ctx.button.getAttribute('aria-busy'), 'true');
  assert.equal(ctx.doc.activeElement, ctx.button);

  const firstScript = ctx.container.children[0];
  assert.equal(firstScript.tagName, 'SCRIPT');
  // Duplicate click while loading is ignored.
  ctx.button.dispatchEvent(new Event('click'));
  assert.equal(ctx.container.children[0], firstScript);

  // First attempt times out while script is still in flight.
  const [firstTimer] = ctx.timers.values();
  firstTimer();
  assert.equal(ctx.button.textContent, '重试');
  assert.equal(ctx.button.getAttribute('aria-disabled'), null);
  assert.equal(ctx.doc.activeElement, ctx.button);

  // Clicking retry while firstScript is still in flight extends wait instead of injecting a racing second script.
  ctx.button.dispatchEvent(new Event('click'));
  assert.equal(ctx.container.children[0], firstScript);
  assert.equal(ctx.button.getAttribute('aria-busy'), 'true');

  // If the extended in-flight script errors, fail immediately so the next retry mounts a fresh script.
  firstScript.onerror();
  assert.equal(ctx.button.textContent, '重试');
  assert.equal(ctx.button.getAttribute('aria-busy'), null);

  ctx.button.dispatchEvent(new Event('click'));
  const secondScript = ctx.container.children[0];
  assert.notEqual(secondScript, firstScript);

  // When secondScript finishes and mounts Giscus, Discussion not found + resizeHeight succeed and move focus to section.
  const frame = ctx.executeGiscusClient(secondScript);
  ctx.fireMessage(GISCUS_HOST, frame.contentWindow, { giscus: { error: 'Discussion not found' } });
  assert.equal(ctx.feedback.hidden, false);
  ctx.fireMessage(GISCUS_HOST, frame.contentWindow, { giscus: { resizeHeight: 320 } });
  assert.equal(ctx.feedback.hidden, true);
  assert.equal(ctx.doc.activeElement, ctx.section);
});

test('a timed-out load recovers even if Giscus finishes before the user clicks retry', () => {
  const ctx = createMockComments();
  ctx.button.dispatchEvent(new Event('click'));
  const script = ctx.container.children[0];
  const frame = ctx.executeGiscusClient(script);

  const [timer] = ctx.timers.values();
  timer();
  assert.equal(ctx.button.textContent, '重试');
  assert.equal(ctx.feedback.hidden, false);

  // Late resizeHeight from the live iframe clears the timeout banner cleanly.
  ctx.fireMessage(GISCUS_HOST, frame.contentWindow, { giscus: { resizeHeight: 280 } });
  assert.equal(ctx.feedback.hidden, true);
});

test('retrying after a widget error re-mounts via client.js with the latest theme and ignores old iframe messages', () => {
  const ctx = createMockComments();
  ctx.button.dispatchEvent(new Event('click'));
  const firstScript = ctx.container.children[0];
  const oldFrame = ctx.executeGiscusClient(firstScript);

  ctx.fireMessage(GISCUS_HOST, oldFrame.contentWindow, { giscus: { error: 'Rate limit exceeded' } });
  assert.equal(ctx.button.textContent, '重试');

  // Switch theme to dark before retrying.
  ctx.triggerThemeChange(true);
  ctx.button.dispatchEvent(new Event('click'));
  const retryScript = ctx.container.children[0];
  assert.equal(retryScript.tagName, 'SCRIPT');
  assert.equal(retryScript.dataset.theme, ctx.container.dataset.darkTheme);
  // Old iframe was detached immediately, so any late message from it is ignored.
  ctx.fireMessage(GISCUS_HOST, oldFrame.contentWindow, { giscus: { resizeHeight: 200 } });
  assert.equal(ctx.feedback.hidden, false);

  const freshFrame = ctx.executeGiscusClient(retryScript);
  assert.match(freshFrame.src, /dark\.css/);
  // Untrusted origin is ignored; valid resizeHeight from freshFrame succeeds.
  ctx.fireMessage('https://evil.invalid', freshFrame.contentWindow, { giscus: { resizeHeight: 200 } });
  assert.equal(ctx.feedback.hidden, false);
  ctx.fireMessage(GISCUS_HOST, freshFrame.contentWindow, { giscus: { resizeHeight: 240 } });
  assert.equal(ctx.feedback.hidden, true);
});
