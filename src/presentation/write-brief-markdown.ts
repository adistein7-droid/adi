import type { PresentationBrief } from '../schemas/presentation.js';

/**
 * Renders `presentation-brief.md` — Cursor handoff for guzmmelier-site staging work.
 * Pure function; no AI. [Presentation Agent Epic]
 */
export function renderPresentationBriefMarkdown(
  brief: PresentationBrief,
  artistSlug: string,
  artistName: string,
): string {
  const lines: string[] = [];

  lines.push(`# Presentation Brief — ${artistName}`);
  lines.push('');
  lines.push(`**Artist slug:** \`${artistSlug}\`  `);
  lines.push(`**Confidence:** ${brief.meta.confidence}  `);
  lines.push(`**Design system:** v${brief.meta.designSystemVersion}`);
  lines.push('');
  lines.push('> Paste this file into Cursor on `guzmmelier-site` (`staging` branch). Implement UX only — copy comes from Shopify / adi_s Content Agent.');
  lines.push('');
  lines.push('---');
  lines.push('');
  lines.push('## Executive summary');
  lines.push('');
  lines.push(brief.meta.executiveSummary);
  lines.push('');
  lines.push('## Template');
  lines.push('');
  lines.push(`| Field | Value |`);
  lines.push(`|-------|-------|`);
  lines.push(`| Tier | **${brief.templateRecommendation.tier}** |`);
  lines.push(`| Component | \`${brief.templateRecommendation.reactComponent}\` |`);
  lines.push(`| Bespoke work | ${brief.templateRecommendation.requiresBespokeImplementation ? 'Yes' : 'No'} |`);
  if (brief.templateRecommendation.flagshipComparable) {
    lines.push(`| Reference page | ${brief.templateRecommendation.flagshipComparable} |`);
  }
  lines.push('');
  lines.push(brief.templateRecommendation.rationale);
  lines.push('');
  lines.push('## Layout');
  lines.push('');
  lines.push(`- **Hero:** ${brief.layoutArchitecture.heroPattern} (${brief.layoutArchitecture.heroImageSource})`);
  lines.push(`- **Scroll:** ${brief.layoutArchitecture.scrollBehavior}`);
  lines.push(`- **Density:** ${brief.layoutArchitecture.spacingDensity}`);
  lines.push(`- **Sections:** ${brief.layoutArchitecture.sectionSequence.join(' → ')}`);
  lines.push('');
  lines.push('## Collection');
  lines.push('');
  lines.push(`- **Mode:** ${brief.collectionPresentation.mode}`);
  lines.push(`- **Grid aspect:** ${brief.collectionPresentation.gridAspect}`);
  lines.push(`- **Card density:** ${brief.collectionPresentation.cardDensity}`);
  lines.push('');
  if (brief.collectionPresentation.seriesGroups.length > 0) {
    lines.push('### Series groups');
    lines.push('');
    lines.push('| Label | Slug | Works | Accent |');
    lines.push('|-------|------|-------|--------|');
    for (const s of brief.collectionPresentation.seriesGroups) {
      lines.push(`| ${s.displayLabel} | \`${s.groupSlug}\` | ${s.productCount} | ${s.accentTreatment} |`);
    }
    lines.push('');
  }
  lines.push('## Imagery');
  lines.push('');
  lines.push(`- **Artwork fit:** ${brief.imageryRules.artworkFit} via \`ArtworkImage\``);
  lines.push(`- **Dominant orientation:** ${brief.imageryRules.dominantOrientation}`);
  lines.push(`- **Notes:** ${brief.imageryRules.orientationNotes}`);
  lines.push('');
  lines.push('## Color & mood');
  lines.push('');
  lines.push(`- **Palette mode:** ${brief.colorAndMood.paletteMode}`);
  lines.push(`- **Mood:** ${brief.colorAndMood.moodKeywords.join(', ')}`);
  if (brief.colorAndMood.accentColors.length > 0) {
    lines.push('');
    for (const c of brief.colorAndMood.accentColors) {
      lines.push(`- **${c.name}** (\`${c.value}\`) — ${c.usage}`);
    }
  }
  lines.push('');
  lines.push('## Commerce UX');
  lines.push('');
  lines.push(`- **Mode:** ${brief.commerceUX.primaryMode} (${brief.commerceUX.pricedCount} priced, ${brief.commerceUX.inquireCount} inquire)`);
  lines.push(`- **Primary CTA:** ${brief.commerceUX.ctaPrimary}`);
  if (brief.commerceUX.ctaSecondary) {
    lines.push(`- **Secondary CTA:** ${brief.commerceUX.ctaSecondary}`);
  }
  lines.push(`- **Price rule:** ${brief.commerceUX.priceDisplayRule}`);
  lines.push(`- **Inquire subject:** ${brief.commerceUX.inquireMailtoSubject}`);
  lines.push('');
  lines.push('## Cursor implementation brief');
  lines.push('');
  lines.push(brief.implementationHandoff.cursorBrief);
  lines.push('');
  lines.push('### Components');
  lines.push('');
  for (const c of brief.implementationHandoff.componentsToCreateOrExtend) {
    lines.push(`- ${c}`);
  }
  lines.push('');
  lines.push('### Metafields to verify');
  lines.push('');
  for (const m of brief.implementationHandoff.metafieldsToVerify) {
    lines.push(`- ${m}`);
  }
  lines.push('');
  lines.push('## Staging checklist');
  lines.push('');
  for (const item of brief.implementationHandoff.stagingChecklist) {
    lines.push(`- [ ] ${item}`);
  }
  lines.push('');
  lines.push(`**Estimated effort:** ${brief.implementationHandoff.estimatedEffort}`);
  lines.push('');
  if (brief.referenceInspiration.comparableGalleries.length > 0) {
    lines.push('## Comparable references (principles only)');
    lines.push('');
    for (const g of brief.referenceInspiration.comparableGalleries) {
      lines.push(`### ${g.name}`);
      lines.push(`- URL: ${g.url}`);
      lines.push(`- Borrow: ${g.whatToBorrow}`);
      lines.push(`- Avoid: ${g.whatToAvoid}`);
      lines.push('');
    }
  }
  lines.push('## Risks');
  lines.push('');
  for (const r of brief.risks) {
    lines.push(`- **${r.risk}** — ${r.mitigation}`);
  }
  lines.push('');
  lines.push('---');
  lines.push('');
  lines.push(`Verify: https://staging.guzmmelier.com/artists/${artistSlug}`);
  lines.push('');

  return lines.join('\n');
}
