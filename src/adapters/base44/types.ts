import type { ExtractionMethod } from '../types';

/**
 * Base44 extraction method aliases / specializations.
 */
export type Base44ExtractionMethod = ExtractionMethod;

/**
 * Base44 raw file/directory tree node shape.
 */
export interface Base44FileNode {
  id: string;
  name: string;
  path: string;
  type: 'file' | 'directory';
  content?: string;
  size?: number;
  isDir?: boolean;
  children?: Base44FileNode[];
  updatedAt?: string;
}

/**
 * Base44 application metadata or project state response shape.
 */
export interface Base44ProjectResponse {
  id?: string;
  appId?: string;
  name?: string;
  slug?: string;
  description?: string;
  files?: Base44FileNode[];
  createdAt?: string;
  updatedAt?: string;
  entities?: Record<string, unknown>[];
  functions?: Record<string, unknown>[];
}

/**
 * Base44 entity definition (B44-002).
 */
export interface Base44EntityDefinition {
  name: string;
  schema: Record<string, unknown>;
  permissions?: Record<string, unknown>;
}

/**
 * Base44 probe diagnostic result.
 */
export interface Base44ProbeResult {
  probeName: string;
  success: boolean;
  timestamp: string;
  data?: unknown;
  error?: string;
}
