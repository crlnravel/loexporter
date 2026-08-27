import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const fixtureRoot = join(process.cwd(), 'fixtures');
const fixtureNames = [
  'minimal',
  'nested',
  'backend-functions',
  'many-files',
  'assets',
  'malformed',
];

function readJson<T>(fixtureName: string, filename: string): T {
  return JSON.parse(readFileSync(join(fixtureRoot, fixtureName, filename), 'utf8')) as T;
}

describe('regression fixture corpus', () => {
  it('contains all six sanitized fixture categories with required snapshots', () => {
    expect(readdirSync(fixtureRoot).sort()).toEqual(['README.md', ...fixtureNames].sort());

    for (const fixtureName of fixtureNames) {
      expect(() => readJson(fixtureName, 'metadata.json')).not.toThrow();
      expect(() => readJson(fixtureName, 'tree.json')).not.toThrow();
      expect(() => readJson(fixtureName, 'models.json')).not.toThrow();
      expect(() => readJson(fixtureName, 'expected.json')).not.toThrow();
    }
  });

  it('does not contain obvious credentials or secret values', () => {
    for (const fixtureName of fixtureNames) {
      const files = readdirSync(join(fixtureRoot, fixtureName));
      for (const filename of files) {
        const content = readFileSync(join(fixtureRoot, fixtureName, filename), 'utf8');
        expect(content).not.toMatch(/access_token\s*[:=]\s*[^\s"}]+/i);
        expect(content).not.toMatch(/authorization\s*[:=]\s*[^\s"}]+/i);
        expect(content).not.toMatch(/-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/i);
      }
    }
  });

  it('preserves the many-file and binary fixture invariants', () => {
    const manyTree = readJson<{ files: unknown[] }>('many-files', 'tree.json');
    expect(manyTree.files).toHaveLength(52);

    const assets = readJson<{ binary: Record<string, string> }>('assets', 'expected.json');
    expect(Buffer.from(assets.binary['public/icon.png'], 'base64')).toEqual(
      Buffer.from([0, 255, 1]),
    );
  });
});
