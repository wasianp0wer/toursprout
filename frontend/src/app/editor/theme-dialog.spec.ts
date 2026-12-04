import { describe, expect, it, beforeEach, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { ThemeDialog } from './theme-dialog';
import { SessionApi } from '../core/session-api';
import { EditorStore } from './editor-store';
import { setTourIcon, setThemeOverride } from './document-ops';
import { tour } from './test-builders';
import type { Tour } from '../core/tour.models';

describe('ThemeDialog', () => {
  let store: EditorStore;
  let fixture: ReturnType<typeof TestBed.createComponent<ThemeDialog>>;
  let el: HTMLElement;
  let uploadMedia: ReturnType<typeof vi.fn>;

  const q = (sel: string) => el.querySelector(sel) as HTMLElement | null;
  const qa = (sel: string) => Array.from(el.querySelectorAll(sel)) as HTMLElement[];
  const settle = async () => { fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges(); };
  const start = async (t: Tour = tour()) => {
    store.load(t);
    fixture = TestBed.createComponent(ThemeDialog);
    el = fixture.nativeElement;
    await settle();
  };
  const overrides = () => store.draft()!.theme?.overrides ?? {};
  const choose = async (sel: string, value: string) => {
    const s = q(sel) as HTMLSelectElement;
    s.value = value; s.dispatchEvent(new Event('change')); await settle();
  };
  const disabledControls = () => el.querySelectorAll('button[disabled],input[disabled],select[disabled]').length;

  beforeEach(() => {
    uploadMedia = vi.fn();
    TestBed.configureTestingModule({
      imports: [ThemeDialog],
      providers: [{ provide: SessionApi, useValue: { uploadMedia } }],
    });
    store = TestBed.inject(EditorStore);
  });

  it('is a focused modal dialog that asks to be closed on Escape and on Done, never on its own', async () => {
    await start();
    const panel = q('[role="dialog"]')!;
    expect(panel.getAttribute('aria-modal')).toBe('true');
    const labelledBy = panel.getAttribute('aria-labelledby');
    expect(el.querySelector(`#${labelledBy}`)).toBeTruthy();
    expect(document.activeElement).toBe(panel);

    const seen: number[] = [];
    fixture.componentInstance.cancelled.subscribe(() => seen.push(1));
    expect(seen.length).toBe(0);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(seen.length).toBe(1);
    q('[data-theme-done]')!.click();
    expect(seen.length).toBe(2);
  });

  it('sets a colour from the input or a swatch, marks the row set, and resets one row or all', async () => {
    await start();
    const input = q('[data-row="accent"] input[type="color"]') as HTMLInputElement;
    expect(input.value).toBe('#e8b04b');
    input.value = '#aa0000'; input.dispatchEvent(new Event('change')); await settle();
    expect(overrides().accent).toBe('#aa0000');
    expect(q('[data-row="accent"] [data-state]')!.getAttribute('data-state')).toBe('set');
    (q('[data-row="accent"] [data-swatch="#9c5a24"]') as HTMLElement).click(); await settle();
    expect(overrides().accent).toBe('#9c5a24');
    (q('[data-row="ink"] [data-swatch]') as HTMLElement).click(); await settle();
    expect(Object.keys(overrides()).sort()).toEqual(['accent', 'ink']);
    (q('[data-row="accent"] [data-reset]') as HTMLElement).click(); await settle();
    expect(Object.keys(overrides())).toEqual(['ink']);
    expect(q('[data-row="accent"] [data-state]')!.getAttribute('data-state')).not.toBe('set');
    (q('[data-reset-all]') as HTMLElement).click(); await settle();
    expect(overrides()).toEqual({});
  });

  it('applies preset, type and layout choices, and the miniature follows', async () => {
    await start(setThemeOverride(tour(), 'accent', '#aa0000'));
    expect(q('[data-layout-option="widePanel"]')!.getAttribute('aria-pressed')).toBe('true');
    await choose('[data-field="preset"]', 'civic');
    expect(store.draft()!.theme!.preset).toBe('civic');
    expect(overrides()).toEqual({});
    await choose('[data-field="pairing"]', 'plex');
    await choose('[data-field="scale"]', 'generous');
    (q('[data-layout-option="immersive"]') as HTMLElement).click(); await settle();
    expect(store.draft()!.theme).toMatchObject(
      { typePairing: 'plex', typeScale: 'generous', layout: 'immersive' });
    expect(q('[data-layout-option="immersive"]')!.getAttribute('aria-pressed')).toBe('true');
    expect(q('[data-layout-option="widePanel"]')!.getAttribute('aria-pressed')).toBe('false');
    expect(q('app-theme-preview')!.getAttribute('data-type-pairing')).toBe('plex');
  });

  it('warns about each failing contrast pair without disabling anything', async () => {
    await start();
    expect(qa('[data-contrast-warning]')).toHaveLength(0);
    store.apply((t) => setThemeOverride(setThemeOverride(t, 'ink', '#111111'), 'panel', '#0f0f0f'));
    await settle();
    expect(q('[data-contrast="body"] [data-contrast-warning]')).toBeTruthy();
    store.apply((t) => setThemeOverride(t, 'onAccent', '#e8b04b'));
    await settle();
    expect(q('[data-contrast="button"] [data-contrast-warning]')).toBeTruthy();
    expect(disabledControls()).toBe(0);
  });

  describe('tour icon', () => {
    const png = new File([new Uint8Array([1])], 'logo-icon.png', { type: 'image/png' });
    const pick = async () => {
      const input = q('[data-icon-input]') as HTMLInputElement;
      Object.defineProperty(input, 'files', { value: [new File([new Uint8Array([2])], 'logo.jpg')], configurable: true });
      input.dispatchEvent(new Event('change'));
      await new Promise((r) => setTimeout(r, 0));
      await settle();
    };
    const convertWith = (fn: (f: Blob) => Promise<File>) => {
      (fixture.componentInstance as unknown as { toIcon: typeof fn }).toIcon = fn;
    };

    it('uploads the converted icon and sets it, can remove it, and keeps it on a refused upload', async () => {
      await start(setTourIcon(tour(), 'old.png'));
      convertWith(async () => png);
      uploadMedia.mockRejectedValueOnce(new Error('too big'));
      await pick();
      expect(q('[role="alert"][data-icon-error]')!.textContent).toContain('too big');
      expect(store.draft()!.icon).toBe('old.png');

      uploadMedia.mockResolvedValueOnce('icon-1234.png');
      await pick();
      expect((uploadMedia.mock.calls[1][0] as File).type).toBe('image/png');
      expect(store.draft()!.icon).toBe('icon-1234.png');
      expect((q('img[data-icon-preview]') as HTMLImageElement).src.endsWith('tour-data/media/icon-1234.png')).toBe(true);

      q('button[data-icon-remove]')!.click();
      await settle();
      expect('icon' in store.draft()!).toBe(false);
      expect(q('button[data-icon-remove]')).toBeNull();
    });
  });
});
