/**
 * Project metadata extractor for Base44 applications.
 * Designed to be executed in the MAIN world via chrome.scripting.executeScript.
 * Must be completely self-contained.
 */

export interface ExtractedProjectMetadata {
  projectId?: string;
  projectName: string;
  projectSlug?: string;
  appBaseUrl?: string;
  sourceUrl: string;
  description?: string;
}

export function extractProjectMetadata(): ExtractedProjectMetadata {
  const url = typeof window !== 'undefined' ? window.location.href : '';
  let projectId: string | undefined;
  let projectSlug: string | undefined;
  let projectName = '';
  let description: string | undefined;
  let appBaseUrl: string | undefined;

  const normalizePublicAppUrl = (value: unknown): string | undefined => {
    if (typeof value !== 'string' || value.trim() === '') {
      return undefined;
    }

    try {
      const parsed = new URL(value);
      if (
        parsed.protocol !== 'https:' ||
        (parsed.hostname !== 'base44.app' && !parsed.hostname.endsWith('.base44.app'))
      ) {
        return undefined;
      }
      return parsed.origin;
    } catch {
      return undefined;
    }
  };

  // 1. Extract from URL pattern
  // Matches e.g. app.base44.com/apps/<id>, /apps/<id>/code, /project/<id>, /app/<id>
  try {
    const parsedUrl = new URL(url);
    const pathname = parsedUrl.pathname;
    const match = pathname.match(/\/(?:apps?|projects?)\/([a-zA-Z0-9_-]+)/i);
    if (match && match[1]) {
      projectId = match[1];
      projectSlug = match[1];
    }
    appBaseUrl = normalizePublicAppUrl(
      parsedUrl.searchParams.get('app_base_url') ||
        parsedUrl.searchParams.get('backend_url') ||
        parsedUrl.searchParams.get('app_url'),
    );
  } catch {
    // Ignore URL parse errors
  }

  // 2. Check window globals (Base44 state, Next.js state, etc.)
  if (typeof window !== 'undefined') {
    const win = window as unknown as Record<string, unknown>;
    const b44 = (win['__BASE44__'] || win['base44']) as Record<string, unknown> | undefined;

    if (b44 && typeof b44 === 'object') {
      if (typeof b44.id === 'string') projectId = b44.id;
      if (typeof b44.appId === 'string') projectId = b44.appId;
      if (typeof b44.name === 'string') projectName = b44.name;
      if (typeof b44.slug === 'string') projectSlug = b44.slug;
      if (typeof b44.description === 'string') description = b44.description;
      for (const key of ['appBaseUrl', 'publishedUrl', 'previewUrl', 'backendUrl']) {
        appBaseUrl = appBaseUrl || normalizePublicAppUrl(b44[key]);
      }
    }

    const nextData = win['__NEXT_DATA__'] as {
      props?: {
        pageProps?: {
          app?: { id?: string; name?: string; slug?: string; description?: string };
          project?: { id?: string; name?: string; slug?: string; description?: string };
          initialData?: { id?: string; name?: string; slug?: string; description?: string };
        };
      };
    } | undefined;

    if (nextData?.props?.pageProps) {
      const pageProps = nextData.props.pageProps;
      const target = pageProps.app || pageProps.project || pageProps.initialData;
      if (target) {
        if (target.id && !projectId) projectId = target.id;
        if (target.name && !projectName) projectName = target.name;
        if (target.slug && !projectSlug) projectSlug = target.slug;
        if (target.description && !description) description = target.description;
        if (!appBaseUrl) {
          const targetRecord = target as typeof target & {
            appBaseUrl?: string;
            publishedUrl?: string;
            previewUrl?: string;
            backendUrl?: string;
          };
          appBaseUrl = normalizePublicAppUrl(
            targetRecord.appBaseUrl ||
              targetRecord.publishedUrl ||
              targetRecord.previewUrl ||
              targetRecord.backendUrl,
          );
        }
      }
    }
  }

  // 3. Inspect DOM meta tags and attributes
  if (typeof document !== 'undefined') {
    if (!projectName) {
      const ogTitle = document.querySelector('meta[property="og:title"]')?.getAttribute('content');
      const appNameMeta = document.querySelector('meta[name="application-name"]')?.getAttribute('content');
      if (ogTitle) {
        projectName = ogTitle;
      } else if (appNameMeta) {
        projectName = appNameMeta;
      }
    }

    if (!projectId) {
      const idMeta = document.querySelector('meta[name="project-id"], meta[name="app-id"]')?.getAttribute('content');
      if (idMeta) {
        projectId = idMeta;
      }
    }

    if (!description) {
      const descMeta = document.querySelector('meta[name="description"], meta[property="og:description"]')?.getAttribute('content');
      if (descMeta) {
        description = descMeta;
      }
    }

    const publicUrlElements = document.querySelectorAll<HTMLElement>(
      '[data-app-url], [data-base-url], [data-backend-url], iframe[src], a[href]',
    );
    for (const element of publicUrlElements) {
      const candidate =
        element.getAttribute('data-app-url') ||
        element.getAttribute('data-base-url') ||
        element.getAttribute('data-backend-url') ||
        element.getAttribute('src') ||
        element.getAttribute('href');
      appBaseUrl = appBaseUrl || normalizePublicAppUrl(candidate);
      if (appBaseUrl) {
        break;
      }
    }

    if (!appBaseUrl) {
      const publicUrlInMarkup = document.documentElement.outerHTML.match(
        /https:\/\/[a-z0-9][a-z0-9-]*\.base44\.app(?:\/[^\s"'<>]*)?/i,
      )?.[0];
      appBaseUrl = normalizePublicAppUrl(publicUrlInMarkup);
    }

    // 4. Fallback to document.title
    if (!projectName && document.title) {
      // Clean up common suffixes like " - Base44", " | Base44", " · Base44"
      projectName = document.title
        .replace(/\s*[-|·•]\s*Base44\s*$/i, '')
        .replace(/^Base44\s*[-|·•]\s*/i, '')
        .trim();
    }
  }

  // Default fallback if still empty
  if (!projectName) {
    projectName = projectSlug || projectId || 'Base44 App';
  }

  return {
    projectId,
    projectName,
    projectSlug: projectSlug || projectId,
    appBaseUrl,
    sourceUrl: url,
    description,
  };
}
