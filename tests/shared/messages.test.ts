import { describe, expect, it } from 'vitest';
import { isExtensionMessage, isGetExportStateRequest } from '../../src/shared/messages';

describe('extension message contracts', () => {
  it('accepts export-state recovery requests', () => {
    const message = { type: 'GET_EXPORT_STATE' };
    expect(isGetExportStateRequest(message)).toBe(true);
    expect(isExtensionMessage(message)).toBe(true);
  });

  it('rejects unknown message types', () => {
    expect(isExtensionMessage({ type: 'UPLOAD_SOURCE' })).toBe(false);
  });
});
