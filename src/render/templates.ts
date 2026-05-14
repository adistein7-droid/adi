/**
 * Template functions for the Render step.
 * Two outputs: previewHtml() and lovablePromptMd().
 * Both are deterministic pure functions — no side effects, no timestamps in content.
 * [Decision 5 #2, #7–#9]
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

export interface ReferenceImageLink {
  /** Relative filename inside lovable_references/, e.g. "0_portrait.jpg" */
  filename: string;
  sourceDescription: string;
  citation: string;
  originalUrl: string;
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

  const accent = palette[1] ?? '#806040';
  const mood = moodKeywords.slice(0, 4).join(' · ');

  const productCards = products
    .map((p) => {
      const imgTag =
        p.imageDataUri != null
          ? `<img class="product-img" src="${p.imageDataUri}" alt="${escHtml(p.imageAlt ?? p.title)}" loading="lazy">`
          : `<div class="product-img product-img--placeholder" aria-label="${escHtml(p.title)}"></div>`;

      const priceTag =
        p.purchaseMode === 'priced' && p.price != null
          ? `<p class="product-price">€${escHtml(p.price)}</p>`
          : '';

      const ctaClass =
        p.purchaseMode === 'contact_for_price' ? 'btn btn--inquiry' : 'btn btn--purchase';

      return `
    <article class="product-card">
      ${imgTag}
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
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    :root {
      --bg: #fafaf7;
      --text: #1a1a1a;
      --text-muted: #5c5c5c;
      --accent: ${accent};
      --border: #e0ddd8;
      --gutter: 48px;
      --serif: 'Cormorant Garamond', 'Georgia', 'Times New Roman', serif;
      --sans: 'Inter', 'Helvetica Neue', Arial, sans-serif;
    }
    body {
      font-family: var(--serif);
      background: var(--bg);
      color: var(--text);
      line-height: 1.75;
      font-size: 18px;
    }
    .wrap { max-width: 1200px; margin: 0 auto; padding: 0 var(--gutter); }

    /* Header */
    .gallery-header {
      padding: 40px 0 28px;
      border-bottom: 1px solid var(--border);
      display: flex;
      align-items: baseline;
      gap: 24px;
    }
    .gallery-name {
      font-family: var(--sans);
      font-size: 13px;
      font-weight: 500;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: var(--text-muted);
    }
    .gallery-divider { color: var(--border); }

    /* Artist section */
    .artist-section { padding: var(--gutter) 0; border-bottom: 1px solid var(--border); }
    .artist-name {
      font-size: clamp(2rem, 5vw, 3.5rem);
      font-weight: 300;
      letter-spacing: -0.01em;
      line-height: 1.15;
      margin-bottom: 24px;
    }
    .artist-story {
      font-size: 1.1rem;
      max-width: 720px;
      color: var(--text);
      margin-bottom: 20px;
    }
    .artist-story p + p { margin-top: 1em; }
    .artist-bio {
      font-family: var(--sans);
      font-size: 14px;
      color: var(--text-muted);
      letter-spacing: 0.02em;
      max-width: 600px;
    }
    .mood-tag {
      display: inline-block;
      font-family: var(--sans);
      font-size: 11px;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: var(--accent);
      margin-top: 28px;
      opacity: 0.9;
    }

    /* Products */
    .products-section { padding: var(--gutter) 0 calc(var(--gutter) * 2); }
    .products-section h2 {
      font-family: var(--sans);
      font-size: 11px;
      font-weight: 500;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: var(--text-muted);
      margin-bottom: 40px;
    }
    .products-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 40px 32px;
    }
    @media (max-width: 900px) {
      .products-grid { grid-template-columns: 1fr; }
      :root { --gutter: 24px; }
    }
    .product-card { display: flex; flex-direction: column; }
    .product-img {
      width: 100%;
      aspect-ratio: 4/5;
      object-fit: cover;
      display: block;
      background: var(--border);
      margin-bottom: 20px;
    }
    .product-img--placeholder {
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .product-info { flex: 1; display: flex; flex-direction: column; gap: 10px; }
    .product-title {
      font-size: 1.1rem;
      font-weight: 400;
      letter-spacing: 0.01em;
    }
    .product-body {
      font-family: var(--sans);
      font-size: 14px;
      color: var(--text-muted);
      line-height: 1.6;
      flex: 1;
    }
    .product-price {
      font-family: var(--sans);
      font-size: 15px;
      font-weight: 500;
      color: var(--text);
    }
    .btn {
      display: inline-block;
      font-family: var(--sans);
      font-size: 12px;
      font-weight: 500;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      text-decoration: none;
      padding: 12px 24px;
      border: 1px solid currentColor;
      cursor: pointer;
      transition: background 0.15s, color 0.15s;
      align-self: flex-start;
      margin-top: 4px;
    }
    .btn--purchase { color: var(--text); }
    .btn--purchase:hover { background: var(--text); color: var(--bg); }
    .btn--inquiry { color: var(--accent); border-color: var(--accent); }
    .btn--inquiry:hover { background: var(--accent); color: var(--bg); }
  </style>
</head>
<body>
  <div class="wrap">
    <header class="gallery-header">
      <span class="gallery-name">Guzmmelier</span>
      <span class="gallery-divider">—</span>
      <span class="gallery-name">${escHtml(artistName)}</span>
    </header>

    <section class="artist-section">
      <h1 class="artist-name">${escHtml(artistName)}</h1>
      <div class="artist-story">${artistStory}</div>
      <p class="artist-bio">${escHtml(artistShortBio)}</p>
      <p class="mood-tag">${escHtml(mood)}</p>
    </section>

    <section class="products-section">
      <h2>Works</h2>
      <div class="products-grid">
${productCards}
      </div>
    </section>
  </div>
</body>
</html>`;
}

// ---------------------------------------------------------------------------
// lovable_prompt.md
// ---------------------------------------------------------------------------

export interface LovablePromptMdInput {
  artistName: string;
  artistStory: string;
  artistShortBio: string;
  brandVoicePrinciples: string[];
  referenceImages: ReferenceImageLink[];
  pageMood: {
    palette: string[];
    moodKeywords: string[];
    rationale: string;
  };
  products: {
    slug: string;
    title: string;
    description: string;
    ctaCopy: string;
    purchaseMode: 'priced' | 'contact_for_price';
    price: string | null | undefined;
    /** Relative path from the Lovable prompt file root to the product's hero image */
    heroImagePath: string | null;
  }[];
  /** Overrides pageMood for this render if set (Decision 5 #11) */
  designMoodOverride: string | null | undefined;
}

/**
 * Markdown handoff file for the Lovable site builder.
 * Structure (Decision 5 #8):
 *   (a) Site-level header — gallery context, brand voice, instructions
 *   (b) Artist section — story + "Design Language Reference" with embedded images + footnotes
 *   (c) Visual direction notes (pageMood or designMoodOverride)
 *   (d) Per-product cards — title, hero image, description, CTA
 */
export function lovablePromptMd(input: LovablePromptMdInput): string {
  const {
    artistName,
    artistStory,
    artistShortBio,
    brandVoicePrinciples,
    referenceImages,
    pageMood,
    products,
    designMoodOverride,
  } = input;

  // (a) Site-level header
  const voiceLines = brandVoicePrinciples.map((p) => `- ${p}`).join('\n');

  const header = `# Lovable Build Prompt — ${artistName} Artist Page

> **Instructions for Lovable:** Build a single-page artist section for the Guzmmelier gallery.
> This page will be embedded in the existing gallery site. Match the premium, minimalist gallery aesthetic described below.
> All copy, pricing, and CTAs are provided verbatim — do not rewrite or paraphrase.

## Gallery Context

**Client:** Guzmmelier Gallery  
**Section:** Artist Collection — ${artistName}  
**Output:** Standalone artist page or embeddable section component

### Brand Voice Principles

${voiceLines}`;

  // (b) Artist section + reference imagery
  const refImgSection =
    referenceImages.length > 0
      ? `\n### Design Language Reference\n\n${buildReferenceImageBlock(referenceImages)}`
      : `\n### Design Language Reference\n\n_No reference imagery available for this run. Use the mood and palette below to guide visual decisions._`;

  const artistSection = `## Artist Section

**Collection title:** ${artistName}

**Artist story (use verbatim):**

${artistStory}

**Short bio (use verbatim):**

> ${artistShortBio}
${refImgSection}`;

  // (c) Visual direction
  const moodSection = buildMoodSection(pageMood, designMoodOverride);

  // (d) Product cards
  const productSection = buildProductSection(products);

  // Footnotes for reference image citations
  const footnotes = buildFootnotes(referenceImages);

  return [header, artistSection, moodSection, productSection, footnotes]
    .filter(Boolean)
    .join('\n\n---\n\n');
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function buildReferenceImageBlock(images: ReferenceImageLink[]): string {
  return images
    .map((img, i) => {
      const footnoteMark = `[^${i + 1}]`;
      return `![${img.sourceDescription}](lovable_references/${img.filename}) ${footnoteMark}`;
    })
    .join('\n\n');
}

function buildMoodSection(
  pageMood: LovablePromptMdInput['pageMood'],
  override: string | null | undefined,
): string {
  if (override) {
    return `## Visual Direction\n\n**Design mood override (use this instead of AI recommendation):**\n\n${override}\n\n**Colour palette (still applies):** ${pageMood.palette.join(', ')}`;
  }

  const paletteSwatches = pageMood.palette.map((c) => `\`${c}\``).join(' · ');
  const keywords = pageMood.moodKeywords.join(', ');

  return `## Visual Direction

**Mood keywords:** ${keywords}

**Colour palette:** ${paletteSwatches}

**Rationale:** ${pageMood.rationale}`;
}

function buildProductSection(products: LovablePromptMdInput['products']): string {
  const cards = products.map((p) => {
    const priceInfo =
      p.purchaseMode === 'priced' && p.price != null ? `\n**Price:** €${p.price}` : '';

    const heroImg =
      p.heroImagePath != null
        ? `\n**Hero image:** ![${p.title}](${p.heroImagePath})`
        : '';

    const ctaLabel =
      p.purchaseMode === 'priced' ? '`Add to Cart`' : '`Inquire About This Piece`';

    return `### ${p.title}

**Product slug:** \`${p.slug}\`${heroImg}${priceInfo}

${p.description}

**CTA:** ${ctaLabel} — copy verbatim: "${p.ctaCopy}"`;
  });

  return `## Products\n\n${cards.join('\n\n---\n\n')}`;
}

function buildFootnotes(images: ReferenceImageLink[]): string {
  if (images.length === 0) return '';
  const lines = images.map(
    (img, i) => `[^${i + 1}]: ${img.sourceDescription} — ${img.citation} (${img.originalUrl})`,
  );
  return lines.join('\n');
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
