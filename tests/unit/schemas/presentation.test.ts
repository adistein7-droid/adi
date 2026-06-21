import { describe, it, expect } from 'vitest';
import { readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PresentationBriefSchema, PresentationInputSchema } from '../../../src/schemas/presentation.js';
import { DesignSystemSchema } from '../../../src/schemas/design-system.js';
import { ResearchReportSchema } from '../../../src/schemas/research.js';
import { buildPresentationInput } from '../../../src/pipeline/build-presentation-input.js';
import { renderPresentationBriefMarkdown } from '../../../src/presentation/write-brief-markdown.js';
import { loadDesignSystem } from '../../../src/config/design-system.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const FIXTURES = join(__dirname, '../../fixtures');
const RESEARCH_FIXTURES = join(FIXTURES, 'research');
const PRESENTATION_FIXTURES = join(FIXTURES, 'presentation');

describe('DesignSystemSchema', () => {
  it('loads config/design-system.yaml', async () => {
    const ds = await loadDesignSystem();
    const result = DesignSystemSchema.safeParse(ds);
    expect(result.success).toBe(true);
    expect(ds.version).toBe('1');
    expect(ds.templates.series.tier).toBe('B');
  });
});

describe('PresentationBriefSchema', () => {
  it('parses valid presentation brief fixture', async () => {
    const raw = JSON.parse(await readFile(join(PRESENTATION_FIXTURES, 'valid-brief.json'), 'utf8'));
    const result = PresentationBriefSchema.safeParse(raw);
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.templateRecommendation.tier).toBe('series');
    expect(result.data.imageryRules.useArtworkImageComponent).toBe(true);
  });

  it('requires implementation handoff staging checklist', async () => {
    const raw = JSON.parse(await readFile(join(PRESENTATION_FIXTURES, 'valid-brief.json'), 'utf8'));
    const result = PresentationBriefSchema.safeParse(raw);
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.implementationHandoff.stagingChecklist.length).toBeGreaterThanOrEqual(3);
  });
});

describe('buildPresentationInput', () => {
  it('assembles input from research + products + design system', async () => {
    const research = ResearchReportSchema.parse(
      JSON.parse(await readFile(join(RESEARCH_FIXTURES, 'valid-report.json'), 'utf8')),
    );
    const designSystem = await loadDesignSystem();
    const input = buildPresentationInput({
      artistName: 'Elena Voss',
      artistSlug: 'elena-voss',
      research,
      products: [],
      designSystem,
    });
    const result = PresentationInputSchema.safeParse(input);
    expect(result.success).toBe(true);
    expect(input.artistSlug).toBe('elena-voss');
    expect(input.designSystem.galleryIdentity.name).toBe('Guzmmelier');
  });
});

describe('renderPresentationBriefMarkdown', () => {
  it('renders cursor handoff markdown from brief', async () => {
    const brief = PresentationBriefSchema.parse(
      JSON.parse(await readFile(join(PRESENTATION_FIXTURES, 'valid-brief.json'), 'utf8')),
    );
    const md = renderPresentationBriefMarkdown(brief, 'gil-ezra', 'Gil Ezra');
    expect(md).toContain('# Presentation Brief — Gil Ezra');
    expect(md).toContain('ArtistDetailSeries');
    expect(md).toContain('staging.guzmmelier.com/artists/gil-ezra');
    expect(md).toContain('SHE');
    expect(md).toContain('- [ ]');
  });
});
