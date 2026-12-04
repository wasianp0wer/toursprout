/**
 * Whether `publish.py` marked this page as a published site's `index.html`.
 * Presence is the signal (`<html data-published>`, no value). The on-disk
 * `dist/index.html` that the authoring host serves is deliberately unmarked.
 *
 * Its own module, not EntryPage's, so the viewer can ask without importing
 * the page that imports it. EntryPage re-exports it.
 */
export function isPublishedPage(doc: Document): boolean {
  return 'published' in doc.documentElement.dataset;
}
