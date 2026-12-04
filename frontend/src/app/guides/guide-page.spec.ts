import { describe, expect, it, beforeEach } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { GuidePage, renderGuide } from './guide-page';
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

  it("renders the guide's own heading", () => {
    const el = open('stops-and-narration');
    expect(el.querySelector('[data-guide-body] h1')?.textContent).toBe('Stops and narration');
  });

  it('marks the current guide in the nav', () => {
    const el = open('stops-and-narration');
    const current = el.querySelectorAll('[data-guide-nav] [aria-current="page"]');
    expect(current.length).toBe(1);
    expect(current[0].textContent?.trim()).toBe('Stops and narration');
    expect(el.querySelectorAll('[data-guide-nav] a').length).toBe(5);
  });

  it('links to the previous and next guides', () => {
    const el = open('stops-and-narration');
    expect(el.querySelector('[data-guide-prev]')?.getAttribute('href')).toBe(
      guideHref('getting-started'),
    );
    expect(el.querySelector('[data-guide-next]')?.getAttribute('href')).toBe(
      guideHref('placing-a-photograph'),
    );
  });

  it('has no previous link on the first guide and no next on the last', () => {
    expect(open('getting-started').querySelector('[data-guide-prev]')).toBeNull();
    expect(open('getting-started').querySelector('[data-guide-next]')).not.toBeNull();
    expect(open('publishing-your-tour').querySelector('[data-guide-next]')).toBeNull();
  });

  it.each([undefined, 'nope'])('lists the guides, with no body, for slug %s', (slug) => {
    const el = open(slug);
    const links = Array.from(el.querySelectorAll('[data-guide-index] a'));
    expect(links.map((a) => a.textContent?.trim())).toEqual(GUIDES.map((g) => g.title));
    expect(links.map((a) => a.getAttribute('href'))).toEqual(GUIDES.map((g) => guideHref(g.slug)));
    expect(el.querySelector('[data-guide-body]')).toBeNull();
  });

  // The body is Markdown set through [innerHTML], so its elements carry no
  // _ngcontent attribute: a rule written as plain `h1` or `a` in the
  // component's emulated-encapsulation CSS never reaches them.
  it("styles the guide's own headings, links and code, not only the page around them", () => {
    const el = open('getting-started');
    document.body.appendChild(el);
    try {
      expect(getComputedStyle(el.querySelector('.masthead')!).fontFamily).toContain('EB Garamond');
      const body = el.querySelector('[data-guide-body]')!;
      expect(getComputedStyle(body.querySelector('h1')!).fontFamily).toContain('EB Garamond');
      expect(getComputedStyle(body.querySelector('h2')!).fontFamily).toContain('EB Garamond');
      expect(getComputedStyle(body.querySelector('a')!).color).not.toBe('');
      expect(getComputedStyle(body.querySelector('a')!).color).not.toMatch(/^rgb\(0, 0, 238\)$/);
      expect(getComputedStyle(body.querySelector('code')!).backgroundColor).toBe(
        'rgb(241, 241, 236)',
      );
    } finally {
      el.remove();
    }
  });

  it('shows the Toursprout header with the logo, as a link', () => {
    const el = open('getting-started');
    expect(el.querySelector('header img')?.getAttribute('src')).toContain('favicon.png');
    expect(el.querySelector('header')?.textContent).toContain('Toursprout');
  });
});

describe('renderGuide', () => {
  it('renders lists, links, bold and inline code', () => {
    const html = document.createElement('div');
    html.innerHTML = renderGuide(
      '- one\n- two\n\nSee [here](https://example.org) for **bold** and `code`.',
    );
    expect(html.querySelector('ul li')).not.toBeNull();
    expect(html.querySelector('a[href="https://example.org"]')).not.toBeNull();
    expect(html.querySelector('strong')?.textContent).toBe('bold');
    expect(html.querySelector('code')?.textContent).toBe('code');
  });
});
