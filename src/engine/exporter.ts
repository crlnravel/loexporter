/**
 * Export Pipeline Orchestrator for ProjectPort.
 * Coordinates path safety validation, SHA-256 checksumming, manifest generation,
 * setup helper creation, and ZIP packaging in a platform-agnostic manner.
 */

import type { NormalizedProject, ExtractionMethod, FileContent, ExportedFileRecord, ProjectMetadata } from '../adapters/types';
import { validatePath, findDuplicatePaths, normalizePath } from './path-safety';
import { sha256 } from './hash';
import { generateManifest, type ExportManifest } from './manifest-generator';
import { generateSetupFiles } from './setup-generator';
import { buildZip } from './zip';

export interface ExportResult {
  success: boolean;
  zipBlob: Uint8Array;
  manifest: ExportManifest;
  filename: string;
}

export interface ExportProgress {
  phase: 'validating' | 'hashing' | 'generating-manifest' | 'generating-setup' | 'building-zip';
  current: number;
  total: number;
  currentFile?: string;
}

/**
 * Scans exported file contents for VITE_ prefixed environment variables.
 */
function extractEnvVars(files: Map<string, FileContent>): string[] {
  const envVarSet = new Set<string>();
  const envRegex = /\b(VITE_[A-Z0-9_]+)\b/g;

  for (const file of files.values()) {
    if (typeof file.data === 'string') {
      let match: RegExpExecArray | null;
      while ((match = envRegex.exec(file.data)) !== null) {
        if (match[1]) {
          envVarSet.add(match[1]);
        }
      }
    }
  }

  return Array.from(envVarSet).sort();
}

/**
 * Generates the target ZIP archive filename.
 * Falls back to platform-project-<timestamp>.zip if no slug is available.
 */
function generateZipFilename(metadata: ProjectMetadata): string {
  if (metadata.projectSlug && metadata.projectSlug.trim() !== '') {
    const cleanSlug = metadata.projectSlug
      .trim()
      .replace(/[^a-zA-Z0-9-_]/g, '-')
      .replace(/-+/g, '-');
    return `${cleanSlug}.zip`;
  }

  if (metadata.projectName && metadata.projectName.trim() !== '') {
    const slug = metadata.projectName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '');
    if (slug) {
      return `${slug}.zip`;
    }
  }

  const timestamp = Date.now();
  const platform = metadata.platform || 'base44';
  return `${platform}-project-${timestamp}.zip`;
}

/**
 * Runs the full export pipeline on a NormalizedProject:
 * 1. Validate all file paths (path-safety)
 * 2. Compute SHA-256 hashes for all successful files
 * 3. Generate export manifest
 * 4. Generate setup helper files
 * 5. Build the ZIP archive
 * 6. Return the result
 *
 * The onProgress callback is called at each phase for UI updates.
 */
