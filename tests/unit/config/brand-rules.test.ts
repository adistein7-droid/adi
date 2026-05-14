import { describe, it, expect } from 'vitest';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadBrandRules } from '../../../src/config/brand-rules.js';
import { ConfigError } from '../../../src/errors/map-to-exit-code.js';

async function writeTempBrandRules(content: string): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'adi_s-brand-'));
  const path = join(dir, 'brand-rules.yaml');
  await writeFile(path, content);
  return path;
}

describe('loadBrandRules [Story 4.1, AR22]', () => {
  it('loads a valid brand-rules.yaml from the project config dir', async () => {
    const rules = await loadBrandRules();
    expect(rules.voicePrinciples.length).toBeGreaterThan(0);
    expect(rules.bannedPhrases.length).toBeGreaterThan(0);
    expect(rules.requiredCapabilities.length).toBeGreaterThan(0);
  });

  it('throws ConfigError when file does not exist', async () => {
    await expect(loadBrandRules('/nonexistent/brand-rules.yaml')).rejects.toThrow(ConfigError);
  });

  it('throws ConfigError with useful message on missing file', async () => {
    await expect(loadBrandRules('/nonexistent/brand-rules.yaml')).rejects.toMatchObject({
      component: 'brand-rules',
    });
  });

  it('throws ConfigError on invalid YAML syntax', async () => {
    const path = await writeTempBrandRules('invalid: yaml: {{{');
    try {
      await expect(loadBrandRules(path)).rejects.toThrow(ConfigError);
    } finally {
      await rm(join(path, '..'), { recursive: true });
    }
  });

  it('throws ConfigError when required fields are missing', async () => {
    const path = await writeTempBrandRules('bannedPhrases: []');
    try {
      await expect(loadBrandRules(path)).rejects.toThrow(ConfigError);
    } finally {
      await rm(join(path, '..'), { recursive: true });
    }
  });

  it('returns all three required fields', async () => {
    const content = [
      'voicePrinciples:',
      '  - "be premium"',
      'bannedPhrases:',
      '  - "timeless"',
      'requiredCapabilities:',
      '  - "include edition info"',
    ].join('\n');
    const path = await writeTempBrandRules(content);
    try {
      const rules = await loadBrandRules(path);
      expect(rules.voicePrinciples).toEqual(['be premium']);
      expect(rules.bannedPhrases).toEqual(['timeless']);
      expect(rules.requiredCapabilities).toEqual(['include edition info']);
    } finally {
      await rm(join(path, '..'), { recursive: true });
    }
  });
});
