import { satteriHeadingIdsPlugin } from '@astrojs/markdown-satteri';
import { decodeHTMLAttribute } from 'entities';
import { ELEMENT_NODE, parse, walkSync } from 'ultrahtml';

// Start with Astro's usual slugs. Its final heading pass reads our adjusted
// IDs back into the metadata used by the table of contents.
export const headingIds = [satteriHeadingIdsPlugin(), {
  name: 'unique-page-heading-ids',
  before(root, context) {
    const used = new Set(['top', 'main', 'theme-toggle', 'comments']);
    const headings = [];

    function collect(node) {
      if (node.type === 'raw') {
        // Inline HTML in Markdown can reserve an ID even after a heading.
        walkSync(parse(node.value), element => {
          if (element.type === ELEMENT_NODE && element.attributes.id) {
            used.add(decodeHTMLAttribute(element.attributes.id));
          }
        });
      } else if (/^h[1-6]$/.test(node.tagName) && !node.properties.className?.includes('sr-only')) {
        headings.push(node);
      } else if (node.properties?.id) {
        used.add(node.properties.id);
      }
      for (const child of node.children ?? []) collect(child);
    }
    collect(root);

    // Preserve existing links, including valid headings named "section" or "section-main".
    const conflicts = [];
    for (const heading of headings) {
      const { id } = heading.properties;
      if (!id?.trim() || used.has(id)) conflicts.push(heading);
      else used.add(id);
    }
    for (const heading of conflicts) {
      const original = heading.properties.id?.trim();
      const base = original ? 'section-' + original : 'section';
      let id = base;
      for (let i = 1; used.has(id); i++) id = base + '-' + i;
      context.setProperty(heading, 'id', id);
      used.add(id);
    }
  },
}];
