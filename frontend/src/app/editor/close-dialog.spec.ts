import { describe, expect, it, beforeEach, vi, type MockInstance } from 'vitest';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { CloseDialog } from './close-dialog';

/** What the dialog handed to the browser to save, per anchor click, and
 * where the anchor was at the moment it was clicked. */
interface Handoff {
  href: string;
  download: string;
  inDocument: boolean;
}

describe('CloseDialog', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<CloseDialog>;
  let el: HTMLElement;
  let handoffs: Handoff[];
  let revoke: MockInstance<typeof URL.revokeObjectURL>;

  const q = (sel: string) => el.querySelector(sel) as HTMLElement | null;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CloseDialog],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);

    // jsdom can make an object URL but cannot follow one: a click on an
    // anchor is a navigation it does not implement. Recording the click is
    // also the only way to assert the blob was actually offered to the
    // author, which is the whole point of fetching it rather than linking.
    handoffs = [];
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:tour');
    revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      handoffs.push({
        href: this.getAttribute('href') ?? '',
        download: this.download,
        inDocument: document.body.contains(this),
      });
    });
  });

  /** The dialog's work is promise-based and the app is zoneless, so a
   * macrotask tick first lets the awaited chain (including reading a 409's
   * JSON back out of its Blob body) finish. */
  async function settle(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  }

  function mount(): void {
    fixture = TestBed.createComponent(CloseDialog);
    fixture.componentRef.setInput('tourTitle', 'Old Town Fairfax');
    fixture.componentRef.setInput('stopCount', 6);
    fixture.componentRef.setInput('mediaCount', 15);
    el = fixture.nativeElement;
    fixture.detectChanges();
  }

  const confirm = () => q('[data-confirm-close]') as HTMLButtonElement;

  const acknowledge = (checked: boolean) => {
    const box = q('[data-acknowledge]') as HTMLInputElement;
    box.checked = checked;
    box.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };

  it('opens focused as a single dialog naming the tour, and backs out on Keep working or Escape', () => {
    mount();
    const dialog = el.querySelector('[role="dialog"]') as HTMLElement;
    expect(el.querySelectorAll('[role="dialog"]').length).toBe(1);
    expect(document.activeElement).toBe(dialog);
    expect(dialog.textContent).toContain('Old Town Fairfax');

    const cancelled = vi.fn();
    const closed = vi.fn();
    fixture.componentInstance.cancelled.subscribe(cancelled);
    fixture.componentInstance.closed.subscribe(closed);
    q('[data-keep-working]')!.click();
    expect(cancelled).toHaveBeenCalledTimes(1);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(cancelled).toHaveBeenCalledTimes(2);
    expect(closed).not.toHaveBeenCalled();
  });

  it('arms the close only once the bundle is handed to the browser or the loss is acknowledged', async () => {
    mount();
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    expect(confirm().disabled).toBe(true);

    acknowledge(true);
    expect(confirm().disabled).toBe(false);
    expect(q('[data-size]')).toBeNull();
    acknowledge(false);
    expect(confirm().disabled).toBe(true);

    q('[data-download]')!.click();
    const req = http.expectOne('/api/session/export');
    expect(req.request.responseType).toBe('blob');
    req.flush(new Blob(['x'.repeat(2048)]));
    await settle();

    // Handed over through a temporary in-document anchor, not revoked from under the save.
    expect(handoffs).toEqual([{ href: 'blob:tour', download: 'tour.tsp', inDocument: true }]);
    expect(document.querySelectorAll('a[download]').length).toBe(0);
    expect(revoke).not.toHaveBeenCalled();
    expect(q('[data-size]')?.textContent).toContain('2.0 kB');
    expect(q('[data-export-failed]')).toBeNull();
    expect(confirm().disabled).toBe(false);
    expect(closed).not.toHaveBeenCalled();
    confirm().click();
    expect(closed).toHaveBeenCalledTimes(1);
  });

  it('reports a bundle that cannot be built and still lets the acknowledgement release the close', async () => {
    mount();
    q('[data-download]')!.click();
    const detail = 'tour.json references media that is not in the session: media/missing.jpg';
    http.expectOne('/api/session/export').flush(
      new Blob([JSON.stringify({ detail })], { type: 'application/json' }),
      { status: 409, statusText: 'Conflict' },
    );
    await settle();

    // The backend's own words, not a generic failure.
    expect(q('[data-export-failed]')?.textContent).toContain(detail);
    expect(q('[data-size]')).toBeNull();
    expect(confirm().disabled).toBe(true);
    acknowledge(true);
    expect(confirm().disabled).toBe(false);
  });
});
