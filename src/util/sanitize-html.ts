/**
 * Allowlisted HTML for gallery product copy rendered via dangerouslySetInnerHTML on the storefront.
 * Strips scripts, event handlers, and disallowed tags before Shopify writes.
 */

const ALLOWED_TAGS = new Set(['p', 'br', 'strong', 'em', 'b', 'i', 'ul', 'ol', 'li', 'a']);

const DANGEROUS_BLOCK = /<(script|style|iframe|object|embed|form|input|button|svg|math)[^>]*>[\s\S]*?<\/\1>/gi;
const DANGEROUS_VOID = /<(script|style|iframe|object|embed|form|input|button|svg|math)[^>]*\/?>/gi;

function sanitizeAnchorAttrs(raw: string): string {
  const hrefMatch = raw.match(/\bhref\s*=\s*(["'])(https:\/\/[^"']+)\1/i);
  return hrefMatch ? ` href="${hrefMatch[2]}"` : '';
}

/** Returns HTML safe for public product descriptions on the headless storefront. */
export function sanitizeGalleryHtml(html: string): string {
  if (!html) return html;

  let out = html.replace(DANGEROUS_BLOCK, '').replace(DANGEROUS_VOID, '');

  out = out.replace(/<\/?([a-z][a-z0-9]*)\b([^>]*)>/gi, (match, tagName: string, attrs: string) => {
    const tag = tagName.toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) return '';

    if (match.startsWith('</')) return `</${tag}>`;
    if (tag === 'br') return '<br>';

    const safeAttrs = tag === 'a' ? sanitizeAnchorAttrs(attrs) : '';
    return `<${tag}${safeAttrs}>`;
  });

  return out;
}
