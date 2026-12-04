import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { marked } from 'marked';
import { GUIDES, guideBySlug } from './guides';

/** Markdown to HTML. Guides are trusted repository content, but the result is
 * still bound through `[innerHTML]`, so Angular's sanitizer has the last word:
 * anything it strips is fixed in the Markdown, never bypassed. */
export function renderGuide(markdown: string): string {
  return marked.parse(markdown, { async: false });
}

/**
 * `/guides/:slug`. An unknown or missing slug shows the list of guides rather
 * than an error page. There is deliberately no link back to `/`: returning
 * there re-runs `EntryPage`'s slow session probe, and guides open in a new
 * tab, so closing the tab is the way back.
 */
@Component({
  selector: 'app-guide-page',
  imports: [RouterLink],
  templateUrl: './guide-page.html',
  styleUrl: './guide-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GuidePage {
  protected readonly guides = GUIDES;
  private readonly slug = toSignal(inject(ActivatedRoute).paramMap.pipe(map((p) => p.get('slug'))), {
    initialValue: null,
  });
  protected readonly guide = computed(() => guideBySlug(this.slug()));
  protected readonly html = computed(() => {
    const g = this.guide();
    return g ? renderGuide(g.markdown) : '';
  });
  private readonly index = computed(() => GUIDES.findIndex((g) => g === this.guide()));
  protected readonly prev = computed(() => (this.index() > 0 ? GUIDES[this.index() - 1] : undefined));
  protected readonly next = computed(() =>
    this.index() >= 0 ? GUIDES[this.index() + 1] : undefined,
  );
}
