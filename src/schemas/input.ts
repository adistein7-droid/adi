import { z } from 'zod/v4';
import { nullableOptional } from './_helpers.js';
import { SocialLink, ProductInput, PurchaseMode } from './shared.js';

/**
 * Schema for the raw content of `artist.yaml` (the YAML file Mark maintains
 * per artist in the input directory). Products here have no images — those are
 * discovered from the `products/<slug>/` folder on disk.
 */
export const ArtistYamlProductSchema = z.object({
  productSlug: z.string(),
  name: z.string(),
  purchaseMode: PurchaseMode,
  price: nullableOptional(z.number().positive()),
  dimensions: nullableOptional(z.string()),
  material: nullableOptional(z.string()),
  editionInfo: nullableOptional(z.string()),
});

export const ArtistYamlSchema = z.object({
  artistName: z.string(),
  socialLinks: z.array(SocialLink).default([]),
  founderNotes: nullableOptional(z.string()),
  products: z.array(ArtistYamlProductSchema).min(1),
});

/**
 * The fully-assembled, validated representation of an artist input directory.
 * Produced by `parseInputDir()` after scanning the filesystem.
 * Used as the source of truth for all downstream agent calls.
 * [FR1–FR3, Decision 1.2 'InputDirectorySchema uses ProductInput from shared.ts']
 */
export const InputDirectorySchema = z.object({
  /** Derived from the input directory folder name. Used as Shopify collection handle. */
  artistSlug: z.string(),
  artistName: z.string(),
  socialLinks: z.array(SocialLink),
  founderNotes: nullableOptional(z.string()),
  /** Products with images populated from filesystem scan. */
  products: z.array(ProductInput).min(1),
  /** Absolute path to `collection_image.{jpg,png,webp}` if present. */
  collectionImagePath: nullableOptional(z.string()),
});

export type InputDirectory = z.infer<typeof InputDirectorySchema>;
export type ArtistYaml = z.infer<typeof ArtistYamlSchema>;
