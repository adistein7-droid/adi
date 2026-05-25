import type { BrandRules } from '../schemas/brand-rules.js';
import type { ContentPackage } from '../schemas/content.js';
import type { ProductInputType } from '../schemas/shared.js';
import { QAInputSchema, type QAInput } from '../schemas/qa.js';

/**
 * Assembles and validates the QA Agent input object (golden-path helper).
 * `founderProducts` is the authoritative per-product ground truth sourced
 * directly from the validated InputDirectory. QA uses it to verify that
 * material, dimensions, editionInfo, and purchaseMode in generated copy
 * are traceable to founder-provided data — not invented.
 * [Story 5.1, Bug fix: founderProducts was previously omitted from QA input]
 */
export function assembleQAInput(
  contentPackage: ContentPackage,
  brandRules: BrandRules,
  founderProducts: ProductInputType[],
): QAInput {
  return QAInputSchema.parse({ contentPackage, brandRules, founderProducts });
}
