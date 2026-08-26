/**
 * Single file content extractor for Base44 applications.
 * Designed to be executed in the MAIN world via chrome.scripting.executeScript.
 * Must be completely self-contained.
 */

export interface ExtractedFileContentResult {
  path: string;
  content: string | null;
  method: string;
  error?: string;
}

export function extractFileContent(filePath: string): ExtractedFileContentResult {
  if (!filePath || typeof filePath !== 'string') {
    return {
      path: filePath || '',
      content: null,
      method: 'none',
      error: 'Invalid file path provided.',
    };
  }

  function normalize(p: string): string {
    let s = p.replace(/\\/g, '/').trim();
    s = s.replace(/^(?:file|inmemory):\/\//, '');
    while (s.startsWith('/')) {
      s = s.slice(1);
    }
    return s;
  }

  const targetPath = normalize(filePath);
  const targetName = targetPath.split('/').pop() || targetPath;

  if (typeof window === 'undefined') {
    return {
      path: filePath,
      content: null,
      method: 'none',
      error: 'Window context not available.',
    };
  }

  const win = window as unknown as Record<string, unknown>;

  // 1. Check Monaco Editor Models
  const monaco = win['monaco'] as {
    editor?: {
      getModels?: () => Array<{
        uri?: { toString: () => string; path?: string };
        getValue?: () => string;
      }>;
    };
  } | undefined;

  if (monaco?.editor?.getModels) {
    try {
      const models = monaco.editor.getModels();
      // First pass: exact normalized path match
      for (const model of models) {
        const modelPath = normalize(model.uri?.path || model.uri?.toString() || '');
        if (modelPath === targetPath && typeof model.getValue === 'function') {
          return {
            path: filePath,
            content: model.getValue(),
            method: 'monaco-model-exact',
          };
        }
      }

      // Second pass: model path ends with target path or vice versa
      for (const model of models) {
        const modelPath = normalize(model.uri?.path || model.uri?.toString() || '');
        if (
          (modelPath.endsWith('/' + targetPath) ||
            targetPath.endsWith('/' + modelPath) ||
            modelPath === targetName) &&
          typeof model.getValue === 'function'
        ) {
          return {
            path: filePath,
            content: model.getValue(),
            method: 'monaco-model-suffix',
          };
        }
      }
    } catch {
      // Continue to next strategy
    }
  }

  // 2. Check React state / TanStack Query cache / Global state
  try {
    const b44 = (win['__BASE44__'] || win['base44']) as Record<string, unknown> | undefined;
    if (b44 && typeof b44 === 'object') {
      const candidateLists = [b44.files, (b44.project as Record<string, unknown>)?.files];
      for (const list of candidateLists) {
        if (Array.isArray(list)) {
          for (const item of list) {
            if (item && typeof item === 'object') {
              const obj = item as Record<string, unknown>;
              const p = normalize(String(obj.path || obj.filePath || obj.filename || ''));
              if ((p === targetPath || p.endsWith('/' + targetPath)) && typeof obj.content === 'string') {
                return {
                  path: filePath,
                  content: obj.content,
                  method: 'global-state-content',
                };
              }
            }
          }
        }
      }
    }
  } catch {
    // Continue
  }

  // 3. Fallback: Check active editor in DOM if it matches
  if (typeof document !== 'undefined') {
    try {
      const cm6 = document.querySelector('.cm-content');
      if (cm6 && cm6.textContent) {
        // If there's an active tab with matching name
        const activeTab = document.querySelector('[data-active="true"], .tab-active, [aria-selected="true"]');
        const tabText = activeTab?.textContent?.trim() || '';
        if (tabText.includes(targetName)) {
          return {
            path: filePath,
            content: cm6.textContent,
            method: 'dom-active-codemirror',
          };
        }
      }
    } catch {
      // Ignore
    }
  }

  return {
    path: filePath,
    content: null,
    method: 'not-found',
    error: `File content for "${filePath}" could not be retrieved from Monaco models or state.`,
  };
}
