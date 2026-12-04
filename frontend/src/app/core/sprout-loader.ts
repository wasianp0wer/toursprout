import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * The authoring screens' loader: a bark stem rises, two leaves unfold, it
 * fades, and it repeats. Colours come from `--loader-*` properties with the
 * Toursprout defaults, so a host can recolour it without touching the drawing.
 *
 * The label is the `role="status"` line and the drawing is `aria-hidden`: a
 * screen reader hears what is happening, not a picture of it. An empty label
 * keeps the status (hidden visually) rather than dropping it, so a loader
 * with no words on screen is still announced.
 */
@Component({
  selector: 'app-sprout-loader',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'data-loader': 'sprout' },
  styleUrl: './sprout-loader.css',
  template: `
    <svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true" focusable="false">
      <path class="stem" pathLength="1" d="M32 58 C32 48 32 40 32 26" />
      <path class="leaf leaf-a" d="M32 36 C21 36 15 30 14 21 C24 21 31 26 32 36 Z" />
      <path class="leaf leaf-b" d="M32 28 C43 28 49 22 50 13 C40 13 33 18 32 28 Z" />
    </svg>
    <p role="status" data-loader-label [class.visually-hidden]="!label()">{{ label() || 'Loading…' }}</p>
  `,
})
export class SproutLoader {
  readonly label = input<string>('');
}
