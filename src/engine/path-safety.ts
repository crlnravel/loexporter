/**
 * Path Safety utilities for LoExporter.
 * Ensures all file paths in exported projects are sanitized, normalized,
 * and protected against directory traversal and dangerous file names.
 */

/**
 * Normalizes a file path: converts backslashes to forward slashes,
 * collapses repeated slashes, removes safe '.' segments, and preserves
 * leading slashes so absolute paths remain rejectable by validatePath().
 */
export function normalizePath(rawPath: string): string {
  if (!rawPath || typeof rawPath !== 'string') {
    return '';
  }

  const normalizedSeparators = rawPath.replace(/\\/g, '/').replace(/\/+/g, '/');
  const isAbsolute = normalizedSeparators.startsWith('/');
  const segments = normalizedSeparators.split('/');
  const cleanSegments = segments.filter((segment) => segment !== '' && segment !== '.');

  if (isAbsolute) {
    return cleanSegments.length > 0 ? `/${cleanSegments.join('/')}` : '/';
  }

  return cleanSegments.join('/');
}

function hasWindowsIllegalSegment(normalizedPath: string): boolean {
  if (normalizedPath.length > 260) {
    return true;
  }

  const reservedDevice = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i;
  return normalizedPath.split('/').some((segment) =>
    /[<>:"|?*]/.test(segment) ||
    /[ .]$/.test(segment) ||
    reservedDevice.test(segment),
  );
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

  if (hasWindowsIllegalSegment(normalizedPath)) {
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

  if (isUnsafePath(normalized)) {
    if (normalized.split('/').includes('..')) {
      return { valid: false, normalizedPath: normalized, error: 'Path contains directory traversal sequence (..)' };
    }
    if (normalized.length > 260) {
      return { valid: false, normalizedPath: normalized, error: 'Path exceeds the 260-character Windows path limit' };
    }
    if (/[<>:"|?*]/.test(normalized)) {
      return { valid: false, normalizedPath: normalized, error: 'Path contains characters invalid on Windows' };
    }
    if (normalized.split('/').some((segment) => /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i.test(segment))) {
      return { valid: false, normalizedPath: normalized, error: 'Path contains a reserved Windows device name' };
    }
    if (normalized.split('/').some((segment) => /[ .]$/.test(segment))) {
      return { valid: false, normalizedPath: normalized, error: 'Path contains a segment ending in a space or period' };
    }
    return { valid: false, normalizedPath: normalized, error: 'Path is unsafe or invalid' };
  }

  return { valid: true, normalizedPath: normalized };
}

/**
 * Given an array of paths, finds duplicate canonical paths.
 * Returns a Map<string, string[]> keyed by a filesystem collision key, with
 * each value containing the original paths that collide.
 */
export function findDuplicatePaths(paths: string[]): Map<string, string[]> {
  const grouped = new Map<string, string[]>();

  for (const path of paths) {
    const canonical = getCollisionKey(normalizePath(path));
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

/**
 * Produces the filesystem collision key used for duplicate detection. ZIP
 * paths are case-sensitive, but common extraction targets on Windows and
 * macOS are not, and macOS also normalizes Unicode filenames.
 */
export function getCollisionKey(normalizedPath: string): string {
  return normalizedPath.normalize('NFC').toLocaleLowerCase('en-US');
}
