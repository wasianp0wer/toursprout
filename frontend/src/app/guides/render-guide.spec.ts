import { describe, expect, it } from 'vitest';
import { renderGuide } from './guide-page';

describe('renderGuide', () => {
  it('renders lists, links, bold and inline code', () => {
    const html = document.createElement('div');
    html.innerHTML = renderGuide(
      '- one\n- two\n\nSee [here](https://example.org) for **bold** and `code`.',
    );
    expect(html.querySelector('ul li')).not.toBeNull();
    expect(html.querySelector('a[href="https://example.org"]')).not.toBeNull();
    expect(html.querySelector('strong')?.textContent).toBe('bold');
    expect(html.querySelector('code')?.textContent).toBe('code');
  });
});
