/**
 * Path Safety utilities for ProjectPort.
 * Ensures all file paths in exported projects are sanitized, normalized,
 * and protected against directory traversal and dangerous file names.
 */

/**
 * Normalizes a file path: converts backslashes to forward slashes,
 * removes leading slashes, collapses repeated slashes, and removes leading './'.
 */
export function normalizePath(rawPath: string): string {
  if (!rawPath || typeof rawPath !== 'string') {
    return '';
  }

  let normalized = rawPath.replace(/\\/g, '/').replace(/\/+/g, '/').replace(/^\/+/, '');

  // Strip leading relative path prefixes './'
  while (normalized.startsWith('./')) {
    normalized = normalized.slice(2);
  }

  // Strip trailing slashes
  if (normalized.endsWith('/')) {
    normalized = normalized.slice(0, -1);
  }

  return normalized;
}

/**
 * Returns true if the path is unsafe (contains traversal sequences like '../',
 * absolute paths like '/etc' or 'C:\', or null bytes).
 */
export function isUnsafePath(normalizedPath: string): boolean {
  if (!normalizedPath || typeof normalizedPath !== 'string' || normalizedPath.trim() === '') {
    return true;
  }

  // Check for null bytes
  if (normalizedPath.includes('\0')) {
    return true;
  }

  // Check for absolute Windows drive letter (e.g., C:, D:)
  if (/^[a-zA-Z]:/.test(normalizedPath)) {
    return true;
  }

  // Check for absolute path leading slash
  if (normalizedPath.startsWith('/')) {
    return true;
  }

  // Check for path traversal segments or current directory references
  const segments = normalizedPath.split('/');
  for (const segment of segments) {
    if (segment === '..' || segment === '.') {
      return true;
    }
  }

  // Check for traversal pattern in string
  if (/(?:^|\/)\.\.(?:\/|$)/.test(normalizedPath)) {
    return true;
  }

  return false;
}

/**
 * Validates a path and returns { valid, normalizedPath, error? }.
 * Combines normalization + safety check.
 */
export function validatePath(rawPath: string): { valid: boolean; normalizedPath: string; error?: string } {
  if (!rawPath || typeof rawPath !== 'string' || rawPath.trim() === '') {
    return { valid: false, normalizedPath: '', error: 'Path is empty or invalid' };
  }

  if (rawPath.includes('\0')) {
    return { valid: false, normalizedPath: '', error: 'Path contains null bytes' };
  }

  if (/^[a-zA-Z]:/.test(rawPath)) {
    return {
      valid: false,
      normalizedPath: normalizePath(rawPath),
      error: 'Path contains an absolute Windows drive letter',
    };
  }

  const normalized = normalizePath(rawPath);

  if (!normalized) {
    return { valid: false, normalizedPath: '', error: 'Path resolved to empty string' };
  }

  if (isUnsafePath(normalized) || rawPath.includes('..')) {
    if (normalized.split('/').includes('..') || rawPath.includes('..')) {
      return { valid: false, normalizedPath: normalized, error: 'Path contains directory traversal sequence (..)' };
    }
    return { valid: false, normalizedPath: normalized, error: 'Path is unsafe or invalid' };
  }

  return { valid: true, normalizedPath: normalized };
}

/**
 * Given an array of paths, finds duplicate canonical paths.
 * Returns a Map<string, string[]> where key is the canonical path
 * and value is the list of original paths that collide.
 */
export function findDuplicatePaths(paths: string[]): Map<string, string[]> {
  const grouped = new Map<string, string[]>();

  for (const path of paths) {
    const canonical = normalizePath(path);
    const existing = grouped.get(canonical);
    if (existing) {
      existing.push(path);
    } else {
      grouped.set(canonical, [path]);
    }
  }

  const duplicates = new Map<string, string[]>();
  for (const [canonical, originalPaths] of grouped.entries()) {
    if (originalPaths.length > 1) {
      duplicates.set(canonical, originalPaths);
    }
  }

  return duplicates;
}
