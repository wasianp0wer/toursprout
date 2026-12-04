import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (f: string) => readFileSync(join(process.cwd(), f), 'utf8');

/** Editor stylesheets already moved to the light palette. Later tasks append. */
const RESTYLED = [
  'src/app/editor/editor-page.css',
  'src/app/editor/outline-pane.css',
  'src/app/editor/inspector-pane.css',
  'src/app/editor/omeka-panel.css',
  'src/app/editor/media-field.css',
  'src/app/editor/close-dialog.css',
  'src/app/editor/theme-dialog.css',
  'src/app/editor/edit-map-pane.css',
  'src/app/editor/edit-panorama-pane.css',
];

/** The old dark palette, lowercase. The rgba prefixes catch near-blacks written as a colour function. */
const OLD = [
  '#0f1114', '#e8b04b', '#c9ccd3', '#1c2026', '#343a44', '#171a1f', '#9aa0ab', '#e8825b',
  '#15181d', '#2a2f38', '#3a3f48', '#1b1e24', '#ecebe6', '#5c3a30', '#7fb069', '#4a5260', '#6d7480', '#8b909a',
  'rgba(15, 17, 20', 'rgba(10, 12, 15', 'rgba(0, 0, 0, 0.5)',
];

const PALETTE: Record<string, string> = {
  '--ed-bg': '#fff',
  '--ed-raised': '#faf9f6',
  '--ed-ink': '#1d1d1b',
  '--ed-muted': '#6b6a66',
  '--ed-line': '#dedbd2',
  '--ed-field-edge': '#8a877f',
  '--ed-leaf': '#6cb04a',
  '--ed-leaf-text': '#3f7a27',
  '--ed-leaf-pale': '#eef5e8',
  '--ed-bark': '#8c5e4b',
  '--ed-error': '#b3261e',
};

const edVars = (css: string) => [...css.matchAll(/var\(\s*(--ed-[a-z-]+)/g)].map((m) => m[1]);
const styles = () => read('src/styles.css');
const editorBlock = () => {
  const s = styles();
  const i = s.indexOf('Editor form controls');
  if (i === -1) throw new Error("styles.css lost its 'Editor form controls' comment; editorBlock() would slice the wrong text");
  return s.slice(i);
};

describe('editor palette', () => {
  it.each(RESTYLED)('%s keeps none of the dark palette', (f) => {
    const css = read(f).toLowerCase();
    for (const old of OLD) expect(css, `${f} still has ${old}`).not.toContain(old);
  });

  it.each([
    ['src/app/editor/edit-map-pane.css', '.edit-map'],
    ['src/app/editor/edit-panorama-pane.css', '.panorama'],
  ])('%s sizes %s with the border inside its 100% box', (f, sel) => {
    const rule = read(f).split('\n').find((l) => l.startsWith(`${sel} {`));
    expect(rule, `no ${sel} rule`).toBeDefined();
    expect(rule).toContain('box-sizing: border-box');
  });

  it('the selected edit marker is bark, apart from the green panorama dot', () => {
    const rule = read('src/app/editor/edit-map-pane.css').split('\n').find((l) => l.includes('.edit-marker.selected span'));
    expect(rule, 'no selected marker rule').toBeDefined();
    expect(rule).toContain('var(--ed-bark)');
  });

  it('defines the editor palette in styles.css', () => {
    const m = styles().match(/app-editor-page\s*\{([^}]*)\}/);
    expect(m, 'no app-editor-page rule').not.toBeNull();
    const body = m![1];
    for (const [name, value] of Object.entries(PALETTE)) {
      expect(body).toMatch(new RegExp(`${name}:\\s*${value}\\s*;`));
    }
  });

  it('editor stylesheets read only defined --ed- names', () => {
    const defined = new Set(Object.keys(PALETTE));
    for (const [where, css] of [...RESTYLED.map((f) => [f, read(f)] as const), ['styles.css', editorBlock()] as const]) {
      for (const name of edVars(css)) expect(defined.has(name), `${where} reads undefined ${name}`).toBe(true);
    }
  });

  it('the shared editor controls are light', () => {
    const block = editorBlock();
    expect(block).toContain('color-scheme: light');
    expect(block).not.toContain('color-scheme: dark');
    for (const old of OLD) expect(block.toLowerCase(), `shared block still has ${old}`).not.toContain(old);
  });

  it('placeholders use the muted colour', () => {
    expect(editorBlock()).toMatch(/::placeholder\s*\{\s*color:\s*var\(--ed-muted\);/);
  });

  it('the shared button hover edge is leaf text, not muted grey', () => {
    expect(editorBlock()).toMatch(/:where\(button\):hover:not\(:disabled\)\s*\{\s*border-color:\s*var\(--ed-leaf-text\);/);
  });
});
