import type { BrowserContext } from '../adapters/types';

export function isValidBrowserContext(value: unknown): value is BrowserContext {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const context = value as Partial<BrowserContext>;
  return (
    Number.isInteger(context.tabId) &&
    (context.tabId || 0) > 0 &&
    typeof context.url === 'string' &&
    context.url.length > 0 &&
    (context.frameId === undefined ||
      (Number.isInteger(context.frameId) && context.frameId >= 0))
  );
}

export function isTrustedInternalSender(
  senderId: string | undefined,
  runtimeId: string,
): boolean {
  return senderId === runtimeId;
}
