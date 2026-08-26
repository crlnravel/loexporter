/**
 * Tree Probe for Base44 Discovery Spike.
 * Designed to be executed in the MAIN world via chrome.scripting.executeScript.
 * Inspects global state, React fiber trees, and DOM structures for project file hierarchy.
 */

export interface TreeProbeResult {
  timestamp: string;
  globals: {
    hasBase44Global: boolean;
    hasNextData: boolean;
    hasReactDevtools: boolean;
    matchedGlobalKeys: string[];
    base44DataSummary?: unknown;
  };
  fiber: {
    found: boolean;
    rootKey?: string;
    discoveredFilePaths: string[];
    candidateObjectsCount: number;
  };
  dom: {
    candidateFilePaths: string[];
    treeElementsCount: number;
    dataAttributePaths: string[];
  };
}

/**
 * Self-contained tree probe function.
 */
export function probeTree(): TreeProbeResult {
  const result: TreeProbeResult = {
    timestamp: new Date().toISOString(),
    globals: {
      hasBase44Global: false,
      hasNextData: false,
      hasReactDevtools: false,
      matchedGlobalKeys: [],
    },
    fiber: {
      found: false,
      discoveredFilePaths: [],
      candidateObjectsCount: 0,
    },
    dom: {
      candidateFilePaths: [],
      treeElementsCount: 0,
      dataAttributePaths: [],
    },
  };

  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return result;
  }

  // 1. Inspect window globals
  const win = window as unknown as Record<string, unknown>;
  const interestingKeys = [
    '__BASE44__',
    'base44',
    '__NEXT_DATA__',
    '__REACT_DEVTOOLS_GLOBAL_HOOK__',
    '__INITIAL_STATE__',
    '__PRELOADED_STATE__',
    '__APOLLO_STATE__',
    'store',
    'appState',
  ];

  for (const key of Object.getOwnPropertyNames(win)) {
    if (
      key.toLowerCase().includes('base44') ||
      key.toLowerCase().includes('project') ||
      key.toLowerCase().includes('file') ||
      interestingKeys.includes(key)
    ) {
      result.globals.matchedGlobalKeys.push(key);
    }
  }

  if (win['__BASE44__'] || win['base44']) {
    result.globals.hasBase44Global = true;
    try {
      result.globals.base44DataSummary = JSON.parse(
        JSON.stringify(win['__BASE44__'] || win['base44'])
      );
    } catch {
      result.globals.base44DataSummary = 'unserializable';
    }
  }

  if (win['__NEXT_DATA__']) {
    result.globals.hasNextData = true;
  }
  if (win['__REACT_DEVTOOLS_GLOBAL_HOOK__']) {
    result.globals.hasReactDevtools = true;
  }

  // 2. Inspect React Fiber Root
  const candidateRoots: Element[] = [
    document.getElementById('root'),
    document.getElementById('app'),
    document.getElementById('__next'),
    document.querySelector('#__next'),
    document.body,
  ].filter((el): el is Element => el !== null);

  const discoveredPaths = new Set<string>();
  const visitedObjects = new WeakSet<object>();
  let candidateObjectsCount = 0;

  function looksLikeFilePath(str: string): boolean {
    if (typeof str !== 'string' || str.length < 3 || str.length > 250) {
      return false;
    }
    // Match extensions like .ts, .tsx, .js, .jsx, .json, .css, .html, etc.
    const fileExtRegex = /\.(tsx?|jsx?|jsonc?|css|scss|html?|svg|png|md|ya?ml|env)$/i;
    return fileExtRegex.test(str) || (str.includes('/') && str.includes('.'));
  }

  function traverseFiberData(data: unknown, depth = 0): void {
    if (depth > 8 || data === null || typeof data !== 'object') {
      return;
    }
    if (visitedObjects.has(data)) {
      return;
    }
    visitedObjects.add(data);
    candidateObjectsCount++;

    if (Array.isArray(data)) {
      for (const item of data) {
        if (typeof item === 'string' && looksLikeFilePath(item)) {
          discoveredPaths.add(item);
        } else if (typeof item === 'object' && item !== null) {
          traverseFiberData(item, depth + 1);
        }
      }
      return;
    }

    const obj = data as Record<string, unknown>;
    for (const [key, val] of Object.entries(obj)) {
      if (typeof val === 'string' && (key.toLowerCase().includes('path') || looksLikeFilePath(val))) {
        if (looksLikeFilePath(val)) {
          discoveredPaths.add(val);
        }
      } else if (typeof val === 'object' && val !== null) {
        // Recurse on file-like, tree-like, or state-like properties
        if (
          key === 'files' ||
          key === 'tree' ||
          key === 'nodes' ||
          key === 'children' ||
          key === 'file' ||
          key === 'memoizedProps' ||
          key === 'memoizedState' ||
          key === 'stateNode' ||
          depth < 3
        ) {
          traverseFiberData(val, depth + 1);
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
      result.fiber.found = true;
      result.fiber.rootKey = fiberKey;
      const fiberRoot = (rootEl as unknown as Record<string, unknown>)[fiberKey];
      try {
        traverseFiberData(fiberRoot, 0);
      } catch {
        // Ignore traversal errors
      }
    }
  }

  result.fiber.candidateObjectsCount = candidateObjectsCount;
  result.fiber.discoveredFilePaths = Array.from(discoveredPaths).slice(0, 100);

  // 3. Scan DOM Elements for file paths & tree items
  const domPaths = new Set<string>();
  const dataAttrPaths = new Set<string>();

  // Check data attributes
  const dataElements = document.querySelectorAll(
    '[data-path], [data-filepath], [data-filename], [data-file], [data-node-id]'
  );
  dataElements.forEach((el) => {
    const attrPath =
      el.getAttribute('data-path') ||
      el.getAttribute('data-filepath') ||
      el.getAttribute('data-filename') ||
      el.getAttribute('data-file');
    if (attrPath && looksLikeFilePath(attrPath)) {
      dataAttrPaths.add(attrPath);
    }
  });

  // Check file tree items
  const treeItemElements = document.querySelectorAll(
    '[role="treeitem"], .tree-item, .file-tree-node, [class*="fileTree" i], [class*="file-item" i]'
  );
  result.dom.treeElementsCount = treeItemElements.length;

  treeItemElements.forEach((el) => {
    const text = el.textContent?.trim();
    if (text && looksLikeFilePath(text)) {
      domPaths.add(text);
    }
  });

  // Check general elements with file-like text
  const generalElements = document.querySelectorAll('span, div, p, a');
  for (let i = 0; i < Math.min(generalElements.length, 500); i++) {
    const text = generalElements[i].textContent?.trim();
    if (text && looksLikeFilePath(text) && !text.includes('\n') && text.length < 100) {
      domPaths.add(text);
    }
  }

  result.dom.candidateFilePaths = Array.from(domPaths).slice(0, 100);
  result.dom.dataAttributePaths = Array.from(dataAttrPaths).slice(0, 100);

  return result;
}
