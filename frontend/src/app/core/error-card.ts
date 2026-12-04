import { ChangeDetectionStrategy, Component, input, ViewEncapsulation } from '@angular/core';

/**
 * The authoring screens' one error page, in the landing page's look: the
 * logo, a heading, the message, and whatever way out the caller projects
 * (a link to the start screen, where that is the remedy).
 *
 * `role="alert"` is on the host so the whole card is announced when it
 * replaces a page. Unencapsulated, with every selector under the host's tag,
 * because the actions are projected: they belong to the caller's template and
 * would not carry this component's scoping attribute. It reads the editor's
 * `--ed-*` tokens, which styles.css defines on this tag as well.
 *
 * Small on purpose: the viewer uses it and the viewer is in the eager chunk.
 * Not for published sites, which keep the tour's own colours.
 */
@Component({
  selector: 'app-error-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  host: { role: 'alert' },
  styleUrl: './error-card.css',
  template: `
    <div class="error-card">
      <img class="error-card-logo" src="favicon.png" alt="" width="56" height="56" />
      <h1>{{ heading() }}</h1>
      <p class="error-card-message">{{ message() }}</p>
      <div class="error-card-actions"><ng-content /></div>
    </div>
  `,
})
export class ErrorCard {
  readonly heading = input.required<string>();
  readonly message = input.required<string>();
}
