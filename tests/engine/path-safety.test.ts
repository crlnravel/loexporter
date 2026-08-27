import { describe, expect, it } from 'vitest';
import {
  findDuplicatePaths,
  getCollisionKey,
  normalizePath,
  validatePath,
} from '../../src/engine/path-safety';

describe('path safety', () => {
  it('normalizes separators and safe dot segments without relativizing absolute paths', () => {
    expect(normalizePath('src\\components\\Button.tsx')).toBe('src/components/Button.tsx');
    expect(normalizePath('./src/./components/Button.tsx')).toBe('src/components/Button.tsx');
    expect(normalizePath('/absolute/path')).toBe('/absolute/path');
    expect(normalizePath('a/../b')).toBe('a/../b');
  });

  it('rejects absolute, traversal, null-byte, and Windows-illegal paths', () => {
    const invalidPaths = [
      '/absolute/path',
      '\\absolute\\path',
      '\\\\server\\share\\file.txt',
      'C:\\absolute\\path',
      '../secret',
      '..\\secret',
      'src/file\0.ts',
      'src/CON.txt',
      'src/file?.ts',
      'src/file.ts ',
      `${'a/'.repeat(261)}file.ts`,
    ];

    for (const path of invalidPaths) {
      expect(validatePath(path).valid, path).toBe(false);
    }
  });

  it('accepts ordinary paths and normalizes interior dot segments', () => {
    expect(validatePath('src/./components/Button.tsx')).toEqual({
      valid: true,
      normalizedPath: 'src/components/Button.tsx',
    });
    expect(validatePath('foo..bar.txt').valid).toBe(true);
  });

  it('detects case-insensitive and Unicode-normalized collisions', () => {
    const composed = `caf\u00e9.ts`;
    const decomposed = `cafe\u0301.ts`;
    const duplicates = findDuplicatePaths([
      'src/Button.tsx',
      'src/button.tsx',
      `src/${composed}`,
      `src/${decomposed}`,
    ]);

    expect(duplicates.get('src/button.tsx')).toEqual(['src/Button.tsx', 'src/button.tsx']);
    expect(duplicates.get(getCollisionKey(`src/${composed}`))).toEqual([
      `src/${composed}`,
      `src/${decomposed}`,
    ]);
  });
});
