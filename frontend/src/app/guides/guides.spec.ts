import { describe, expect, it } from 'vitest';
import { GUIDES, guideBySlug, guideHref } from './guides';

describe('guide registry', () => {
  it('lists the five guides in reading order', () => {
    expect(GUIDES.map((g) => g.slug)).toEqual([
      'getting-started',
      'stops-and-narration',
      'placing-a-photograph',
      'finding-panoramas',
      'publishing-your-tour',
    ]);
    expect(GUIDES.map((g) => g.title)).toEqual([
      'Getting started',
      'Stops and narration',
      'Placing a photograph',
      'Finding panoramas',
      'Publishing your tour',
    ]);
  });

  it('opens each Markdown file with its own title as the heading', () => {
    for (const g of GUIDES) expect(g.markdown.startsWith(`# ${g.title}`)).toBe(true);
  });

  it('finds a guide by slug', () => {
    expect(guideBySlug('finding-panoramas')?.title).toBe('Finding panoramas');
  });

  it('finds nothing for an unknown, empty or missing slug', () => {
    expect(guideBySlug('nope')).toBeUndefined();
    expect(guideBySlug('')).toBeUndefined();
    expect(guideBySlug(null)).toBeUndefined();
    expect(guideBySlug(undefined)).toBeUndefined();
  });

  it('builds a one-segment guide URL', () => {
    expect(guideHref('finding-panoramas')).toBe('/guides?guide=finding-panoramas');
  });
});
