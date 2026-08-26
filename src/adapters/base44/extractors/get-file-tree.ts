/**
 * File tree discovery extractor for Base44 applications.
 * Designed to be executed in the MAIN world via chrome.scripting.executeScript.
 * Must be completely self-contained.
 */

export interface ExtractedTreeNode {
  id: string;
  path: string;
  type: 'file' | 'directory';
  name: string;
  size?: number;
}

export interface ExtractedFileTreeResult {
  method: string;
  files: ExtractedTreeNode[];
  error?: string;
}

export function extractFileTree(): ExtractedFileTreeResult {
  const filesMap = new Map<string, ExtractedTreeNode>();
  let usedMethod = 'none';

  function normalizePath(rawPath: string): string {
    let p = rawPath.replace(/\\/g, '/').trim();
    p = p.replace(/^(?:file|inmemory):\/\//, '');
    while (p.startsWith('/')) {
      p = p.slice(1);
    }
    return p;
  }

  function looksLikeFilePath(str: string): boolean {
    if (typeof str !== 'string' || str.length < 2 || str.length > 300) {
      return false;
    }
    if (str.includes('\n') || str.includes('\r') || str.includes('<') || str.includes('>')) {
      return false;
    }
    const fileExtRegex = /\.(?:tsx?|jsx?|jsonc?|css|scss|sass|less|html?|svg|png|jpe?g|gif|webp|ico|md|mdx|ya?ml|env(?:\.[a-zA-Z0-9_-]+)?|gitignore|npmrc|txt|lock|prisma|graphql|gql)$/i;
    const commonSpecialFiles = /^(?:package\.json|tsconfig\.json|vite\.config\.[a-z]+|tailwind\.config\.[a-z]+|postcss\.config\.[a-z]+|\.env.*|\.gitignore|README\.md)$/i;
    const normalized = normalizePath(str);
    const basename = normalized.split('/').pop() || '';
    return fileExtRegex.test(basename) || commonSpecialFiles.test(basename) || (normalized.includes('/') && normalized.includes('.'));
  }

  function addFilePath(rawPath: string, size?: number): void {
    const normalized = normalizePath(rawPath);
    if (!normalized || !looksLikeFilePath(normalized)) {
      return;
    }
    // Skip node_modules or .git or internal monaco/typescript paths
    if (
      normalized.startsWith('node_modules/') ||
      normalized.startsWith('.git/') ||
      normalized.startsWith('vscode/') ||
      normalized.startsWith('@types/')
    ) {
      return;
    }
    if (!filesMap.has(normalized)) {
      const name = normalized.split('/').pop() || normalized;
      filesMap.set(normalized, {
        id: normalized,
        path: normalized,
        type: 'file',
        name,
        size,
      });
    }
  }

  try {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return { method: 'none', files: [] };
    }

    const win = window as unknown as Record<string, unknown>;

    // Strategy 1: Check Global State Objects (__BASE44__, base44, __NEXT_DATA__)
    const b44 = (win['__BASE44__'] || win['base44']) as Record<string, unknown> | undefined;
    if (b44 && typeof b44 === 'object') {
      const candidates = [b44.files, b44.fileTree, b44.tree, (b44.project as Record<string, unknown>)?.files];
      for (const cand of candidates) {
        if (Array.isArray(cand)) {
          for (const item of cand) {
            if (typeof item === 'string') {
              addFilePath(item);
            } else if (item && typeof item === 'object') {
              const obj = item as Record<string, unknown>;
              const p = obj.path || obj.filePath || obj.filename || obj.name;
              if (typeof p === 'string') {
                addFilePath(p, typeof obj.size === 'number' ? obj.size : undefined);
              }
            }
          }
        }
      }
      if (filesMap.size > 0) {
        usedMethod = 'global-base44-state';
      }
    }

    // Strategy 2: React Fiber & TanStack Query cache inspection
    if (filesMap.size === 0) {
      const candidateRoots: HTMLElement[] = [
        document.getElementById('root'),
        document.getElementById('app'),
        document.getElementById('__next'),
        document.body,
      ].filter((el): el is HTMLElement => el !== null);

      const visited = new WeakSet<object>();

      function traverseData(data: unknown, depth = 0): void {
        if (depth > 9 || data === null || typeof data !== 'object') {
          return;
        }
        if (visited.has(data)) {
          return;
        }
        visited.add(data);

        // Check TanStack / React Query client
        const obj = data as Record<string, unknown>;
        if (obj.queryCache && typeof (obj.queryCache as Record<string, unknown>).getAll === 'function') {
          try {
            const queries = (obj.queryCache as { getAll: () => Array<{ state?: { data?: unknown } }> }).getAll();
            for (const q of queries) {
              if (q.state?.data) {
                traverseData(q.state.data, depth + 1);
              }
            }
          } catch {
            // Ignore query cache error
          }
        }

        if (Array.isArray(data)) {
          for (const item of data) {
            if (typeof item === 'string' && looksLikeFilePath(item)) {
              addFilePath(item);
            } else if (typeof item === 'object' && item !== null) {
              traverseData(item, depth + 1);
            }
          }
          return;
        }

        for (const [key, val] of Object.entries(obj)) {
          if (typeof val === 'string') {
            if (
              (key.toLowerCase().includes('path') ||
                key.toLowerCase().includes('file') ||
                key.toLowerCase().includes('name')) &&
              looksLikeFilePath(val)
            ) {
              addFilePath(val);
            }
          } else if (typeof val === 'object' && val !== null) {
            if (
              key === 'files' ||
              key === 'fileTree' ||
              key === 'nodes' ||
              key === 'children' ||
              key === 'tree' ||
              key === 'state' ||
              key === 'queries' ||
              key === 'queriesMap' ||
              key === 'data' ||
              key === 'memoizedProps' ||
              key === 'memoizedState' ||
              depth < 3
            ) {
              traverseData(val, depth + 1);
            }
          }
        }
      }

      for (const rootEl of candidateRoots) {
        const fiberKey = Object.keys(rootEl).find(
          (k) =>
            k.startsWith('__reactFiber$') ||
            k.startsWith('__reactContainer$') ||
            k.startsWith('__reactInternalInstance$')
        );

        if (fiberKey) {
          const fiberRoot = (rootEl as unknown as Record<string, unknown>)[fiberKey];
          try {
            traverseData(fiberRoot, 0);
          } catch {
            // Ignore fiber traversal errors
          }
        }
      }

      if (filesMap.size > 0) {
        usedMethod = 'react-fiber-state';
      }
    }

    // Strategy 3: Monaco Editor Models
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
        for (const model of models) {
          const uriPath = model.uri?.path || model.uri?.toString() || '';
          if (uriPath && looksLikeFilePath(uriPath)) {
            addFilePath(uriPath);
          }
        }
        if (filesMap.size > 0 && usedMethod === 'none') {
          usedMethod = 'monaco-models';
        }
      } catch {
        // Ignore Monaco extraction error
      }
    }

    // Strategy 4: DOM Elements with data-path, role=treeitem, etc.
    if (filesMap.size === 0) {
      const dataElements = document.querySelectorAll(
        '[data-path], [data-filepath], [data-filename], [data-file]'
      );
      dataElements.forEach((el) => {
        const p =
          el.getAttribute('data-path') ||
          el.getAttribute('data-filepath') ||
          el.getAttribute('data-filename') ||
          el.getAttribute('data-file');
        if (p && looksLikeFilePath(p)) {
          addFilePath(p);
        }
      });

      const treeItems = document.querySelectorAll(
        '[role="treeitem"], .tree-item, .file-tree-node, [class*="fileTree" i], [class*="file-item" i]'
      );
      treeItems.forEach((el) => {
        const text = el.textContent?.trim();
        if (text && looksLikeFilePath(text)) {
          addFilePath(text);
        }
      });

      if (filesMap.size > 0) {
        usedMethod = 'dom-tree';
      }
    }

    const files = Array.from(filesMap.values()).sort((a, b) => a.path.localeCompare(b.path));
    return {
      method: usedMethod,
      files,
    };
  } catch (err) {
    return {
      method: usedMethod,
      files: Array.from(filesMap.values()),
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
