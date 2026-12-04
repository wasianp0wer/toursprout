import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';

/**
 * The viewer's loader: a ring turning around the tour's own icon, in the
 * tour's colours. The icon is whatever the page head already points at (the
 * published page's favicon is the tour's icon), read once because the head
 * does not change while the tour loads. The fallback is the Toursprout logo,
 * which is also what an unpublished preview shows.
 *
 * Same accessibility shape as SproutLoader: the ring is `aria-hidden` and the
 * label is the `role="status"` line.
 */
@Component({
  selector: 'app-icon-loader',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'data-loader': 'icon' },
  styleUrl: './icon-loader.css',
  template: `
    <div class="mark">
      <svg viewBox="0 0 80 80" width="80" height="80" aria-hidden="true" focusable="false">
        <circle class="track" cx="40" cy="40" r="37" />
        <circle class="arc" cx="40" cy="40" r="37" pathLength="100" />
      </svg>
      <img alt="" data-loader-icon [src]="iconUrl" width="56" height="56" />
    </div>
    <p role="status" data-loader-label [class.visually-hidden]="!label()">{{ label() || 'Loading…' }}</p>
  `,
})
export class IconLoader {
  readonly label = input<string>('');
  protected readonly iconUrl: string;

  constructor() {
    const doc = inject(DOCUMENT);
    this.iconUrl = doc.head.querySelector('link[rel~="icon"]')?.getAttribute('href') ?? 'favicon.png';
  }
}
