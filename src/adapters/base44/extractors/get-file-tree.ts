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
  duplicatePaths?: string[];
  error?: string;
}

export function extractFileTree(): ExtractedFileTreeResult {
  const filesMap = new Map<string, ExtractedTreeNode>();
  const duplicatePaths: string[] = [];
  const pathSources = new Map<string, string>();
  let discoverySource = 'unknown';
  let usedMethod = 'none';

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

  function looksLikeFilePath(str: string): boolean {
    if (typeof str !== 'string' || str.length < 2 || str.length > 300) {
      return false;
    }
    if (str.includes('\n') || str.includes('\r') || str.includes('<') || str.includes('>')) {
      return false;
    }
    const fileExtRegex = /\.(?:tsx?|jsx?|jsonc?|css|scss|sass|less|html?|svg|png|jpe?g|gif|webp|ico|md|mdx|ya?ml|env(?:\.[a-zA-Z0-9_-]+)?|gitignore|npmrc|txt|lock|prisma|graphql|gql|woff2?|ttf|otf|eot|pdf|mp3|mp4|wav|ogg|webm|mov|avi|bin)$/i;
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
    const firstSource = pathSources.get(normalized);
    if (firstSource) {
      if (firstSource === discoverySource) {
        duplicatePaths.push(normalized);
      }
      return;
    }

    const name = normalized.split('/').pop() || normalized;
    pathSources.set(normalized, discoverySource);
    filesMap.set(normalized, {
      id: normalized,
      path: normalized,
      type: 'file',
      name,
      size,
    });
  }

  const visitedTreeNodes = new WeakSet<object>();

  function visitTreeNode(value: unknown, parentPath = '', depth = 0): void {
    if (depth > 32 || value === null || value === undefined) {
      return;
    }

    if (typeof value === 'string') {
      const normalized = normalizePath(value);
      const path = parentPath && !normalized.includes('/')
        ? `${parentPath}/${normalized}`
        : normalized;
      addFilePath(path);
      return;
    }

    if (typeof value !== 'object') {
      return;
    }

    if (visitedTreeNodes.has(value)) {
      return;
    }
    visitedTreeNodes.add(value);

    const obj = value as Record<string, unknown>;
    const rawPath = [obj.path, obj.filePath, obj.filename, obj.name].find(
      (candidate): candidate is string => typeof candidate === 'string' && candidate.length > 0,
    );
    const normalizedRawPath = rawPath ? normalizePath(rawPath) : '';
    const children = Array.isArray(obj.children) ? obj.children : [];
    const isDirectory =
      obj.type === 'directory' ||
      obj.isDir === true ||
      obj.kind === 'directory' ||
      (children.length > 0 && !looksLikeFilePath(normalizedRawPath));
    const nodePath = normalizedRawPath && parentPath && !normalizedRawPath.includes('/')
      ? `${parentPath}/${normalizedRawPath}`
      : normalizedRawPath;

    if (!isDirectory && nodePath) {
      addFilePath(nodePath, typeof obj.size === 'number' ? obj.size : undefined);
    }

    const childParent = isDirectory ? nodePath || parentPath : parentPath;
    for (const child of children) {
      visitTreeNode(child, childParent, depth + 1);
    }
  }

  function visitTreeCandidate(candidate: unknown): void {
    if (Array.isArray(candidate)) {
      for (const item of candidate) {
        visitTreeNode(item);
      }
      return;
    }

    if (!candidate || typeof candidate !== 'object') {
      return;
    }

    const obj = candidate as Record<string, unknown>;
    const hasNodeShape =
      typeof obj.path === 'string' ||
      typeof obj.filePath === 'string' ||
      typeof obj.filename === 'string' ||
      typeof obj.name === 'string' ||
      Array.isArray(obj.children);

    if (hasNodeShape) {
      visitTreeNode(candidate);
      return;
    }

    // Some stores expose a path-keyed map rather than an array of nodes.
    for (const [key, item] of Object.entries(obj)) {
      if (looksLikeFilePath(key)) {
        if (item && typeof item === 'object') {
          visitTreeNode({ ...(item as Record<string, unknown>), path: key });
        } else {
          visitTreeNode(key);
        }
      } else {
        visitTreeNode(item);
      }
    }
  }

  try {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
        return { method: 'none', files: [], duplicatePaths };
    }

    const win = window as unknown as Record<string, unknown>;

    // Strategy 1: Check Global State Objects (__BASE44__, base44, __NEXT_DATA__)
    const b44 = (win['__BASE44__'] || win['base44']) as Record<string, unknown> | undefined;
    if (b44 && typeof b44 === 'object') {
      const candidates = [b44.files, b44.fileTree, b44.tree, (b44.project as Record<string, unknown>)?.files];
      discoverySource = 'global-base44-state';
      for (const cand of candidates) {
        visitTreeCandidate(cand);
      }
      discoverySource = 'unknown';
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

      discoverySource = 'react-fiber-state';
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
      discoverySource = 'unknown';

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
        discoverySource = 'monaco-models';
        for (const model of models) {
          const uriPath = model.uri?.path || model.uri?.toString() || '';
          if (uriPath && looksLikeFilePath(uriPath)) {
            addFilePath(uriPath);
          }
        }
        discoverySource = 'unknown';
        if (filesMap.size > 0 && usedMethod === 'none') {
          usedMethod = 'monaco-models';
        }
      } catch {
        // Ignore Monaco extraction error
      }
    }

    // Strategy 4: DOM Elements with data-path, role=treeitem, etc. This is a
    // supplement even when Monaco already exposed a few loaded models.
    const beforeDomSize = filesMap.size;
    discoverySource = 'dom-attributes';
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

    const treeItems = document.querySelectorAll<HTMLElement>(
      '[role="treeitem"], .tree-item, .file-tree-node, [class*="fileTree" i], [class*="file-item" i]'
    );
    discoverySource = 'dom-tree';
    const pathByLevel: string[] = [];
    treeItems.forEach((el) => {
      const text = el.textContent?.trim().replace(/\s+/g, ' ');
      if (!text) {
        return;
      }

      const levelValue = Number(el.getAttribute('aria-level'));
      const level = Number.isInteger(levelValue) && levelValue > 0 ? levelValue : 1;
      const isDirectory = el.getAttribute('aria-expanded') !== null;
      if (isDirectory) {
        pathByLevel[level - 1] = text;
        pathByLevel.length = level;
        return;
      }

      const parentPath = pathByLevel.slice(0, Math.max(0, level - 1));
      addFilePath([...parentPath, text].join('/'));
    });
    discoverySource = 'unknown';

    if (filesMap.size > beforeDomSize && usedMethod !== 'global-base44-state' && usedMethod !== 'react-fiber-state') {
      usedMethod = 'dom-tree';
    }

    const files = Array.from(filesMap.values()).sort((a, b) => a.path.localeCompare(b.path));
    return {
      method: usedMethod,
      files,
      duplicatePaths,
    };
  } catch (err) {
    return {
      method: usedMethod,
      files: Array.from(filesMap.values()),
      duplicatePaths,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
