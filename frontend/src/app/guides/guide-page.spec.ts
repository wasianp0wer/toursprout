import { describe, expect, it, beforeEach } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { GuidePage } from './guide-page';
import { GUIDES, guideHref } from './guides';

describe('GuidePage', () => {
  let params: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  beforeEach(() => {
    params = new BehaviorSubject(convertToParamMap({}));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { queryParamMap: params } },
      ],
    });
  });

  function open(slug?: string): HTMLElement {
    params.next(convertToParamMap(slug === undefined ? {} : { guide: slug }));
    const fixture = TestBed.createComponent(GuidePage);
    fixture.detectChanges();
    return fixture.nativeElement;
  }

  it('renders the chosen guide, marks it current in the nav, and links its neighbours', () => {
    const el = open('stops-and-narration');
    const guide = GUIDES.find((g) => g.slug === 'stops-and-narration')!;
    expect(el.querySelector('[data-guide-body] h1')?.textContent).toBe(guide.title);
    const current = el.querySelectorAll('[data-guide-nav] [aria-current="page"]');
    expect(current.length).toBe(1);
    expect(current[0].getAttribute('href')).toBe(guideHref(guide.slug));
    expect(el.querySelector('[data-guide-prev]')?.getAttribute('href')).toBe(
      guideHref('getting-started'),
    );
    expect(el.querySelector('[data-guide-next]')?.getAttribute('href')).toBe(
      guideHref('placing-a-photograph'),
    );

    // No previous link on the first guide, and no next on the last.
    expect(open(GUIDES[0].slug).querySelector('[data-guide-prev]')).toBeNull();
    expect(open(GUIDES.at(-1)!.slug).querySelector('[data-guide-next]')).toBeNull();
  });

  it('lists every guide, with no body, when the slug is missing or unknown', () => {
    for (const slug of [undefined, 'nope']) {
      const el = open(slug);
      const links = Array.from(el.querySelectorAll('[data-guide-index] a'));
      expect(links.map((a) => a.getAttribute('href'))).toEqual(GUIDES.map((g) => guideHref(g.slug)));
      expect(el.querySelector('[data-guide-body]')).toBeNull();
    }
  });
});
