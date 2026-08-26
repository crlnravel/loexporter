import { Base44Adapter } from './adapters/base44';
import type { BrowserContext } from './adapters/types';
import {
  isDetectPlatformRequest,
  isDiscoverFilesRequest,
  isExtensionMessage,
  isPingRequest,
  isReadFileRequest,
  type ExtensionResponse,
} from './shared/messages';

const base44Adapter = new Base44Adapter();

chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === 'install') {
    console.log('[ProjectPort] Extension installed.');
  }
});

/**
 * Resolves the active browser context for the current tab.
 */
async function resolveActiveTabContext(tabId?: number, url?: string): Promise<BrowserContext | null> {
  if (tabId && url) {
    return { tabId, url };
  }

  if (tabId) {
    try {
      const tab = await chrome.tabs.get(tabId);
      if (tab?.url) {
        return { tabId, url: tab.url };
      }
    } catch (err) {
      console.warn('[ProjectPort] Failed to get tab by ID:', err);
    }
  }

  const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (activeTab?.id && activeTab?.url) {
    return {
      tabId: activeTab.id,
      url: activeTab.url,
    };
  }

  return null;
}

// Background message routing
chrome.runtime.onMessage.addListener((message, _sender, sendResponse: (response: ExtensionResponse) => void) => {
  if (!isExtensionMessage(message)) {
    return false;
  }

  if (isPingRequest(message)) {
    sendResponse({
      success: true,
      status: 'pong',
      timestamp: Date.now(),
    });
    return true;
  }

  if (isDetectPlatformRequest(message)) {
    void (async () => {
      try {
        const context = await resolveActiveTabContext(message.payload?.tabId, message.payload?.url);
        if (!context) {
          sendResponse({
            success: false,
            detected: false,
            error: 'No active tab context available.',
          });
          return;
        }

        const isBase44 = await base44Adapter.detect(context);
        if (isBase44) {
          sendResponse({
            success: true,
            detected: true,
            platform: base44Adapter.id,
          });
          return;
        }

        sendResponse({
          success: true,
          detected: false,
          platform: undefined,
        });
      } catch (err) {
        sendResponse({
          success: false,
          detected: false,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    })();
    return true;
  }

  if (isDiscoverFilesRequest(message)) {
    void (async () => {
      try {
        const context =
          message.payload.context ||
          (await resolveActiveTabContext(message.payload.tabId));
        if (!context) {
          sendResponse({
            success: false,
            error: 'No active tab context available.',
          });
          return;
        }

        const files = await base44Adapter.discoverFiles(context);
        sendResponse({
          success: true,
          files,
        });
      } catch (err) {
        sendResponse({
          success: false,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    })();
    return true;
  }

  if (isReadFileRequest(message)) {
    void (async () => {
      try {
        const context =
          message.payload.context ||
          (await resolveActiveTabContext(message.payload.tabId));
        if (!context) {
          sendResponse({
            success: false,
            error: 'No active tab context available.',
          });
          return;
        }

        const fileContent = await base44Adapter.readFile(context, message.payload.file);
        sendResponse({
          success: true,
          file: fileContent,
        });
      } catch (err) {
        sendResponse({
          success: false,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    })();
    return true;
  }

  return false;
});
