import gettingStarted from '../../guides/getting-started.md';
import stopsAndNarration from '../../guides/stops-and-narration.md';
import placingAPhotograph from '../../guides/placing-a-photograph.md';
import findingPanoramas from '../../guides/finding-panoramas.md';
import publishingYourTour from '../../guides/publishing-your-tour.md';

export interface Guide {
  readonly slug: string;
  readonly title: string;
  readonly markdown: string;
}

/** Each guide's title is read from its file's first line, so renaming a guide
 * means editing the file and nothing here. */
function guide(slug: string, markdown: string): Guide {
  const title = /^#\s+(.+?)\s*$/m.exec(markdown)?.[1] ?? slug;
  return { slug, title, markdown };
}

/** The single list that fixes the order of the guides: adding a sixth means a
 * new file plus one entry here. */
export const GUIDES: readonly Guide[] = [
  guide('getting-started', gettingStarted),
  guide('stops-and-narration', stopsAndNarration),
  guide('placing-a-photograph', placingAPhotograph),
  guide('finding-panoramas', findingPanoramas),
  guide('publishing-your-tour', publishingYourTour),
];

export function guideBySlug(slug: string | null | undefined): Guide | undefined {
  return slug ? GUIDES.find((g) => g.slug === slug) : undefined;
}

/** The URL of a guide. One path segment on purpose: `index.html` has
 * `<base href="./">` for published sites, so a hard load of `/guides/<slug>`
 * would fetch `main-*.js` from `/guides/` and get the SPA fallback page back.
 * The guide is chosen by query parameter instead. */
export function guideHref(slug: string): string {
  return `/guides?guide=${slug}`;
}
