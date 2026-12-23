import { readFileSync } from 'node:fs';
import { satteri } from '@astrojs/markdown-satteri';
import { defineConfig } from 'astro/config';
import { headingIds } from './scripts/heading-ids.mjs';

const prefix = (process.env.BASE_PATH || '').split('/').filter(Boolean).join('/');
const base = prefix ? '/' + prefix : '/';

// Authors can link to /projects/... or /media/... even on a Pages project site.
const siteLinks = {
  name: 'site-relative-links',
  element: {
    filter: ['a', 'img'],
    visit(node, context) {
      const attribute = node.tagName === 'a' ? 'href' : 'src';
      const url = node.properties[attribute];
      if (typeof url === 'string' && url.startsWith('/') && !url.startsWith('//')) {
        context.setProperty(node, attribute, base + url);
      }
    },
  },
};

export default defineConfig({
  output: 'static',
  site: process.env.SITE_URL || undefined,
  base,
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