export async function runExportPipeline(params: {
  project: NormalizedProject;
  extractionMethod: ExtractionMethod;
  exporterVersion: string;
  startedAt: string;
  onProgress?: (progress: ExportProgress) => void;
}): Promise<ExportResult> {
  const { project, extractionMethod, exporterVersion, startedAt, onProgress } = params;

  // Working copy of file records
  const fileRecords: ExportedFileRecord[] = project.results.map((r) => ({ ...r }));
  const filesMap = new Map<string, FileContent>();

  // ==========================================
  // Phase 1: Path Validation & Safety
  // ==========================================
  const rawPaths = fileRecords.map((r) => r.path);
  const duplicates = findDuplicatePaths(rawPaths);

  const totalValidationFiles = fileRecords.length;
  for (let i = 0; i < fileRecords.length; i++) {
    const record = fileRecords[i];
    onProgress?.({
      phase: 'validating',
      current: i + 1,
      total: totalValidationFiles,
      currentFile: record.path,
    });

    const validation = validatePath(record.path);
    if (!validation.valid) {
      record.status = 'failed';
      record.error = validation.error || 'Invalid or unsafe path';
      continue;
    }

    const canonicalPath = validation.normalizedPath;

    // Check if path collided with another discovered file
    if (duplicates.has(canonicalPath) && duplicates.get(canonicalPath)![0] !== record.path) {
      record.status = 'failed';
      record.error = `Duplicate canonical path collision with: ${duplicates.get(canonicalPath)!.join(', ')}`;
      continue;
    }

    record.path = canonicalPath;

    // Associate content with canonical path if available
    const originalContent = project.files.get(record.path) || project.files.get(rawPaths[i]);
    if (originalContent && record.status === 'success') {
      filesMap.set(canonicalPath, {
        path: canonicalPath,
        data: originalContent.data,
        type: originalContent.type,
      });
    }
  }

  // ==========================================
  // Phase 2: SHA-256 Hashing & Size Calculation
  // ==========================================
  const successfulRecords = fileRecords.filter((r) => r.status === 'success');
  const totalHashing = successfulRecords.length;

  for (let i = 0; i < successfulRecords.length; i++) {
    const record = successfulRecords[i];
    onProgress?.({
      phase: 'hashing',
      current: i + 1,
      total: totalHashing,
      currentFile: record.path,
    });

    const fileContent = filesMap.get(record.path);
    if (!fileContent) {
      record.status = 'failed';
      record.error = 'File content missing from export';
      filesMap.delete(record.path);
      continue;
    }

    try {
      const hash = await sha256(fileContent.data);
      record.sha256 = hash;

      // Calculate byte size
      const byteSize = typeof fileContent.data === 'string'
        ? new TextEncoder().encode(fileContent.data).byteLength
        : fileContent.data.byteLength;
      record.size = byteSize;
    } catch (err) {
      record.status = 'failed';
      record.error = `Failed to compute SHA-256 hash: ${err instanceof Error ? err.message : String(err)}`;
      filesMap.delete(record.path);
    }
  }

  // ==========================================
  // Phase 3: Manifest Generation
  // ==========================================
  onProgress?.({
    phase: 'generating-manifest',
    current: 0,
    total: 1,
  });

  const completedAt = new Date().toISOString();
  const manifest = generateManifest({
    metadata: project.metadata,
    files: fileRecords,
    extractionMethod,
    startedAt,
    completedAt,
    exporterVersion,
  });

  onProgress?.({
    phase: 'generating-manifest',
    current: 1,
    total: 1,
  });

  // ==========================================
  // Phase 4: Setup Generation
  // ==========================================
  onProgress?.({
    phase: 'generating-setup',
    current: 0,
    total: 1,
  });

  const detectedEnvVars = extractEnvVars(filesMap);

  // Check if original project has files starting with .projectport/
  let helperDir = '.projectport';
  const hasConflict = Array.from(filesMap.keys()).some((p) => p.startsWith('.projectport/'));
  if (hasConflict) {
    helperDir = '.projectport-export';
  }

  const setupFiles = generateSetupFiles(manifest, detectedEnvVars);

  const generatedFiles = new Map<string, string>();
  generatedFiles.set(`${helperDir}/export-manifest.json`, JSON.stringify(manifest, null, 2));
  generatedFiles.set(`${helperDir}/README.md`, setupFiles.readme);
  generatedFiles.set(`${helperDir}/setup.sh`, setupFiles.setupSh);
  generatedFiles.set(`${helperDir}/setup.ps1`, setupFiles.setupPs1);

  onProgress?.({
    phase: 'generating-setup',
    current: 1,
    total: 1,
  });

  // ==========================================
  // Phase 5: ZIP Archive Packaging
  // ==========================================
  onProgress?.({
    phase: 'building-zip',
    current: 0,
    total: 1,
  });

  const zipBlob = await buildZip({
    files: filesMap,
    generatedFiles,
  });

  onProgress?.({
    phase: 'building-zip',
    current: 1,
    total: 1,
  });

  const filename = generateZipFilename(project.metadata);
  const success = manifest.summary.succeeded > 0;

  return {
    success,
    zipBlob,
    manifest,
    filename,
  };
}
