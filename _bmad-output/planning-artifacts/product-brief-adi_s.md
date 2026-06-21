---
title: "Product Brief: adi_s"
status: "final"
created: "2026-05-05"
updated: "2026-06-11"
inputs: [user brain dump, competitive landscape research, review panel synthesis]
correct_course: "2026-06-11 — headless Shopify site model; enhance agent; MS1 done / MS1b live site / MS2 autonomy phased"
---

# Product Brief: adi_s

## Executive Summary

adi_s is an AI-powered artist onboarding workflow for The Guzmmelier — a premium digital art gallery and e-commerce brand. It replaces the current manual, multi-hour process of researching artists, writing stories, creating product listings, and building website sections with a single structured workflow powered by four specialized AI agents.

The founder provides only an artist name, social media links, and product images/info. The system researches, writes, quality-checks, and executes — delivering Shopify draft products and a visual preview of the artist page section, ready for human approval. The founder's only manual step for **new artists** is review and publish in Shopify. The **public site** reads live from Shopify (Storefront API) after a one-time Lovable build and Hostinger deploy — not a new Lovable prompt per artist.

This is not a content generator. It's an execution engine with quality enforcement — one that researches, writes, blocks its own output when quality is insufficient, and delivers visible results rather than text documents.

## The Problem

Onboarding a new artist to The Guzmmelier today requires the founder to manually:

- Research the artist's background, style, market positioning, and collector appeal
- Write an artist story and short biography that matches the gallery's premium voice
- Create 3–5 product listings with SEO titles, descriptions, tags, pricing, images, and metafields
- Prepare those products in Shopify with correct structure, collection assignment, and purchase mode
- Build or update an artist section on the Lovable website with the right layout, tone, and product connections
- QA everything for brand consistency, factual accuracy, and completeness

Each step happens in a different tool (browsers, ChatGPT, docs, Shopify admin, Lovable editor). Nothing connects to the next step automatically. Onboarding one artist with a small product collection takes hours to days of fragmented manual work — work that requires creative focus but is largely repeatable in structure.

The cost: growth is bottlenecked by the founder's hours. Every new artist means another manual cycle.

## The Solution

adi_s is a four-agent workflow that runs end-to-end from minimal input to visible output:

### Input (What the Founder Provides)

| Field | Required | Example |
|-------|----------|---------|
| Artist name | Yes | "Elena Voss" |
| Social media / web links | If available | Instagram, personal site, Behance |
| Product images | Yes | High-res product photos |
| Product basics | Yes | Name, price or "contact for price," medium/dimensions |

That's it. The system figures out everything else.

### The Four Agents

**1. Research / Positioning Agent** — Takes the artist name and social links, researches their background, identifies style keywords and visual language, defines the collector angle, recommends market positioning, and suggests page mood and UI direction. Its output shapes what the page becomes — not just what words appear on it.

**2. Story / Content Agent** — Generates all customer-facing content in structured format: artist headline, subtitle, story, bio, collector angle, product titles, descriptions, SEO fields, tags, and CTA copy. Every field maps to a specific placement in the website and Shopify product.

**3. QA / Brand Agent** — Acts as gatekeeper. Checks for fabricated facts, generic language, brand consistency, premium tone, product description uniqueness, Shopify field completeness, and purchase mode correctness. Can block execution if quality is insufficient. Positioned as a risk-reduction layer — the human approval gate provides the final quality guarantee.

**4. Executor Agent** — Turns the approved content package into reality:
- Creates Shopify draft products with full metadata via API (title, description, vendor, type, tags, images, price/contact mode, metafields, collection)
- Generates a visual preview of the artist page section for review
- Produces a Lovable-ready AI prompt that the founder pastes into Lovable's chat to create the page
- Returns preview links and status of what was created

### Execution Strategy (Option 1: Preview + Manual Place)

The existing Lovable site is not modified programmatically. Instead:
1. The Executor delivers Shopify drafts (fully automated) + a visual preview + a Lovable-ready prompt
2. The founder reviews the preview and Shopify drafts
3. Once approved, the founder pastes the generated prompt into Lovable's AI chat → Lovable builds the page
4. The founder publishes (Shopify: activate products; Lovable: deploy)

Total manual effort post-workflow: ~15–20 minutes of review, paste, and publish — vs. hours to days today.

## What Makes This Different

Most AI tools for e-commerce stop at content generation — they hand you text and say "now go paste it somewhere." adi_s is different because:

- **Quality is enforced, not hoped for.** The QA agent can block execution. Nothing proceeds without passing brand and accuracy checks. In premium art commerce, this is the differentiator — not speed.
- **It ends at visible output**, not text. The workflow produces Shopify draft products and a rendered page preview, not a document to copy-paste.
- **It's structured, not freeform.** Each agent has defined inputs, outputs, and quality gates. The system is reliable and repeatable — each agent's output is the next agent's validated input.
- **Research drives creative direction.** The positioning agent doesn't just gather facts — it influences page mood, layout direction, and brand angle. Content is contextually shaped, not template-filled.
- **Minimal input required.** The founder provides a name, links, and product images. The system does the thinking.

## Who This Serves

**Primary user:** Adi — founder and sole operator of The Guzmmelier. Manages artist relationships, brand direction, partnerships, and creative vision. Currently also does all operational execution. Wants to shift from doing everything to approving everything — operating as a creative director reviewing comps, not a copywriter editing drafts.

**End beneficiary:** Art collectors and buyers visiting The Guzmmelier — they receive a premium, story-rich experience for every artist, consistently, regardless of how many artists are onboarded.

## Success Criteria

For the POC (3-month horizon):

| Metric | Target |
|--------|--------|
| End-to-end workflow | 1 artist + 3–5 products from input to visible draft |
| Manual effort reduction | 60–70% less time vs. current process |
| Content quality | Founder approves without substantive rewrites in 3/5 test runs |
| Shopify output | Draft products with all required fields, ready to activate |
| Website output | Visual preview + Lovable-ready prompt reflecting artist-specific direction |
| Approval model | Human reviews visual preview before anything goes live |
| Repeatability | Process works for a second artist without rebuilding the workflow |

## Scope

**In scope (POC):**
- Single artist onboarding workflow (input → research → content → QA → execute → preview)
- Shopify product creation (draft mode) via API
- Visual page preview generation
- Lovable-ready AI prompt generation for page creation
- Artist-specific UI direction (mood, palette, layout suggestions from Research agent)
- Human approval gate before publishing
- Basic failure handling (agent can halt and report what went wrong)

**Out of scope (POC):**
- Direct programmatic modification of the Lovable site
- Multi-user / multi-tenant access
- Automated analytics or performance feedback loop
- Social media content generation
- Email marketing automation
- Bulk artist onboarding (parallel workflows)
- Direct publishing without approval

## Vision

If the POC succeeds, this workflow becomes the operational backbone of The Guzmmelier — every new artist goes through the system.

**Compounding value:** Every artist onboarded generates structured research data (style keywords, positioning, collector appeal, visual language). Over 20+ artists, this becomes a proprietary knowledge base — enabling curated collections, homepage personalization, editorial content, and an organic search moat that no manually-operated gallery can match in volume or consistency.

**The shift:** A single founder runs a gallery that onboards artists at the pace of a team of five. Not by working harder, but by approving instead of creating.

**Long-term:** The pattern (specialized agents → structured workflow → quality gates → visible execution → human approval) applies to any creative commerce brand with repeatable onboarding workflows. That's a future brief. For now: one workflow, one brand, done right.
