/**
 * Network Probe for Base44 Discovery Spike.
 * Designed to be executed in the MAIN world via chrome.scripting.executeScript.
 * Patches window.fetch and XMLHttpRequest to intercept and log file/API network traffic.
 */

export interface InterceptedNetworkCall {
  id: string;
  type: 'fetch' | 'xhr';
  method: string;
  url: string;
  status?: number;
  timestamp: string;
  isPotentialFileTraffic: boolean;
  requestHeaders?: Record<string, string>;
  requestBodySnippet?: string;
  responseSnippet?: string;
  responseType?: string;
}

export interface NetworkProbeReport {
  timestamp: string;
  installed: boolean;
  totalInterceptedCalls: number;
  fileRelatedCalls: InterceptedNetworkCall[];
  allCalls: InterceptedNetworkCall[];
}

declare global {
  interface Window {
    __PROJECTPORT_NETWORK_LOG__?: InterceptedNetworkCall[];
    __PROJECTPORT_NETWORK_PATCHED__?: boolean;
  }
}

/**
 * Checks if a URL or payload is related to file content or project state.
 */
function isFileRelatedUrl(url: string): boolean {
  const lower = url.toLowerCase();
  const fileIndicators = [
    '/file',
    '/files',
    '/tree',
    '/project',
    '/entities',
    '/functions',
    '/source',
    '/code',
    '/content',
    'base44',
    '.ts',
    '.tsx',
    '.js',
    '.jsx',
    '.json',
    '.jsonc',
    '.css',
    '.html',
  ];
  return fileIndicators.some((indicator) => lower.includes(indicator));
}

/**
 * Installs network interceptors if not already installed.
 */
export function installNetworkInterceptors(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }

  if (window.__PROJECTPORT_NETWORK_PATCHED__) {
    return true;
  }

  window.__PROJECTPORT_NETWORK_LOG__ = window.__PROJECTPORT_NETWORK_LOG__ || [];
  const log = window.__PROJECTPORT_NETWORK_LOG__;

  // 1. Patch window.fetch
  if (typeof window.fetch === 'function') {
    const originalFetch = window.fetch;
    window.fetch = async function (
      input: RequestInfo | URL,
      init?: RequestInit
    ): Promise<Response> {
      const url =
        typeof input === 'string'
          ? input
          : input instanceof URL
          ? input.href
          : (input as Request).url;
      const method = init?.method || (typeof input === 'object' && 'method' in input ? (input as Request).method : 'GET');
      const isFile = isFileRelatedUrl(url);

      const entry: InterceptedNetworkCall = {
        id: Math.random().toString(36).slice(2, 10),
        type: 'fetch',
        method: method || 'GET',
        url,
        timestamp: new Date().toISOString(),
        isPotentialFileTraffic: isFile,
        requestBodySnippet: init?.body ? String(init.body).slice(0, 300) : undefined,
      };

      try {
        const response = await originalFetch.apply(this, [input, init]);
        entry.status = response.status;
        entry.responseType = response.type;

        // Clone response to inspect text for file-related traffic
        if (isFile) {
          try {
            const clone = response.clone();
            clone.text().then((text) => {
              entry.responseSnippet = text.slice(0, 1000);
            }).catch(() => {
              // Ignore text extraction failure
            });
          } catch {
            // Ignore clone error
          }
        }

        log.push(entry);
        return response;
      } catch (err) {
        log.push(entry);
        throw err;
      }
    };
  }

  // 2. Patch XMLHttpRequest
  if (typeof XMLHttpRequest !== 'undefined') {
    const originalOpen = XMLHttpRequest.prototype.open;
    const originalSend = XMLHttpRequest.prototype.send;

    XMLHttpRequest.prototype.open = function (
      method: string,
      url: string | URL,
      ...rest: [boolean?, string?, string?]
    ) {
      const urlStr = typeof url === 'string' ? url : url.href;
      (this as unknown as Record<string, unknown>).__pp_method = method;
      (this as unknown as Record<string, unknown>).__pp_url = urlStr;
      return originalOpen.apply(this, [method, url, ...rest as [boolean, (string | null | undefined)?, (string | null | undefined)?]]);
    };

    XMLHttpRequest.prototype.send = function (body?: Document | XMLHttpRequestBodyInit | null) {
      const method = (this as unknown as Record<string, unknown>).__pp_method as string || 'GET';
      const url = (this as unknown as Record<string, unknown>).__pp_url as string || '';
      const isFile = isFileRelatedUrl(url);

      const entry: InterceptedNetworkCall = {
        id: Math.random().toString(36).slice(2, 10),
        type: 'xhr',
        method,
        url,
        timestamp: new Date().toISOString(),
        isPotentialFileTraffic: isFile,
        requestBodySnippet: body ? String(body).slice(0, 300) : undefined,
      };

      this.addEventListener('load', () => {
        entry.status = this.status;
        if (isFile && this.responseText) {
          entry.responseSnippet = this.responseText.slice(0, 1000);
        }
      });

      log.push(entry);
      return originalSend.apply(this, [body]);
    };
  }

  window.__PROJECTPORT_NETWORK_PATCHED__ = true;
  return true;
}

/**
 * Self-contained network probe function.
 * Automatically installs interceptors and returns the current capture report.
 */
export function probeNetwork(): NetworkProbeReport {
  const installed = installNetworkInterceptors();
  const allCalls = (typeof window !== 'undefined' && window.__PROJECTPORT_NETWORK_LOG__) || [];

  return {
    timestamp: new Date().toISOString(),
    installed,
    totalInterceptedCalls: allCalls.length,
    fileRelatedCalls: allCalls.filter((c) => c.isPotentialFileTraffic),
    allCalls: allCalls.slice(-50), // Return last 50 calls
  };
}
