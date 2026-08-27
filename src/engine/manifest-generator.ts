/**
 * Export Manifest Generator for LoExporter.
 * Produces structured export manifests containing metadata, file records,
 * and checksums per PRD FR-009.
 */

import type { ProjectMetadata, ExportedFileRecord, ExtractionMethod } from '../adapters/types';

function sanitizeSourceUrl(sourceUrl: string): string {
  try {
    const url = new URL(sourceUrl);
    url.username = '';
    url.password = '';
    url.search = '';
    url.hash = '';
    return url.toString();
  } catch {
    return sourceUrl;
  }
}

function sanitizeAppBaseUrl(appBaseUrl?: string): string | undefined {
  if (!appBaseUrl) {
    return undefined;
  }

  try {
    const url = new URL(appBaseUrl);
    url.username = '';
    url.password = '';
    url.search = '';
    url.hash = '';
    return url.origin;
  } catch {
    return undefined;
  }
}

function sanitizeError(error?: string): string | undefined {
  if (!error) {
    return undefined;
  }

  return error
    .replace(
      /(authorization|cookie|password|secret|token|api[_-]?key)\s*[:=]\s*[^\s,;]+/gi,
      '$1=[redacted]',
    )
    .slice(0, 500);
}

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

  if (succeeded + failed + skipped !== files.length) {
    throw new Error(
      `Manifest status reconciliation failed: ${files.length} discovered, ` +
        `${succeeded} succeeded, ${failed} failed, ${skipped} skipped.`,
    );
  }

  const sanitizedFiles = files.map((file) => ({
    ...file,
    error: sanitizeError(file.error),
  }));

  // Ensure project metadata contains no sensitive session tokens or cookies
  const sanitizedMetadata: ProjectMetadata = {
    platform: metadata.platform,
    projectId: metadata.projectId,
    projectName: metadata.projectName,
    projectSlug: metadata.projectSlug,
    appBaseUrl: sanitizeAppBaseUrl(metadata.appBaseUrl),
    sourceUrl: sanitizeSourceUrl(metadata.sourceUrl),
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
    files: sanitizedFiles,
  };
}
