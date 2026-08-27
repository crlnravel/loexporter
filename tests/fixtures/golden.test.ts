import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { strFromU8, unzipSync } from 'fflate';
import type { FileContent, NormalizedProject, ProjectMetadata } from '../../src/adapters/types';
import { runExportPipeline } from '../../src/engine/exporter';

const fixtureRoot = join(process.cwd(), 'fixtures');

function readJson<T>(fixtureName: string, filename: string): T {
  return JSON.parse(readFileSync(join(fixtureRoot, fixtureName, filename), 'utf8')) as T;
}

function buildFixtureProject(fixtureName: string): NormalizedProject {
  const metadata = readJson<ProjectMetadata>(fixtureName, 'metadata.json');
  const models = readJson<{ files: Array<{ path: string; content: string }>; binary?: Array<{ path: string; base64: string }> }>(
    fixtureName,
    'models.json',
  );
  const files = new Map<string, FileContent>();
  const results: NormalizedProject['results'] = [];

  for (const model of models.files) {
    const file = { path: model.path, type: 'text' as const, data: model.content };
    files.set(file.path, file);
    results.push({ path: file.path, type: file.type, status: 'success' });
  }

  for (const binary of models.binary || []) {
    const file = {
      path: binary.path,
      type: 'binary' as const,
      data: Uint8Array.from(Buffer.from(binary.base64, 'base64')),
    };
    files.set(file.path, file);
    results.push({ path: file.path, type: file.type, status: 'success' });
  }

  return { metadata, files, fileContents: Array.from(files.values()), results };
}

const pipelineDefaults = {
  extractionMethod: 'project-state' as const,
  exporterVersion: '0.1.0',
  startedAt: '2026-08-27T00:00:00.000Z',
};

describe('fixture golden exports', () => {
  it('round-trips every nested fixture source byte and path', async () => {
    const project = buildFixtureProject('nested');
    const result = await runExportPipeline({ ...pipelineDefaults, project });
    const archive = unzipSync(result.zipBlob);
    const models = readJson<{ files: Array<{ path: string; content: string }> }>('nested', 'models.json');

    expect(result.manifest.summary.succeeded).toBe(models.files.length);
    for (const model of models.files) {
      expect(strFromU8(archive[model.path])).toBe(model.content);
      expect(result.manifest.files.find((file) => file.path === model.path)?.sha256).toBeTruthy();
    }
  });

  it('round-trips binary fixture bytes without UTF-8 conversion', async () => {
    const project = buildFixtureProject('assets');
    const result = await runExportPipeline({ ...pipelineDefaults, project });
    const archive = unzipSync(result.zipBlob);
    const models = readJson<{ binary: Array<{ path: string; base64: string }> }>('assets', 'models.json');

    for (const model of models.binary) {
      expect(Array.from(archive[model.path])).toEqual(
        Array.from(Buffer.from(model.base64, 'base64')),
      );
    }
  });
});
