import { htmlToHast } from 'satteri';

function* elements(node) {
  if (node.type === 'element') yield node;
  for (const child of node.children ?? []) yield* elements(child);
}

// Sätteri normalizes HTML attribute names and decodes their values once.
export function htmlElements(source, options) {
  return elements(htmlToHast(source, options));
}
