/**
 * Monaco editor bulk model extractor for Base44 applications.
 * Designed to be executed in the MAIN world via chrome.scripting.executeScript.
 * Must be completely self-contained.
 */

export interface ExtractedMonacoFile {
  path: string;
  content: string;
  language: string;
  lineCount?: number;
  size?: number;
}

export interface ExtractedAllMonacoResult {
  files: ExtractedMonacoFile[];
  count: number;
  error?: string;
}

export function extractAllMonacoFiles(): ExtractedAllMonacoResult {
  const result: ExtractedAllMonacoResult = {
    files: [],
    count: 0,
  };

  if (typeof window === 'undefined') {
    result.error = 'Window context not available.';
    return result;
  }

  function normalizePath(rawPath: string): string {
    let p = rawPath.replace(/\\/g, '/').trim();
    p = p.replace(/^(?:file|inmemory):\/\//, '');
    while (p.startsWith('/')) {
      p = p.slice(1);
    }
    p = p.replace(/^user-app\/[^/]+\/editors\/[^/]+\//, '');
    p = p.replace(/^user-app\/[^/]+\//, '');
    return p;
  }

  function isInternalOrExcluded(path: string): boolean {
    const lower = path.toLowerCase();
    // Exclude internal monaco schemas, typescript lib definitions, etc.
    return (
      lower.startsWith('node_modules/') ||
      lower.startsWith('@types/') ||
      lower.startsWith('vscode/') ||
      lower.startsWith('internal/') ||
      lower.includes('typescript/lib/lib.') ||
      (lower.endsWith('.d.ts') && lower.includes('lib.'))
    );
  }

  const win = window as unknown as Record<string, unknown>;
  const monaco = win['monaco'] as {
    editor?: {
      getModels?: () => Array<{
        uri?: { toString: () => string; path?: string };
        getValue?: () => string;
        getLanguageId?: () => string;
        getModeId?: () => string;
        getLineCount?: () => number;
      }>;
    };
  } | undefined;

  if (!monaco?.editor?.getModels) {
    result.error = 'Monaco editor instance not found on window.';
    return result;
  }

  try {
    const models = monaco.editor.getModels();
    const seenPaths = new Set<string>();

    for (const model of models) {
      const uriStr = model.uri ? model.uri.toString() : '';
      const uriPath = model.uri?.path || uriStr;
      const normalized = normalizePath(uriPath);

      if (!normalized || isInternalOrExcluded(normalized) || seenPaths.has(normalized)) {
        continue;
      }

      seenPaths.add(normalized);
      const content = typeof model.getValue === 'function' ? model.getValue() : '';
      const language =
        (typeof model.getLanguageId === 'function' && model.getLanguageId()) ||
        (typeof model.getModeId === 'function' && model.getModeId()) ||
        'plaintext';
      const lineCount = typeof model.getLineCount === 'function' ? model.getLineCount() : undefined;

      result.files.push({
        path: normalized,
        content,
        language,
        lineCount,
        size: content.length,
      });
    }

    result.count = result.files.length;
    return result;
  } catch (err) {
    result.error = err instanceof Error ? err.message : String(err);
    return result;
  }
}
