/**
 * Export Manifest Generator for ProjectPort.
 * Produces structured export manifests containing metadata, file records,
 * and checksums per PRD FR-009.
 */

import type { ProjectMetadata, ExportedFileRecord, ExtractionMethod } from '../adapters/types';

export interface ExportManifest {
  schemaVersion: 1;
  exporterVersion: string;
  platform: string;
  project: ProjectMetadata;
  extraction: {
    method: ExtractionMethod;
    startedAt: string;
    completedAt: string;
  };
  summary: {
    discovered: number;
    succeeded: number;
    failed: number;
    skipped: number;
    totalBytes: number;
  };
  files: ExportedFileRecord[];
}

/**
 * Generates the export manifest data structure.
 * Computes discovery and status summaries from the files array.
 */
export function generateManifest(params: {
  metadata: ProjectMetadata;
  files: ExportedFileRecord[];
  extractionMethod: ExtractionMethod;
  startedAt: string;
  completedAt: string;
  exporterVersion: string;
}): ExportManifest {
  const { metadata, files, extractionMethod, startedAt, completedAt, exporterVersion } = params;

  let succeeded = 0;
  let failed = 0;
  let skipped = 0;
  let totalBytes = 0;

  for (const file of files) {
    if (file.status === 'success') {
      succeeded++;
      if (typeof file.size === 'number' && file.size >= 0) {
        totalBytes += file.size;
      }
    } else if (file.status === 'failed') {
      failed++;
    } else if (file.status === 'skipped') {
      skipped++;
    }
  }

  // Ensure project metadata contains no sensitive session tokens or cookies
  const sanitizedMetadata: ProjectMetadata = {
    platform: metadata.platform,
    projectId: metadata.projectId,
    projectName: metadata.projectName,
    projectSlug: metadata.projectSlug,
    sourceUrl: metadata.sourceUrl,
    exportedAt: metadata.exportedAt || completedAt,
  };

  return {
    schemaVersion: 1,
    exporterVersion,
    platform: metadata.platform,
    project: sanitizedMetadata,
    extraction: {
      method: extractionMethod,
      startedAt,
      completedAt,
    },
    summary: {
      discovered: files.length,
      succeeded,
      failed,
      skipped,
      totalBytes,
    },
    files,
  };
}
