import { describe, expect, it } from 'vitest';
import {
  isTrustedInternalSender,
  isValidBrowserContext,
} from '../../src/background/message-security';

describe('background message security', () => {
  it('accepts only well-formed browser contexts', () => {
    expect(isValidBrowserContext({
      tabId: 12,
      url: 'https://app.base44.com/apps/project-1/editor/preview',
      frameId: 0,
    })).toBe(true);
    expect(isValidBrowserContext({ tabId: 0, url: 'https://example.com' })).toBe(false);
    expect(isValidBrowserContext({ tabId: 12, url: '', frameId: -1 })).toBe(false);
    expect(isValidBrowserContext({ tabId: '12', url: 'https://example.com' })).toBe(false);
  });

  it('accepts only messages from the current extension ID', () => {
    expect(isTrustedInternalSender('extension-id', 'extension-id')).toBe(true);
    expect(isTrustedInternalSender('other-extension', 'extension-id')).toBe(false);
    expect(isTrustedInternalSender(undefined, 'extension-id')).toBe(false);
  });
});
