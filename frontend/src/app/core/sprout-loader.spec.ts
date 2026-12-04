import { describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { SproutLoader } from './sprout-loader';

@Component({
  imports: [SproutLoader],
  template: `<app-sprout-loader [label]="label()" />`,
})
class Host {
  label = signal('');
}

describe('SproutLoader', () => {
  it('announces its label as a status, keeps a status with no label, and hides the drawing', () => {
    TestBed.configureTestingModule({ imports: [Host] });
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.label.set('Opening the editor…');
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[role=status]')?.textContent?.trim()).toBe('Opening the editor…');
    expect(el.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');

    // An empty label still leaves something for a screen reader to announce.
    fixture.componentInstance.label.set('');
    fixture.detectChanges();
    expect(el.querySelector('[role=status]')?.textContent?.trim()).not.toBe('');
  });
});
