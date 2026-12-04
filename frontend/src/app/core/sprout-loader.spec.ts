import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { SproutLoader } from './sprout-loader';

@Component({
  imports: [SproutLoader],
  template: `<app-sprout-loader [label]="label" />`,
})
class Host {
  label = '';
}

function mount(label: string): HTMLElement {
  TestBed.configureTestingModule({ imports: [Host] });
  const fixture = TestBed.createComponent(Host);
  fixture.componentInstance.label = label;
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('SproutLoader', () => {
  it('renders its label as a status', () => {
    const el = mount('Opening the editor…');
    const p = el.querySelector('p[role=status]')!;
    expect(p.textContent?.trim()).toBe('Opening the editor…');
    expect(p.hasAttribute('data-loader-label')).toBe(true);
    expect(el.querySelector('[data-loader="sprout"]')).toBeTruthy();
  });

  it('gives an empty label a visually hidden "Loading…"', () => {
    const el = mount('');
    const p = el.querySelector('p[role=status]') as HTMLElement;
    expect(p.textContent?.trim()).toBe('Loading…');
    expect(p.classList.contains('visually-hidden')).toBe(true);
  });

  it('does not hide a real label', () => {
    const p = mount('Opening…').querySelector('p[role=status]') as HTMLElement;
    expect(p.classList.contains('visually-hidden')).toBe(false);
  });

  it('hides the drawing from assistive technology', () => {
    expect(mount('x').querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('stands still, grown, under reduced motion', () => {
    const css = readFileSync(join(process.cwd(), 'src/app/core/sprout-loader.css'), 'utf8');
    expect(css).toContain('prefers-reduced-motion: reduce');
  });
});

describe('styles.css body rules', () => {
  const css = readFileSync(join(process.cwd(), 'src/styles.css'), 'utf8');

  it('carries the boot fallback on the unscoped body rule, which critical-CSS inlining keeps', () => {
    const rule = css.match(/(?:^|\n)body\s*\{[^}]*\}/)![0];
    expect(rule).toMatch(/background:\s*var\(--boot-paper,\s*#14161a\)/);
    expect(rule).toContain('#ecebe6');
    expect(css).not.toMatch(/html\[data-published\]\s*body/);
  });

  it('is white on the authoring pages, which carry no data-published', () => {
    const rule = css.match(/html:not\(\[data-published\]\) body\s*\{[^}]*\}/)![0];
    expect(rule).toContain('background: #fff');
    expect(rule).toContain('#1d1d1b');
  });
});
