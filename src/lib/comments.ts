export const GISCUS_HOST = 'https://giscus.app';

export interface CommentsEnv {
  win: Pick<Window, 'location' | 'setTimeout' | 'clearTimeout' | 'addEventListener'>;
  doc: Document;
  MutationObserverCtor?: typeof MutationObserver;
  timeoutMs?: number;
}

export function setupComments(container: HTMLElement, env?: CommentsEnv) {
  const doc = env?.doc ?? container.ownerDocument;
  const win = env?.win ?? doc.defaultView!;
  const Observer = env?.MutationObserverCtor ?? (typeof MutationObserver === 'function' ? MutationObserver : undefined);
  const timeoutMs = env?.timeoutMs ?? 15000;

  const section = container.closest<HTMLElement>('.comments');
  const feedback = section?.querySelector<HTMLElement>('.feedback');
  const status = feedback?.querySelector<HTMLElement>('span');
  const button = feedback?.querySelector<HTMLButtonElement>('button');
  if (!section || !feedback || !status || !button) return;

  // A production build can also be served locally by astro preview.
  if (win.location.origin !== container.dataset.origin) {
    button.hidden = true;
    status.textContent = '当前预览域名与线上评论配置不一致，已跳过加载评论。';
    feedback.hidden = false;
    return;
  }

  const toggle = doc.querySelector<HTMLButtonElement>('#theme-toggle');
  const frame = () => container.querySelector<HTMLIFrameElement>('iframe');
  const theme = () => toggle?.dataset.dark === 'true' ? container.dataset.darkTheme : container.dataset.lightTheme;

  let timer: number | undefined;
  let attempt = 0;
  let loading = false;
  let widgetFailed = false;
  let activeScript: HTMLScriptElement | null = null;

  function clearTimer() {
    if (timer !== undefined) {
      win.clearTimeout(timer);
      timer = undefined;
    }
  }

  // ThemeToggle tracks both manual and system changes. Keep any unsent draft in the frame.
  function syncTheme() {
    frame()?.contentWindow?.postMessage({ giscus: { setConfig: { theme: theme() } } }, GISCUS_HOST);
  }
  if (toggle && Observer) {
    new Observer(syncTheme).observe(toggle, { attributeFilter: ['data-dark'] });
  }

  function fail(expectedAttempt: number) {
    if (expectedAttempt !== attempt) return;
    clearTimer();
    loading = false;
    status!.textContent = '评论暂时无法加载。';
    button!.textContent = '重试';
    button!.removeAttribute('aria-disabled');
    button!.removeAttribute('aria-busy');
    feedback!.hidden = button!.hidden = false;
  }

  win.addEventListener('message', (event: Event) => {
    const messageEvent = event as MessageEvent;
    if (messageEvent.origin !== GISCUS_HOST || messageEvent.source !== frame()?.contentWindow) return;
    const message = messageEvent.data?.giscus;
    // Giscus creates the discussion only on the first comment or reaction.
    if (typeof message?.error === 'string' && !message.error.includes('Discussion not found')) {
      // Even an error page reports its height. Keep the retry button until the next attempt.
      widgetFailed = true;
      fail(attempt);
    } else if (message?.resizeHeight && !widgetFailed && !feedback!.hidden) {
      // Also allow recovery if a timed-out load succeeds before the user retries.
      clearTimer();
      loading = false;
      const keepFocus = doc.activeElement === button;
      button!.removeAttribute('aria-disabled');
      button!.removeAttribute('aria-busy');
      feedback!.hidden = true;
      syncTheme();
      if (keepFocus) {
        section!.tabIndex = -1;
        section!.focus({ preventScroll: true });
      }
    }
  });

  function load() {
    if (loading) return;
    const currentAttempt = ++attempt;
    loading = true;
    widgetFailed = false;
    status!.textContent = '正在加载评论…';
    button!.textContent = '正在加载…';
    button!.setAttribute('aria-disabled', 'true');
    button!.setAttribute('aria-busy', 'true');
    feedback!.hidden = button!.hidden = false;
    clearTimer();
    timer = win.setTimeout(() => fail(currentAttempt), timeoutMs);

    // Do not inject a competing client.js while an earlier script request is still in flight;
    // Giscus's client clears .giscus on execution and binds its message listener to the iframe it creates.
    if (activeScript && activeScript.parentNode === container) {
      return;
    }

    // Re-mounting via client.js on retry lets Giscus create and bind a fresh iframe with the latest theme.
    const script = doc.createElement('script');
    script.src = GISCUS_HOST + '/client.js';
    script.crossOrigin = 'anonymous';
    activeScript = script;
    script.onload = () => {
      if (activeScript === script) activeScript = null;
    };
    script.onerror = () => {
      const isCurrent = activeScript === script;
      if (isCurrent) activeScript = null;
      if (isCurrent && script.parentNode === container) fail(attempt);
    };
    const { repo, repoId, category, categoryId } = container.dataset;
    Object.assign(script.dataset, {
      repo, repoId, category, categoryId, mapping: 'specific', term: section!.dataset.commentTerm, strict: '1',
      lang: 'zh-CN', theme: theme(), inputPosition: 'top', reactionsEnabled: '1', emitMetadata: '0',
    });
    container.replaceChildren(script);
  }

  button.addEventListener('click', load);
  feedback.hidden = false;
  // On return from sign-in, let Giscus consume and remove the OAuth parameter.
  if (new URL(win.location.href).searchParams.get('giscus')) load();
}
