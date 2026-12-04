import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { IconLoader } from './icon-loader';

@Component({
  imports: [IconLoader],
  template: `<app-icon-loader [label]="label" />`,
})
class Host {
  label = 'Loading the tour…';
}

describe('IconLoader', () => {
  let link: HTMLLinkElement | null = null;
  afterEach(() => link?.remove());

  function mount(href?: string): HTMLElement {
    if (href) {
      link = document.createElement('link');
      link.rel = 'icon';
      link.setAttribute('href', href);
      document.head.appendChild(link);
    }
    TestBed.configureTestingModule({ imports: [Host] });
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows the tour icon from the page head', () => {
    const el = mount('tour-data/media/abc');
    const img = el.querySelector('img[data-loader-icon]') as HTMLImageElement;
    expect(img.getAttribute('src')).toMatch(/tour-data\/media\/abc$/);
    expect(img.getAttribute('alt')).toBe('');
    expect(el.querySelector('[data-loader="icon"]')).toBeTruthy();
  });

  it('falls back to favicon.png with no icon link', () => {
    const img = mount().querySelector('img[data-loader-icon]')!;
    expect(img.getAttribute('src')).toBe('favicon.png');
  });

  it('renders the label as the status', () => {
    const p = mount().querySelector('p[role=status]')!;
    expect(p.textContent?.trim()).toBe('Loading the tour…');
    expect(p.hasAttribute('data-loader-label')).toBe(true);
  });

  it('hides the ring from assistive technology', () => {
    expect(mount().querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('stands still under reduced motion', () => {
    const css = readFileSync(join(process.cwd(), 'src/app/viewer/icon-loader.css'), 'utf8');
    expect(css).toContain('prefers-reduced-motion: reduce');
    expect(css).toContain('prefers-reduced-motion: no-preference');
  });
});
