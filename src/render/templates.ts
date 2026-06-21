/**
 * Template functions for the Render step.
 * Output: previewHtml() — self-contained operator review page.
 */

// ---------------------------------------------------------------------------
// Shared types consumed by both templates
// ---------------------------------------------------------------------------

export interface ProductCardData {
  slug: string;
  title: string;
  bodyHtml: string;
  ctaCopy: string;
  purchaseMode: 'priced' | 'contact_for_price';
  price: string | null | undefined;
  /** data:image/...;base64,... — null when image unavailable */
  imageDataUri: string | null;
  imageAlt: string | null;
}

// ---------------------------------------------------------------------------
// preview.html
// ---------------------------------------------------------------------------

export interface PreviewHtmlInput {
  artistName: string;
  artistStory: string;
  artistShortBio: string;
  /** First palette entry used as accent colour; remainder used for reference. */
  palette: string[];
  moodKeywords: string[];
  products: ProductCardData[];
}

/**
 * Self-contained premium-gallery preview HTML.
 * Inline CSS, base64-embedded product images, no external dependencies.
 * Renders as vertical scroll: gallery header → artist block → product cards.
 * [Decision 5 #9]
 */
export function previewHtml(input: PreviewHtmlInput): string {
  const { artistName, artistStory, artistShortBio, palette, moodKeywords, products } = input;

  // palette[1] kept as a secondary accent (used for mood chips / keylines).
  const accent = palette[1] ?? '#806040';
  const moodChips = moodKeywords
    .slice(0, 5)
    .map((k) => `<span class="chip">${escHtml(k)}</span>`)
    .join('');

  // Two-tone headline echoing the Guzmmelier hero: last word in brand colour.
  const nameParts = artistName.trim().split(/\s+/);
  const lastWord = nameParts.length > 1 ? nameParts.pop()! : '';
  const headWords = nameParts.join(' ');
  const headline =
    lastWord === ''
      ? `<span class="hl">${escHtml(artistName)}</span>`
      : `${escHtml(headWords)} <span class="hl">${escHtml(lastWord)}</span>`;

  // Hero image: first product's hero (falls back to a placeholder block).
  const heroImage = products.find((p) => p.imageDataUri != null);
  const heroMedia =
    heroImage != null
      ? `<img class="hero-img" src="${heroImage.imageDataUri}" alt="${escHtml(heroImage.imageAlt ?? artistName)}">`
      : `<div class="hero-img product-img--placeholder" aria-label="${escHtml(artistName)}"></div>`;

  const productCards = products
    .map((p) => {
      const imgTag =
        p.imageDataUri != null
          ? `<img class="product-img" src="${p.imageDataUri}" alt="${escHtml(p.imageAlt ?? p.title)}" loading="lazy">`
          : `<div class="product-img product-img--placeholder" aria-label="${escHtml(p.title)}"></div>`;

      const priceTag =
        p.purchaseMode === 'priced' && p.price != null
          ? `<p class="product-price">€${escHtml(p.price)}</p>`
          : `<p class="product-price product-price--poa">Price on request</p>`;

      const ctaClass =
        p.purchaseMode === 'contact_for_price' ? 'btn btn--inquiry' : 'btn btn--purchase';

      return `
        <article class="product-card">
          <div class="product-media">${imgTag}</div>
          <div class="product-info">
            <h3 class="product-title">${escHtml(p.title)}</h3>
            <div class="product-body">${p.bodyHtml}</div>
            ${priceTag}
            <a class="${ctaClass}" href="#" onclick="return false">${escHtml(p.ctaCopy)}</a>
          </div>
        </article>`;
    })
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escHtml(artistName)} — Guzmmelier Gallery</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=Playfair+Display:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    :root {
      --bg: #ffffff;
      --bg-soft: #f6f5f3;
      --ink: #0a0a0a;
      --text: #0a0a0a;
      --muted: #6b6b6b;
      --border: #e6e4e0;
      --brand: #e8742c;
      --brand-dark: #cf6320;
      --brand-soft: #fbe9da;
      --accent: ${accent};
      --serif: 'Playfair Display', Georgia, 'Times New Roman', serif;
      --sans: 'Inter', 'Helvetica Neue', Arial, sans-serif;
      --gutter: 48px;
      --maxw: 1240px;
    }
    html { scroll-behavior: smooth; }
    body {
      font-family: var(--sans);
      background: var(--bg);
      color: var(--text);
      line-height: 1.7;
      font-size: 16px;
      -webkit-font-smoothing: antialiased;
    }
    .wrap { max-width: var(--maxw); margin: 0 auto; padding: 0 var(--gutter); }
    a { color: inherit; }

    /* Navigation */
    .nav {
      position: sticky; top: 0; z-index: 50;
      background: rgba(255,255,255,0.92);
      backdrop-filter: saturate(140%) blur(8px);
      border-bottom: 1px solid var(--border);
    }
    .nav-inner { display: flex; align-items: center; justify-content: space-between; height: 74px; }
    .brand {
      font-family: var(--serif);
      font-size: 22px; font-weight: 600;
      letter-spacing: 0.18em; text-transform: uppercase;
      text-decoration: none; color: var(--ink);
    }
    .nav-links { display: flex; align-items: center; gap: 30px; }
    .nav-link {
      font-size: 12px; font-weight: 500; letter-spacing: 0.13em;
      text-transform: uppercase; color: var(--muted);
      text-decoration: none; transition: color 0.15s;
    }
    .nav-link:hover { color: var(--ink); }
    .nav-link.is-active { color: var(--brand); }
    .nav-cart {
      display: inline-flex; width: 18px; height: 18px; color: var(--ink);
    }
    @media (max-width: 820px) { .nav-links { gap: 16px; } .nav-link { display: none; } .nav-link.is-active { display: inline; } }

    /* Hero */
    .hero { padding: 86px 0 96px; }
    .hero-grid {
      display: grid; grid-template-columns: 1.05fr 0.95fr;
      gap: 64px; align-items: center;
    }
    .badge {
      display: inline-flex; align-items: center; gap: 8px;
      background: var(--brand-soft); color: var(--brand-dark);
      font-size: 11px; font-weight: 600; letter-spacing: 0.14em; text-transform: uppercase;
      padding: 7px 14px;
    }
    .badge::before { content: ""; width: 6px; height: 6px; background: var(--brand); border-radius: 50%; }
    .hero-title {
      font-family: var(--serif);
      font-size: clamp(2.6rem, 6vw, 4.6rem);
      font-weight: 500; line-height: 1.04; letter-spacing: -0.01em;
      margin: 22px 0 24px;
    }
    .hero-title .hl { color: var(--brand); font-style: italic; }
    .hero-lead {
      font-size: 17px; color: var(--muted); line-height: 1.75;
      max-width: 520px;
    }
    .mood-row { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 26px; }
    .chip {
      font-size: 11px; letter-spacing: 0.1em; text-transform: uppercase;
      color: var(--accent); border: 1px solid var(--accent);
      padding: 5px 11px; opacity: 0.85;
    }
    .hero-actions { display: flex; flex-wrap: wrap; gap: 14px; margin-top: 34px; }
    .hero-media { position: relative; }
    .hero-media::after {
      content: ""; position: absolute; inset: auto -22px -22px auto;
      width: 70%; height: 70%; background: var(--brand-soft); z-index: -1;
    }
    .hero-img {
      width: 100%; aspect-ratio: 4/5; object-fit: cover; display: block;
      background: var(--bg-soft);
      box-shadow: 0 30px 60px -30px rgba(0,0,0,0.35);
    }

    /* Buttons */
    .btn {
      display: inline-block; font-family: var(--sans);
      font-size: 13px; font-weight: 500; letter-spacing: 0.06em;
      text-decoration: none; padding: 14px 28px; border: 1px solid transparent;
      cursor: pointer; transition: background 0.18s, color 0.18s, border-color 0.18s;
    }
    .btn--solid { background: var(--brand); color: #fff; border-color: var(--brand); }
    .btn--solid:hover { background: var(--brand-dark); border-color: var(--brand-dark); }
    .btn--ghost { background: transparent; color: var(--ink); border-color: #d8d6d2; }
    .btn--ghost:hover { border-color: var(--ink); }

    /* Statement */
    .statement { background: var(--bg-soft); padding: 92px 0; }
    .eyebrow {
      font-size: 12px; font-weight: 600; letter-spacing: 0.16em; text-transform: uppercase;
      color: var(--brand); margin-bottom: 22px;
    }
    .statement-body {
      font-family: var(--serif); font-size: clamp(1.2rem, 2vw, 1.6rem);
      font-weight: 400; line-height: 1.55; color: var(--ink); max-width: 880px;
    }
    .statement-body p + p { margin-top: 0.7em; }
    .statement-bio {
      margin-top: 28px; font-size: 15px; color: var(--muted);
      max-width: 640px;
    }

    /* Works */
    .works { padding: 96px 0 110px; }
    .section-head { text-align: center; margin-bottom: 58px; }
    .section-head h2 {
      font-family: var(--serif); font-weight: 500;
      font-size: clamp(2rem, 4vw, 3rem); line-height: 1.1; margin-bottom: 14px;
    }
    .section-head p { color: var(--muted); font-size: 15px; }
    .products-grid {
      display: grid; grid-template-columns: repeat(3, 1fr); gap: 56px 36px;
    }
    @media (max-width: 980px) { .products-grid { grid-template-columns: repeat(2, 1fr); } }
    @media (max-width: 900px) {
      .hero-grid { grid-template-columns: 1fr; gap: 44px; }
      .hero-media { order: -1; }
      :root { --gutter: 24px; }
    }
    @media (max-width: 640px) { .products-grid { grid-template-columns: 1fr; } }
    .product-card { display: flex; flex-direction: column; }
    .product-media { overflow: hidden; background: var(--bg-soft); }
    .product-img {
      width: 100%; aspect-ratio: 4/5; object-fit: cover; display: block;
      transition: transform 0.6s cubic-bezier(.2,.6,.2,1);
    }
    .product-card:hover .product-img { transform: scale(1.045); }
    .product-img--placeholder { display: flex; align-items: center; justify-content: center; min-height: 320px; }
    .product-info { flex: 1; display: flex; flex-direction: column; padding-top: 22px; }
    .product-title { font-family: var(--serif); font-size: 1.4rem; font-weight: 500; line-height: 1.25; }
    .product-body { font-size: 14px; color: var(--muted); line-height: 1.7; margin-top: 10px; flex: 1; }
    .product-body p + p { margin-top: 0.7em; }
    .product-price { font-size: 15px; font-weight: 600; color: var(--ink); margin-top: 16px; }
    .product-price--poa { font-weight: 500; color: var(--muted); letter-spacing: 0.02em; }
    .product-card .btn { align-self: flex-start; margin-top: 18px; padding: 12px 22px; font-size: 12px; letter-spacing: 0.1em; text-transform: uppercase; }
    .btn--purchase { background: var(--brand); color: #fff; border-color: var(--brand); }
    .btn--purchase:hover { background: var(--brand-dark); border-color: var(--brand-dark); }
    .btn--inquiry { background: transparent; color: var(--ink); border-color: var(--ink); }
    .btn--inquiry:hover { background: var(--ink); color: #fff; }

    /* Footer */
    .footer { background: #0a0a0a; color: #f3f1ee; padding: 8px 0 0; border-top: 3px solid var(--brand); }
    .footer-grid {
      display: grid; grid-template-columns: 1.4fr 1fr 1fr; gap: 40px;
      padding: 70px 0 44px;
    }
    .footer-brand { font-family: var(--serif); font-size: 22px; letter-spacing: 0.18em; text-transform: uppercase; }
    .footer-tag { color: #a4a09a; font-size: 14px; line-height: 1.7; margin-top: 16px; max-width: 360px; }
    .footer-col h4 {
      font-size: 12px; font-weight: 600; letter-spacing: 0.14em; text-transform: uppercase;
      color: #fff; margin-bottom: 16px;
    }
    .footer-col a { display: block; color: #a4a09a; font-size: 14px; text-decoration: none; margin-bottom: 10px; transition: color 0.15s; }
    .footer-col a:hover { color: var(--brand); }
    .footer-bottom { border-top: 1px solid #222; padding: 22px 0 40px; font-size: 12px; color: #8a8680; letter-spacing: 0.04em; }
    @media (max-width: 760px) { .footer-grid { grid-template-columns: 1fr; gap: 32px; } }
  </style>
</head>
<body>
  <nav class="nav">
    <div class="wrap nav-inner">
      <a class="brand" href="#">Guzmmelier</a>
      <div class="nav-links">
        <a class="nav-link" href="#">Home</a>
        <a class="nav-link is-active" href="#">Artists</a>
        <a class="nav-link" href="#">Collections</a>
        <a class="nav-link" href="#works">Store</a>
        <a class="nav-link" href="#">Events</a>
        <a class="nav-link" href="#">About</a>
        <span class="nav-cart" aria-label="Cart"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2 3h3l2.4 12.2a1.5 1.5 0 0 0 1.5 1.2h8.5a1.5 1.5 0 0 0 1.5-1.2L22 7H6"/></svg></span>
      </div>
    </div>
  </nav>

  <header class="hero">
    <div class="wrap hero-grid">
      <div class="hero-text">
        <span class="badge">Featured Artist</span>
        <h1 class="hero-title">${headline}</h1>
        <p class="hero-lead">${escHtml(artistShortBio)}</p>
        <div class="mood-row">${moodChips}</div>
        <div class="hero-actions">
          <a class="btn btn--solid" href="#works">Explore Works</a>
          <a class="btn btn--ghost" href="#works">Inquire</a>
        </div>
      </div>
      <div class="hero-media">${heroMedia}</div>
    </div>
  </header>

  <section class="statement">
    <div class="wrap">
      <p class="eyebrow">Story-First Approach</p>
      <div class="statement-body">${artistStory}</div>
      <p class="statement-bio">${escHtml(artistShortBio)}</p>
    </div>
  </section>

  <section class="works" id="works">
    <div class="wrap">
      <div class="section-head">
        <h2>Featured Works</h2>
        <p>One-of-a-kind pieces by ${escHtml(artistName)}</p>
      </div>
      <div class="products-grid">
${productCards}
      </div>
    </div>
  </section>

  <footer class="footer">
    <div class="wrap">
      <div class="footer-grid">
        <div>
          <div class="footer-brand">Guzmmelier</div>
          <p class="footer-tag">A curated house for one-of-a-kind art pieces. Each work tells a story, each creator has a vision.</p>
        </div>
        <div class="footer-col">
          <h4>Explore</h4>
          <a href="#">Artists</a>
          <a href="#">Collections</a>
          <a href="#works">Store</a>
          <a href="#">Events</a>
        </div>
        <div class="footer-col">
          <h4>Connect</h4>
          <a href="#">About</a>
          <a href="#">Contact</a>
        </div>
      </div>
      <div class="footer-bottom">© 2026 Guzmmelier. All rights reserved.</div>
    </div>
  </footer>
</body>
</html>`;
}

/** Escape HTML special characters for safe injection into templates. */
function escHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
