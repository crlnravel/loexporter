import { describe, expect, it } from 'vitest';
import { strFromU8, unzipSync } from 'fflate';
import { ExportCancelledError, runExportPipeline } from '../../src/engine/exporter';
import type { FileContent, NormalizedProject } from '../../src/adapters/types';

const metadata = {
  platform: 'base44',
  projectId: 'project-123',
  projectName: 'Example',
  projectSlug: 'example',
  sourceUrl: 'https://app.base44.com/projects/project-123',
  exportedAt: '2026-08-26T00:00:00.000Z',
};

function content(path: string, data: string | Uint8Array): FileContent {
  return {
    path,
    data,
    type: typeof data === 'string' ? 'text' : 'binary',
  };
}

function project(
  records: NormalizedProject['results'],
  files: Map<string, FileContent>,
  fileContents?: FileContent[],
): NormalizedProject {
  return {
    metadata,
    files,
    fileContents,
    results: records,
  };
}

const baseParams = {
  extractionMethod: 'project-state' as const,
  exporterVersion: '0.1.0',
  startedAt: metadata.exportedAt,
};

describe('export pipeline', () => {
  it('deduplicates duplicate paths when all content bytes match', async () => {
    const first = content('src/main.ts', 'same');
    const result = await runExportPipeline({
      ...baseParams,
      project: project(
        [
          { path: 'src/main.ts', type: 'text', status: 'success' },
          { path: 'src/main.ts', type: 'text', status: 'success' },
        ],
        new Map([['src/main.ts', first]]),
        [first, content('src/main.ts', 'same')],
      ),
    });

    expect(result.success).toBe(true);
    expect(result.manifest.files).toHaveLength(1);
    expect(result.manifest.summary).toMatchObject({
      discovered: 1,
      succeeded: 1,
      failed: 0,
      skipped: 0,
    });
  });

  it('fails all records when duplicate paths contain different bytes', async () => {
    const first = content('src/main.ts', 'first');
    const result = await runExportPipeline({
      ...baseParams,
      project: project(
        [
          { path: 'src/main.ts', type: 'text', status: 'success' },
          { path: 'src/main.ts', type: 'text', status: 'success' },
        ],
        new Map([['src/main.ts', first]]),
        [first, content('src/main.ts', 'second')],
      ),
    });

    expect(result.success).toBe(false);
    expect(result.manifest.summary).toMatchObject({
      discovered: 2,
      succeeded: 0,
      failed: 2,
    });
    expect(result.manifest.files.every((file) => file.status === 'failed')).toBe(true);
  });

  it('deduplicates case-insensitive path collisions with identical bytes', async () => {
    const upper = content('src/Button.tsx', 'same');
    const lower = content('src/button.tsx', 'same');
    const result = await runExportPipeline({
      ...baseParams,
      project: project(
        [
          { path: upper.path, type: 'text', status: 'success' },
          { path: lower.path, type: 'text', status: 'success' },
        ],
        new Map([
          [upper.path, upper],
          [lower.path, lower],
        ]),
      ),
    });

    expect(result.manifest.files).toHaveLength(1);
    expect(result.manifest.files[0].path).toBe('src/Button.tsx');
  });

  it('selects a helper directory that avoids multiple source collisions', async () => {
    const files = [
      content('package.json', '{}'),
      content('.loexporter/file.txt', 'source helper collision'),
      content('.loexporter-export/file.txt', 'second source helper collision'),
    ];
    const result = await runExportPipeline({
      ...baseParams,
      project: project(
        files.map((file) => ({ path: file.path, type: file.type, status: 'success' as const })),
        new Map(files.map((file) => [file.path, file])),
      ),
    });

    expect(result.helperDirectory).toBe('.loexporter-export-2');
    expect(result.manifest.summary.succeeded).toBe(3);
    expect(result.zipBlob.byteLength).toBeGreaterThan(0);
  });

  it('adds a safe root environment example with the non-secret app identity', async () => {
    const result = await runExportPipeline({
      ...baseParams,
      project: project(
        [{ path: 'package.json', type: 'text', status: 'success' }],
        new Map([['package.json', content('package.json', '{}')]]),
      ),
    });
    const files = unzipSync(result.zipBlob);

    expect(strFromU8(files['.env.example'])).toContain('VITE_BASE44_APP_ID=project-123');
    expect(strFromU8(files['.env.example'])).toContain('VITE_BASE44_APP_BASE_URL=');
  });

  it('stops before doing work when cancellation is requested', async () => {
    await expect(
      runExportPipeline({
        ...baseParams,
        shouldCancel: () => true,
        project: project(
          [{ path: 'package.json', type: 'text', status: 'success' }],
          new Map([['package.json', content('package.json', '{}')]]),
        ),
      }),
    ).rejects.toBeInstanceOf(ExportCancelledError);
  });
});
