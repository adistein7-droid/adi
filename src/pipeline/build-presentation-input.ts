import type { DesignSystem } from '../schemas/design-system.js';
import type { ResearchReport } from '../schemas/research.js';
import type { ProductInputType } from '../schemas/shared.js';
import type { PresentationInput } from '../schemas/presentation.js';

export interface BuildPresentationInputArgs {
  artistName: string;
  artistSlug: string;
  research: ResearchReport;
  products: ProductInputType[];
  designSystem: DesignSystem;
}

/**
 * Assembles Presentation Agent input from prior pipeline stages.
 */
export function buildPresentationInput(args: BuildPresentationInputArgs): PresentationInput {
  return {
    artistName: args.artistName,
    artistSlug: args.artistSlug,
    research: args.research,
    products: args.products,
    designSystem: args.designSystem,
  };
}
