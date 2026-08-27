/**
 * Core Platform Adapter type definitions and interfaces for LoExporter.
 * Defines the contract that all platform adapters (Base44, Lovable, etc.) must implement.
 */

// Extraction method tracking
export type ExtractionMethod = 'project-state' | 'application-request' | 'editor-model' | 'dom-traversal';

// File lifecycle
export type FileStatus = 'pending' | 'reading' | 'success' | 'failed' | 'skipped';

// Browser context passed to adapters
export interface BrowserContext {
  tabId: number;
  url: string;
  frameId?: number;
}

// Project metadata
export interface ProjectMetadata {
  platform: string;
  projectId?: string;
  projectName: string;
  projectSlug?: string;
  /** Public Base44 app origin used by the local Vite proxy, never a token. */
  appBaseUrl?: string;
  sourceUrl: string;
  exportedAt: string;
}

// Single project file
export interface ProjectFile {
  id: string;
  path: string;
  type: 'text' | 'binary' | 'unknown';
  size?: number;
  metadata?: Record<string, unknown>;
}

// Retrieved file content
export interface FileContent {
  path: string;
  data: string | Uint8Array;
  type: 'text' | 'binary';
}

// Validation result
export interface ValidationResult {
  valid: boolean;
  warnings: string[];
  errors: string[];
}

// Export record for manifest
export interface ExportedFileRecord {
  path: string;
  type: 'text' | 'binary' | 'unknown';
  status: FileStatus;
  size?: number;
  sha256?: string;
  error?: string;
}

// Normalized project (platform-agnostic)
export interface NormalizedProject {
  metadata: ProjectMetadata;
  files: Map<string, FileContent>;
  /** All successful reads, including repeated discovery records. */
  fileContents?: FileContent[];
  results: ExportedFileRecord[];
}

// Platform adapter interface
export interface PlatformAdapter {
  readonly id: string;
  detect(context: BrowserContext): Promise<boolean>;
  getProjectMetadata(context: BrowserContext): Promise<ProjectMetadata>;
  discoverFiles(context: BrowserContext): Promise<ProjectFile[]>;
  readFile(context: BrowserContext, file: ProjectFile): Promise<FileContent>;
  validateProject(project: NormalizedProject): Promise<ValidationResult>;
}
