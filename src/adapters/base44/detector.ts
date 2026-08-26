import type { BrowserContext } from '../types';

/**
 * Checks whether the current URL matches Base44 domain patterns.
 */
export function isBase44Url(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.hostname === 'app.base44.com' || parsed.hostname.endsWith('.base44.com');
  } catch {
    return false;
  }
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

  // Primary check: URL matches Base44 domain
  const urlMatches = isBase44Url(context.url);
  if (!urlMatches) {
    return false;
  }

  // Secondary check: DOM markers if available in current execution context
  if (typeof document !== 'undefined') {
    const domMatches = checkBase44DomMarkers();
    // On app.base44.com, URL match is sufficient, DOM markers confirm
    return urlMatches || domMatches;
  }

  return urlMatches;
}
