/**
 * Export Pipeline Orchestrator for LoExporter.
 * Coordinates path safety validation, SHA-256 checksumming, manifest generation,
 * setup helper creation, and ZIP packaging in a platform-agnostic manner.
 */

import type { NormalizedProject, ExtractionMethod, FileContent, ExportedFileRecord, ProjectMetadata } from '../adapters/types';
import { validatePath, getCollisionKey, normalizePath } from './path-safety';
import { sha256 } from './hash';
import { generateManifest, type ExportManifest } from './manifest-generator';
import { detectPackageSetup, generateSetupFiles } from './setup-generator';
import { buildZip } from './zip';

export interface ExportResult {
  success: boolean;
  zipBlob: Uint8Array;
  manifest: ExportManifest;
  filename: string;
  helperDirectory: string;
}

export class ExportCancelledError extends Error {
  constructor() {
    super('Export was cancelled by the user.');
    this.name = 'ExportCancelledError';
  }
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

function findAvailableHelperDirectory(paths: string[]): string {
  const normalizedPaths = paths.map((path) => normalizePath(path));
  const isTaken = (candidate: string): boolean =>
    normalizedPaths.some((path) => path === candidate || path.startsWith(`${candidate}/`));

  if (!isTaken('.loexporter')) {
    return '.loexporter';
  }

  if (!isTaken('.loexporter-export')) {
    return '.loexporter-export';
  }

  let suffix = 2;
  while (isTaken(`.loexporter-export-${suffix}`)) {
    suffix += 1;
  }
  return `.loexporter-export-${suffix}`;
}

function fileDataEquals(left: FileContent, right: FileContent): boolean {
  if (left.type !== right.type) {
    return false;
  }

  const leftBytes = typeof left.data === 'string' ? new TextEncoder().encode(left.data) : left.data;
  const rightBytes = typeof right.data === 'string' ? new TextEncoder().encode(right.data) : right.data;
  if (leftBytes.byteLength !== rightBytes.byteLength) {
    return false;
  }

  for (let i = 0; i < leftBytes.byteLength; i += 1) {
    if (leftBytes[i] !== rightBytes[i]) {
      return false;
    }
  }
  return true;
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
  shouldCancel?: () => boolean;
}): Promise<ExportResult> {
  const { project, extractionMethod, exporterVersion, startedAt, onProgress, shouldCancel } = params;

  const throwIfCancelled = (): void => {
    if (shouldCancel?.()) {
      throw new ExportCancelledError();
    }
  };

  throwIfCancelled();

  // Working copy of file records
  const fileRecords: ExportedFileRecord[] = project.results.map((r) => ({ ...r }));
  const filesMap = new Map<string, FileContent>();
  const explicitContentQueues = new Map<string, FileContent[]>();
  const hasExplicitContentList = Array.isArray(project.fileContents);

  if (hasExplicitContentList) {
    for (const content of project.fileContents || []) {
      const queue = explicitContentQueues.get(content.path) || [];
      queue.push(content);
      explicitContentQueues.set(content.path, queue);
    }
  }

  function getContentForRecord(rawPath: string, canonicalPath: string): FileContent | undefined {
    if (hasExplicitContentList) {
      const queue = explicitContentQueues.get(rawPath) || explicitContentQueues.get(canonicalPath);
      return queue?.shift();
    }
    return project.files.get(rawPath) || project.files.get(canonicalPath);
  }

  interface ValidCandidate {
    record: ExportedFileRecord;
    rawPath: string;
    canonicalPath: string;
    content?: FileContent;
  }
  const validCandidates: ValidCandidate[] = [];

  // ==========================================
  // Phase 1: Path Validation & Safety
  // ==========================================
  const rawPaths = fileRecords.map((r) => r.path);

  const totalValidationFiles = fileRecords.length;
  for (let i = 0; i < fileRecords.length; i++) {
    throwIfCancelled();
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

    record.path = canonicalPath;

    // Associate content with canonical path if available
    const originalContent = record.status === 'success'
      ? getContentForRecord(rawPaths[i], canonicalPath)
      : undefined;
    if (originalContent && record.status === 'success' && !filesMap.has(canonicalPath)) {
      filesMap.set(canonicalPath, {
        path: canonicalPath,
        data: originalContent.data,
        type: originalContent.type,
      });
    }
    validCandidates.push({
      record,
      rawPath: rawPaths[i],
      canonicalPath,
      content: originalContent,
    });
  }

  // Treat duplicate paths as a content-aware integrity decision. Identical
  // bytes are safely deduplicated; conflicting bytes fail every copy.
  const candidatesByCollisionKey = new Map<string, ValidCandidate[]>();
  for (const candidate of validCandidates) {
    const key = getCollisionKey(candidate.canonicalPath);
    const group = candidatesByCollisionKey.get(key) || [];
    group.push(candidate);
    candidatesByCollisionKey.set(key, group);
  }

  const recordsToRemove = new Set<ExportedFileRecord>();
  for (const candidates of candidatesByCollisionKey.values()) {
    if (candidates.length < 2) {
      continue;
    }

    const firstContent = candidates[0].content;
    const identical =
      firstContent !== undefined &&
      candidates.every((candidate) =>
        candidate.record.status === 'success' &&
        candidate.content !== undefined &&
        fileDataEquals(firstContent, candidate.content),
      );

    if (identical) {
      for (const duplicate of candidates.slice(1)) {
        recordsToRemove.add(duplicate.record);
        if (duplicate.canonicalPath !== candidates[0].canonicalPath) {
          filesMap.delete(duplicate.canonicalPath);
        }
      }
      continue;
    }

    const paths = candidates.map((candidate) => candidate.rawPath).join(', ');
    for (const candidate of candidates) {
      candidate.record.status = 'failed';
      candidate.record.error = `Duplicate path collision with conflicting content: ${paths}`;
    }
    for (const candidate of candidates) {
      filesMap.delete(candidate.canonicalPath);
    }
  }

  if (recordsToRemove.size > 0) {
    fileRecords.splice(
      0,
      fileRecords.length,
      ...fileRecords.filter((record) => !recordsToRemove.has(record)),
    );
  }

  // ==========================================
  // Phase 2: SHA-256 Hashing & Size Calculation
  // ==========================================
  const successfulRecords = fileRecords.filter((r) => r.status === 'success');
  const totalHashing = successfulRecords.length;

  for (let i = 0; i < successfulRecords.length; i++) {
    throwIfCancelled();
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
  throwIfCancelled();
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
  throwIfCancelled();
  onProgress?.({
    phase: 'generating-setup',
    current: 0,
    total: 1,
  });

  const detectedEnvVars = extractEnvVars(filesMap);

  const helperDir = findAvailableHelperDirectory([
    ...project.files.keys(),
    ...fileRecords.map((record) => record.path),
  ]);

  const setupFiles = generateSetupFiles(
    manifest,
    detectedEnvVars,
    helperDir,
    detectPackageSetup(filesMap),
  );

  const generatedFiles = new Map<string, string>();
  if (!filesMap.has('.env.example')) {
    generatedFiles.set('.env.example', setupFiles.envExample);
  }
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
  throwIfCancelled();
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
    helperDirectory: helperDir,
  };
}
