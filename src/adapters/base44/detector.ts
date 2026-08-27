import type { BrowserContext } from '../types';

/**
 * Checks whether the current URL matches Base44 domain patterns.
 */
export function isBase44Url(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'app.base44.com' || parsed.hostname.endsWith('.base44.com'))
    );
  } catch {
    return false;
  }
}

function hasProjectRoute(url: string): boolean {
  try {
    return /\/(?:app|apps|project|projects)\/[^/?#]+/i.test(new URL(url).pathname);
  } catch {
    return false;
  }
}

/** Self-contained page signal probe for executeScript MAIN-world detection. */
export function probeBase44Page(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false;
  }

  const win = window as unknown as Record<string, unknown>;
  const hasGlobal = Boolean(win.__BASE44__ || win.base44);
  const hasProjectMeta = Boolean(
    document.querySelector(
      'meta[name*="project" i], meta[name*="base44" i], [data-project-id], [data-base44-project]',
    ),
  );
  const hasFileTree = Boolean(
    document.querySelector(
      '[role="tree"], [data-file-tree], [data-path], [class*="fileTree" i], [class*="file-tree" i]',
    ),
  );
  const hasEditor = Boolean(win.monaco) || document.querySelector('.cm-editor, .CodeMirror, .ace_editor') !== null;
  const hasBase44Script = Array.from(document.scripts).some((script) =>
    /base44/i.test(script.src || script.textContent || ''),
  );
  return hasGlobal || hasProjectMeta || hasFileTree || hasEditor || hasBase44Script;
}

/**
 * Checks for Base44 specific DOM markers if running in a DOM context.
 */
export function checkBase44DomMarkers(): boolean {
  if (typeof document === 'undefined') {
    return false;
  }

  // Check for Base44 specific meta tags, attributes, or root elements
  const hasBase44Meta = Boolean(
    document.querySelector('meta[name*="base44" i], meta[content*="base44" i]')
  );
  const hasBase44Element = Boolean(
    document.querySelector('[data-base44], [id*="base44" i], [class*="base44" i]')
  );
  const hasBase44Script = Array.from(document.querySelectorAll('script')).some(
    (script) =>
      script.src?.includes('base44') ||
      script.textContent?.includes('__BASE44__') ||
      script.textContent?.includes('base44')
  );

  return hasBase44Meta || hasBase44Element || hasBase44Script;
}

/**
 * Detects whether the current browser context is a Base44 project session.
 */
export async function detectBase44(context: BrowserContext): Promise<boolean> {
  if (!context.url) {
    return false;
  }

  const urlMatches = isBase44Url(context.url);
  if (!urlMatches || !hasProjectRoute(context.url)) {
    return false;
  }

  // Direct invocation is useful for DOM-based tests and page contexts.
  if (typeof document !== 'undefined') {
    return probeBase44Page() || checkBase44DomMarkers();
  }

  // The service worker has no DOM, so require a strong page-owned signal.
  try {
    if (typeof chrome === 'undefined' || !chrome.scripting?.executeScript) {
      return false;
    }
    const results = await chrome.scripting.executeScript({
      target: {
        tabId: context.tabId,
        frameIds: context.frameId !== undefined ? [context.frameId] : undefined,
      },
      world: 'MAIN',
      func: probeBase44Page,
    });
    return results?.[0]?.result === true;
  } catch {
    return false;
  }
}
