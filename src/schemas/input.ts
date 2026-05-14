import { z } from 'zod/v4';
import { nullableOptional } from './_helpers.js';
import { SocialLink, ProductInput, PurchaseMode } from './shared.js';

/**
 * Schema for `artist.yaml` — contains only artist-level information.
 * Products are NOT listed here; each product lives in its own subfolder
 * with its own `product.yaml`.
 */
export const ArtistYamlSchema = z.object({
  artistName: z.string(),
  socialLinks: z.array(SocialLink).default([]),
  founderNotes: nullableOptional(z.string()),
});

/**
 * Schema for `<product-folder>/product.yaml`.
 * The productSlug is derived from the folder name, not stored in the YAML.
 * [Amendment Decision 1.2 #7]
 */
export const ProductYamlSchema = z.object({
  name: z.string(),
  purchaseMode: PurchaseMode,
  price: nullableOptional(z.number().positive()),
  dimensions: nullableOptional(z.string()),
  material: nullableOptional(z.string()),
  editionInfo: nullableOptional(z.string()),
  group: nullableOptional(
    z.string().regex(/^[a-z0-9-]+$/, 'group must be a lowercase slug (e.g. "summer-bronze")'),
  ),
});

/**
 * The fully-assembled, validated representation of an artist input directory.
 * Produced by `parseInputDir()` after scanning the filesystem.
 * Used as the source of truth for all downstream agent calls.
 * [FR1–FR3, Decision 1.2]
 */
export const InputDirectorySchema = z.object({
  /** Derived from the input directory folder name. Used as Shopify collection handle. */
  artistSlug: z.string(),
  artistName: z.string(),
  socialLinks: z.array(SocialLink),
  founderNotes: nullableOptional(z.string()),
  /** Products discovered from subfolders, sorted by folder name (number-prefix ordering). */
  products: z.array(ProductInput).min(1),
  /** Absolute path to `collection_image.{jpg,png,webp}` if present. */
  collectionImagePath: nullableOptional(z.string()),
});

export type InputDirectory = z.infer<typeof InputDirectorySchema>;
export type ArtistYaml = z.infer<typeof ArtistYamlSchema>;
export type ProductYaml = z.infer<typeof ProductYamlSchema>;
