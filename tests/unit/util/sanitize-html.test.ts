import { describe, it, expect } from 'vitest';
import { sanitizeGalleryHtml } from '../../../src/util/sanitize-html.js';

describe('sanitizeGalleryHtml', () => {
  it('preserves allowed gallery markup', () => {
    const html = '<p>Hello <strong>world</strong></p><ul><li>One</li></ul>';
    expect(sanitizeGalleryHtml(html)).toBe(html);
  });

  it('keeps https links only on anchors', () => {
    expect(sanitizeGalleryHtml('<a href="https://example.com">Link</a>')).toBe(
      '<a href="https://example.com">Link</a>',
    );
    expect(sanitizeGalleryHtml('<a href="javascript:alert(1)">Bad</a>')).toBe('<a>Bad</a>');
    expect(sanitizeGalleryHtml('<a href="http://example.com">Http</a>')).toBe('<a>Http</a>');
  });

  it('strips script tags and event handlers', () => {
    expect(sanitizeGalleryHtml('<p>safe</p><script>alert(1)</script>')).toBe('<p>safe</p>');
    expect(sanitizeGalleryHtml('<p onclick="alert(1)">Text</p>')).toBe('<p>Text</p>');
  });

  it('removes disallowed tags but keeps inner text', () => {
    expect(sanitizeGalleryHtml('<div><p>Keep</p></div>')).toBe('<p>Keep</p>');
    expect(sanitizeGalleryHtml('<img src=x onerror=alert(1) alt="x">')).toBe('');
  });
});
