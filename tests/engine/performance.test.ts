import { performance } from 'node:perf_hooks';
import { describe, expect, it } from 'vitest';
import type { FileContent, NormalizedProject } from '../../src/adapters/types';
import { runExportPipeline } from '../../src/engine/exporter';

function createProject(fileCount: number): NormalizedProject {
  const files = new Map<string, FileContent>();
  const results: NormalizedProject['results'] = [];
  const fileContents: FileContent[] = [];

  for (let index = 0; index < fileCount; index += 1) {
    const path = index === 0 ? 'package.json' : `src/generated-${index}.ts`;
    const file = {
      path,
      type: 'text' as const,
      data: index === 0 ? '{}' : `export const generated${index} = ${index};\n`,
    };
    files.set(path, file);
    fileContents.push(file);
    results.push({ path, type: 'text', status: 'success' });
  }

  return {
    metadata: {
      platform: 'base44',
      projectId: 'performance-fixture',
      projectName: 'Performance Fixture',
      sourceUrl: 'https://app.base44.com/apps/performance-fixture',
      exportedAt: '2026-08-27T00:00:00.000Z',
    },
    files,
    fileContents,
    results,
  };
}

const defaults = {
  extractionMethod: 'project-state' as const,
  exporterVersion: '0.1.0',
  startedAt: '2026-08-27T00:00:00.000Z',
};

describe('export performance smoke targets', () => {
  it('packages 50 files within the PRD 15-second target', async () => {
    const started = performance.now();
    const result = await runExportPipeline({ ...defaults, project: createProject(50) });
    const elapsed = performance.now() - started;

    expect(result.manifest.summary.succeeded).toBe(50);
    expect(elapsed).toBeLessThan(15_000);
  }, 20_000);

  it('packages 200 files within the PRD 60-second target', async () => {
    const started = performance.now();
    const result = await runExportPipeline({ ...defaults, project: createProject(200) });
    const elapsed = performance.now() - started;

    expect(result.manifest.summary.succeeded).toBe(200);
    expect(elapsed).toBeLessThan(60_000);
  }, 65_000);
});
