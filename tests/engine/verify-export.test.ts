import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { strToU8, zipSync } from 'fflate';
import { verifyArchive } from '../../scripts/verify-export.mjs';

function makeArchive(entries: Record<string, string>): Uint8Array {
  return zipSync(Object.fromEntries(
    Object.entries(entries).map(([path, value]) => [path, strToU8(value)]),
  ));
}

describe('export archive verifier', () => {
  it('validates manifest status counts and successful file bytes', async () => {
    const source = 'export const value = true;\n';
    const archive = makeArchive({
      'src/main.ts': source,
      '.loexporter/export-manifest.json': JSON.stringify({
        summary: { discovered: 1, succeeded: 1, failed: 0, skipped: 0 },
        files: [{
          path: 'src/main.ts',
          status: 'success',
          size: strToU8(source).byteLength,
          sha256: 'd4b8c1d29f6d7719f4bcf27fd1aaf8e9d2e0e9110dd0e9c4c0a9b7f973f6ab4f',
        }],
      }),
    });

    const result = verifyArchive(archive);

    expect(result.valid).toBe(false);
    expect(result.errors).toContain('SHA-256 mismatch for src/main.ts.');
  });

  it('rejects missing successful files and includes a valid manifest when hashes match', async () => {
    const source = 'ok';
    const archive = makeArchive({
      '.loexporter/export-manifest.json': JSON.stringify({
        summary: { discovered: 1, succeeded: 1, failed: 0, skipped: 0 },
        files: [{ path: 'src/main.ts', status: 'success', size: 2 }],
      }),
    });

    const missing = verifyArchive(archive);
    expect(missing.valid).toBe(false);
    expect(missing.errors[0]).toContain('Successful file is missing');

    const validArchive = makeArchive({
      'src/main.ts': source,
      '.loexporter/export-manifest.json': JSON.stringify({
        summary: { discovered: 1, succeeded: 1, failed: 0, skipped: 0 },
        files: [{ path: 'src/main.ts', status: 'success', size: 2 }],
      }),
    });
    expect(verifyArchive(validArchive).valid).toBe(true);
  });

  it('rejects failed or skipped files that unexpectedly appear in the archive', () => {
    const archive = makeArchive({
      'src/failed.ts': 'should not be present',
      '.loexporter/export-manifest.json': JSON.stringify({
        summary: { discovered: 1, succeeded: 0, failed: 1, skipped: 0 },
        files: [{ path: 'src/failed.ts', status: 'failed' }],
      }),
    });

    const result = verifyArchive(archive);

    expect(result.valid).toBe(false);
    expect(result.errors).toContain('Non-success file was placed in the archive: src/failed.ts');
    expect(result.failedFiles).toEqual([{ path: 'src/failed.ts', error: undefined }]);
  });

  it('compares successful archive bytes against an optional source directory', () => {
    const sourceDirectory = mkdtempSync(join(tmpdir(), 'loexporter-source-'));
    mkdirSync(join(sourceDirectory, 'src'));
    writeFileSync(join(sourceDirectory, 'src/main.ts'), 'ok');
    const archive = makeArchive({
      'src/main.ts': 'ok',
      '.loexporter/export-manifest.json': JSON.stringify({
        summary: { discovered: 1, succeeded: 1, failed: 0, skipped: 0 },
        files: [{ path: 'src/main.ts', status: 'success', size: 2 }],
      }),
    });

    try {
      expect(verifyArchive(archive, { sourceDirectory }).valid).toBe(true);
      writeFileSync(join(sourceDirectory, 'src/main.ts'), 'changed');
      expect(verifyArchive(archive, { sourceDirectory }).errors).toContain(
        'Source byte mismatch for src/main.ts.',
      );
    } finally {
      rmSync(sourceDirectory, { recursive: true, force: true });
    }
  });
});
