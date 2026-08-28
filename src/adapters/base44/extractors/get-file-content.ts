/**
 * Single file content extractor for Base44 applications.
 * Designed to be executed in the MAIN world via chrome.scripting.executeScript.
 * Must be completely self-contained.
 */

export interface ExtractedFileContentResult {
  path: string;
  content: string | Uint8Array | null;
  method: string;
  error?: string;
}

export async function extractFileContent(
  filePath: string,
  fileType: 'text' | 'binary' = 'text',
): Promise<ExtractedFileContentResult> {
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
    s = s.replace(/^user-app\/[^/]+\/editors\/[^/]+\//, '');
    s = s.replace(/^user-app\/[^/]+\//, '');
    return s;
  }

  function decodeDataUrl(value: string): Uint8Array | null {
    if (!value.startsWith('data:') || !value.includes(',')) {
      return null;
    }

    const [header, encoded] = value.split(',', 2);
    if (!header.toLowerCase().includes(';base64')) {
      return null;
    }

    try {
      const decoded = atob(encoded);
      const bytes = new Uint8Array(decoded.length);
      for (let i = 0; i < decoded.length; i += 1) {
        bytes[i] = decoded.charCodeAt(i);
      }
      return bytes;
    } catch {
      return null;
    }
  }

  function toFileData(value: unknown): string | Uint8Array | null {
    if (typeof value === 'string') {
      if (fileType === 'text') {
        return value;
      }
      return decodeDataUrl(value);
    }

    if (value instanceof Uint8Array) {
      return new Uint8Array(value);
    }

    if (value instanceof ArrayBuffer) {
      return new Uint8Array(value);
    }

    if (Array.isArray(value) && value.every((item) => Number.isInteger(item) && item >= 0 && item <= 255)) {
      return Uint8Array.from(value);
    }

    if (value && typeof value === 'object') {
      const obj = value as Record<string, unknown>;
      if (typeof obj.base64 === 'string') {
        return decodeDataUrl(`data:application/octet-stream;base64,${obj.base64}`);
      }
      if (obj.bytes !== undefined) {
        return toFileData(obj.bytes);
      }
      if (obj.data !== undefined) {
        return toFileData(obj.data);
      }
      if (obj.content !== undefined) {
        return toFileData(obj.content);
      }
    }

    return null;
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
          const data = toFileData(model.getValue());
          if (data === null) {
            continue;
          }
          return {
            path: filePath,
            content: data,
            method: 'monaco-model-exact',
          };
        }
      }

      // Second pass: model path ends with target path or vice versa
      const suffixMatches = models.filter((model) => {
        const modelPath = normalize(model.uri?.path || model.uri?.toString() || '');
        return (
          (modelPath.endsWith('/' + targetPath) ||
            targetPath.endsWith('/' + modelPath) ||
            modelPath === targetName) &&
          typeof model.getValue === 'function'
        );
      });

      if (suffixMatches.length > 1) {
        return {
          path: filePath,
          content: null,
          method: 'ambiguous-monaco-model',
          error: `Multiple Monaco models match file "${filePath}".`,
        };
      }

      for (const model of suffixMatches) {
        const data = toFileData(model.getValue?.());
        if (data !== null) {
          return {
            path: filePath,
            content: data,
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
      const getItems = (list: unknown): unknown[] => {
        if (Array.isArray(list)) {
          return list;
        }
        if (!list || typeof list !== 'object') {
          return [];
        }

        const obj = list as Record<string, unknown>;
        if (typeof obj.path === 'string' || typeof obj.filePath === 'string') {
          return [obj];
        }

        return Object.entries(obj).map(([path, item]) => {
          if (item && typeof item === 'object') {
            return { ...(item as Record<string, unknown>), path };
          }
          return { path, content: item };
        });
      };

      for (const list of candidateLists) {
        for (const item of getItems(list)) {
          if (item && typeof item === 'object') {
            const obj = item as Record<string, unknown>;
              const p = normalize(String(obj.path || obj.filePath || obj.filename || ''));
              if (p === targetPath || p.endsWith('/' + targetPath)) {
                const data = toFileData(obj.content ?? obj.data ?? obj.bytes);
                if (data === null) {
                  continue;
                }
                return {
                  path: filePath,
                  content: data,
                  method: 'global-state-content',
                };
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
        const activePath =
          activeTab?.getAttribute('data-path') ||
          activeTab?.getAttribute('data-filepath') ||
          tabText;
        const activePathMatches =
          normalize(activePath) === targetPath ||
          (!targetPath.includes('/') && tabText === targetName);
        if (fileType === 'text' && activePathMatches) {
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

  // 4. Best-effort click-through for files not yet hydrated into the editor.
  if (typeof document !== 'undefined') {
    try {
      const candidates = Array.from(
        document.querySelectorAll<HTMLElement>(
          '[data-path], [data-filepath], [data-filename], [data-file], [role="treeitem"], .tree-item, .file-tree-node',
        ),
      );
      const pathMatch = candidates.find((element) => {
        if (element.getAttribute('role') === 'tab') {
          return false;
        }
        const candidatePath =
          element.getAttribute('data-path') ||
          element.getAttribute('data-filepath') ||
          element.getAttribute('data-filename') ||
          element.getAttribute('data-file');
        return candidatePath !== null && normalize(candidatePath) === targetPath;
      });

      const treeItems = candidates.filter((element) => element.getAttribute('role') === 'treeitem');
      const pathByLevel: string[] = [];
      const treePathMatch = treeItems.find((element) => {
        const text = element.textContent?.trim().replace(/\s+/g, ' ') || '';
        const levelValue = Number(element.getAttribute('aria-level'));
        const level = Number.isInteger(levelValue) && levelValue > 0 ? levelValue : 1;
        const isDirectory = element.getAttribute('aria-expanded') !== null;
        if (isDirectory) {
          pathByLevel[level - 1] = text;
          pathByLevel.length = level;
          return false;
        }
        const treePath = normalize([...pathByLevel.slice(0, Math.max(0, level - 1)), text].join('/'));
        return treePath === targetPath;
      });

      const textMatches = candidates.filter((element) => {
        const text = element.textContent?.trim() || '';
        return text === targetName || text === targetPath;
      });
      if (!pathMatch && !treePathMatch && textMatches.length > 1) {
        return {
          path: filePath,
          content: null,
          method: 'ambiguous-dom-file',
          error: `Multiple DOM file items match file "${filePath}".`,
        };
      }
      const textFallback = !targetPath.includes('/') && textMatches.length === 1
        ? textMatches[0]
        : undefined;
      const fileElement = pathMatch || treePathMatch || textFallback;

      if (fileElement && fileElement.getAttribute('aria-expanded') === null) {
        if (fileType === 'binary') {
          const rawAssetUrl =
            fileElement.getAttribute('data-url') ||
            fileElement.getAttribute('data-src') ||
            fileElement.getAttribute('href') ||
            fileElement.getAttribute('src');
          if (rawAssetUrl) {
            const assetUrl = new URL(rawAssetUrl, window.location.href);
            if (assetUrl.origin === window.location.origin) {
              const response = await fetch(assetUrl.href, { credentials: 'include' });
              if (response.ok) {
                return {
                  path: filePath,
                  content: new Uint8Array(await response.arrayBuffer()),
                  method: 'dom-asset-fetch',
                };
              }
            }
          }
        }

        for (let attempt = 0; attempt < 10; attempt += 1) {
          fileElement.click();
          await new Promise<void>((resolve) => window.setTimeout(resolve, 100));

          const postClickMonaco = win['monaco'] as {
            editor?: {
              getModels?: () => Array<{
                uri?: { toString: () => string; path?: string };
                getValue?: () => string;
              }>;
            };
          } | undefined;

          const postClickModels = postClickMonaco?.editor?.getModels?.() || [];
          const matchingModels = postClickModels.filter((model) => {
            const modelPath = normalize(model.uri?.path || model.uri?.toString() || '');
            return (
              (modelPath === targetPath ||
                modelPath.endsWith('/' + targetPath) ||
                targetPath.endsWith('/' + modelPath)) &&
              typeof model.getValue === 'function'
            );
          });

          if (matchingModels.length === 1) {
            const data = toFileData(matchingModels[0].getValue?.());
            if (data !== null) {
              return {
                path: filePath,
                content: data,
                method: 'dom-click-monaco',
              };
            }
          }

          const activeTab =
            document.querySelector('[role="tab"][aria-selected="true"]') ||
            document.querySelector('.monaco-editor .tab[aria-selected="true"]');
          const activePath = normalize(
            activeTab?.getAttribute('data-path') ||
              activeTab?.getAttribute('data-filepath') ||
              activeTab?.textContent ||
              '',
          );
          const activePathMatches =
            activePath === targetPath ||
            (!targetPath.includes('/') && activePath === targetName);
          const postClickContent = document.querySelector('.cm-content')?.textContent;
          if (fileType === 'text' && activePathMatches && postClickContent !== undefined && postClickContent !== null) {
            return {
              path: filePath,
              content: postClickContent,
              method: 'dom-click-codemirror',
            };
          }
        }
      }
    } catch {
      // Ignore DOM hydration failures and report the file as unavailable.
    }
  }

  return {
    path: filePath,
    content: null,
    method: 'not-found',
    error: `File content for "${filePath}" could not be retrieved from Monaco models or state.`,
  };
}
