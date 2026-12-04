import { afterEach, describe, expect, it } from 'vitest';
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

  it('shows the tour icon from the page head and announces its label as a status', () => {
    link = document.createElement('link');
    link.rel = 'icon';
    link.setAttribute('href', 'tour-data/media/abc');
    document.head.appendChild(link);
    TestBed.configureTestingModule({ imports: [Host] });
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('img[data-loader-icon]')?.getAttribute('src')).toMatch(/tour-data\/media\/abc$/);
    expect(el.querySelector('[role=status]')?.textContent?.trim()).toBe(fixture.componentInstance.label);
    expect(el.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  });
});
