import type { z } from 'zod/v4';
import type { DesignLanguageImageSchema } from '../schemas/research.js';

export type DesignLanguageImage = z.infer<typeof DesignLanguageImageSchema>;

/**
 * Type-diversity priority order per Decision 5 #6.
 * First pass picks one each of these types (highest-confidence).
 */
const PRIORITY_TYPES = ['portrait', 'studio', 'work_in_situ'] as const;

const MAX_PICKS = 3;

/**
 * Select up to 3 design-language imagery candidates with type-diversity priority.
 *
 * Strategy (Decision 5 #6):
 *   Pass 1 — prefer one each of portrait, studio, work_in_situ (highest confidence per type).
 *   Pass 2 — fill remaining slots with highest-confidence unused candidates of any type.
 *
 * Returns <= MAX_PICKS items in selection order (pass-1 items first, then pass-2 fill).
 * [AR30, Decision 5 #6]
 */
export function selectImagery(candidates: DesignLanguageImage[]): DesignLanguageImage[] {
  if (candidates.length === 0) return [];

  const sorted = [...candidates].sort((a, b) => b.confidence - a.confidence);
  const selected: DesignLanguageImage[] = [];
  const usedIndices = new Set<number>();

  // Pass 1: one per priority type, highest-confidence wins
  for (const type of PRIORITY_TYPES) {
    if (selected.length >= MAX_PICKS) break;
    const idx = sorted.findIndex((c, i) => c.type === type && !usedIndices.has(i));
    if (idx !== -1) {
      selected.push(sorted[idx]);
      usedIndices.add(idx);
    }
  }

  // Pass 2: fill remaining slots from unused candidates, any type
  for (let i = 0; i < sorted.length && selected.length < MAX_PICKS; i++) {
    if (!usedIndices.has(i)) {
      selected.push(sorted[i]);
      usedIndices.add(i);
    }
  }

  return selected;
}
