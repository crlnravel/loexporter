import { describe, expect, it } from 'vitest';
import { generateManifest } from '../../src/engine/manifest-generator';

const metadata = {
  platform: 'base44',
  projectId: 'project-123',
  projectName: 'Example',
  projectSlug: 'example',
  appBaseUrl: 'https://example.base44.app/?access_token=secret',
  sourceUrl: 'https://app.base44.com/projects/project-123?token=secret#source',
  exportedAt: '2026-08-26T00:00:00.000Z',
};

describe('manifest generation', () => {
  it('redacts credentials, query, and fragment while retaining project identity', () => {
    const manifest = generateManifest({
      metadata,
      files: [
        {
          path: 'src/main.ts',
          type: 'text',
          status: 'success',
          size: 3,
          sha256: 'abc',
        },
      ],
      extractionMethod: 'project-state',
      startedAt: '2026-08-26T00:00:00.000Z',
      completedAt: '2026-08-26T00:01:00.000Z',
      exporterVersion: '0.1.0',
    });

    expect(manifest.project.sourceUrl).toBe('https://app.base44.com/projects/project-123');
    expect(manifest.project.projectId).toBe('project-123');
    expect(manifest.project.appBaseUrl).toBe('https://example.base44.app');
  });

  it('reconciles all lifecycle statuses and redacts error values', () => {
    const manifest = generateManifest({
      metadata,
      files: [
        { path: 'a.ts', type: 'text', status: 'success', size: 1 },
        { path: 'b.ts', type: 'text', status: 'failed', error: 'token=secret-value' },
        { path: 'c.ts', type: 'text', status: 'skipped' },
      ],
      extractionMethod: 'editor-model',
      startedAt: metadata.exportedAt,
      completedAt: metadata.exportedAt,
      exporterVersion: '0.1.0',
    });

    expect(manifest.summary).toEqual({
      discovered: 3,
      succeeded: 1,
      failed: 1,
      skipped: 1,
      totalBytes: 1,
    });
    expect(manifest.files[1].error).toBe('token=[redacted]');
  });

  it('fails when a lifecycle status cannot be reconciled', () => {
    expect(() =>
      generateManifest({
        metadata,
        files: [{ path: 'pending.ts', type: 'text', status: 'pending' }],
        extractionMethod: 'project-state',
        startedAt: metadata.exportedAt,
        completedAt: metadata.exportedAt,
        exporterVersion: '0.1.0',
      }),
    ).toThrow('Manifest status reconciliation failed');
  });
});
