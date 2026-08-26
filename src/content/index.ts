/**
 * ProjectPort Content Script Entry Point.
 * Injected into matching target platform domains (e.g., https://app.base44.com/*).
 * Provides initial platform detection and acknowledges extraction commands.
 */

interface ContentScriptMessage<T = unknown> {
  type: string;
  payload?: T;
}

interface ContentScriptResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

console.log('[ProjectPort] Content script loaded on', window.location.href);

// Listen for messages from popup or background service worker
chrome.runtime.onMessage.addListener(
  (
    message: ContentScriptMessage,
    _sender: chrome.runtime.MessageSender,
    sendResponse: (response: ContentScriptResponse) => void
  ) => {
    if (!message || typeof message.type !== 'string') {
      return false;
    }

    switch (message.type) {
      case 'PING':
        sendResponse({
          success: true,
          data: { status: 'alive', url: window.location.href },
        });
        return true;

      case 'DETECT_PLATFORM':
        sendResponse({
          success: true,
          data: {
            url: window.location.href,
            title: document.title,
            isBase44: window.location.hostname.includes('base44.com'),
          },
        });
        return true;

      case 'EXTRACT_METADATA':
        sendResponse({
          success: true,
          data: {
            acknowledged: true,
            url: window.location.href,
            title: document.title,
          },
        });
        return true;

      case 'EXTRACT_FILE_TREE':
        sendResponse({
          success: true,
          data: {
            acknowledged: true,
            url: window.location.href,
          },
        });
        return true;

      case 'EXTRACT_FILE_CONTENT': {
        const payload = message.payload as { path?: string } | undefined;
        sendResponse({
          success: true,
          data: {
            acknowledged: true,
            path: payload?.path,
          },
        });
        return true;
      }

      case 'EXTRACT_ALL_MONACO':
        sendResponse({
          success: true,
          data: {
            acknowledged: true,
            url: window.location.href,
          },
        });
        return true;

      default:
        return false;
    }
  }
);

export {};
