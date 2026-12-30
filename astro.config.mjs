import { readFileSync } from 'node:fs';
import { satteri } from '@astrojs/markdown-satteri';
import { defineConfig } from 'astro/config';
import { headingIds } from './scripts/heading-ids.mjs';
import { rewriteRawHtmlUrls, rewriteSrcset } from './scripts/html-elements.mjs';

const prefix = (process.env.BASE_PATH || '').split('/').filter(Boolean).join('/');
const base = prefix ? '/' + prefix : '/';

function prefixRootRelative(url) {
  return typeof url === 'string' && url.startsWith('/') && !url.startsWith('//') ? base + url : url;
}

// Authors can link to /projects/... or /media/... even on a Pages project site.
const siteLinks = {
  name: 'site-relative-links',
  element: {
    filter: ['a', 'area', 'use', 'image', 'img', 'source', 'video', 'audio', 'track', 'input'],
    visit(node, context) {
      const { tagName, properties } = node;
      if (tagName === 'a' || tagName === 'area' || tagName === 'use' || tagName === 'image') {
        const next = prefixRootRelative(properties.href);
        if (next !== properties.href) context.setProperty(node, 'href', next);
      } else if (tagName !== 'input' || String(properties.type ?? '').toLowerCase() === 'image') {
        const nextSrc = prefixRootRelative(properties.src);
        if (nextSrc !== properties.src) context.setProperty(node, 'src', nextSrc);
      }
      if (tagName === 'video' && typeof properties.poster === 'string') {
        const nextPoster = prefixRootRelative(properties.poster);
        if (nextPoster !== properties.poster) context.setProperty(node, 'poster', nextPoster);
      }
      if ((tagName === 'img' || tagName === 'source') && properties.srcSet) {
        const nextSrcSet = rewriteSrcset(properties.srcSet, prefixRootRelative);
        if (nextSrcSet !== properties.srcSet) context.setProperty(node, 'srcSet', nextSrcSet);
      }
    },
  },
  raw(node, context) {
    const next = rewriteRawHtmlUrls(node.value, prefixRootRelative);
    if (next !== node.value) context.setField(node, 'value', next);
  },
};

export default defineConfig({
  output: 'static',
  site: process.env.SITE_URL || undefined,
  base,
  prerenderConflictBehavior: 'error',
  // Let Astro hash the theme script and emit it after the CSP, before the body.
  integrations: [{
    name: 'initial-theme',
    hooks: {
      'astro:config:setup'({ addWatchFile, injectScript }) {
        const script = new URL('./src/lib/initial-theme.js', import.meta.url);
        addWatchFile(script);
        injectScript('head-inline', readFileSync(script, 'utf8').replace(/\r\n?/g, '\n'));
      },
    },
  }],
  // Let both URL forms reach the page router, including the custom 404.
  trailingSlash: 'ignore',
  security: {
    csp: {
      directives: [
        "default-src 'self'",
        "base-uri 'none'",
        "object-src 'none'",
        "form-action 'none'",
        "img-src 'self' https:",
        "frame-src https://giscus.app",
      ],
      scriptDirective: { resources: ["'self'", 'https://giscus.app/client.js'] },
      styleDirective: { resources: ["'self'", 'https://giscus.app/default.css'] },
    },
  },
  markdown: {
    // Prism assigns CSS classes to tokens, keeping inline styles disabled.
    syntaxHighlight: 'prism',
    processor: satteri({ hastPlugins: prefix ? [siteLinks, ...headingIds] : headingIds }),
  },
  devToolbar: { enabled: false },
});
