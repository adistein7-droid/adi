import type { BrandRules } from '../schemas/brand-rules.js';
import type { ContentPackage } from '../schemas/content.js';
import { QAInputSchema, type QAInput } from '../schemas/qa.js';

/**
 * Assembles and validates the QA Agent input object (golden-path helper).
 * [Story 5.1]
 */
export function assembleQAInput(
  contentPackage: ContentPackage,
  brandRules: BrandRules,
): QAInput {
  return QAInputSchema.parse({ contentPackage, brandRules });
}
