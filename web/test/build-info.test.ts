import { describe, expect, it } from 'vitest';
import { BUILD_ID, buildLabel, buildLabelCompact } from '../src/lib/buildInfo';

describe('build fingerprint', () => {
  it('falls back to dev when CI supplied no id', () => {
    expect(BUILD_ID).toBe(import.meta.env.VITE_BUILD_ID || 'dev');
  });

  it('prints the build id next to the version', () => {
    expect(buildLabel('0.2.1')).toBe(`版本 0.2.1 · 构建 ${BUILD_ID}`);
    expect(buildLabelCompact('0.2.1')).toBe(`v0.2.1 · ${BUILD_ID}`);
  });

  it('never leaves the placeholder naked', () => {
    expect(buildLabel()).toBe(`版本 — · 构建 ${BUILD_ID}`);
    expect(buildLabelCompact()).toBe(`v— · ${BUILD_ID}`);
  });
});
