import { describe, expect, it } from 'vitest';
import { escapeHtml, getCompletionState, renderWarnings } from '../../src/popup/render-utils';
import { BASE44_TERMS_DISCLAIMER } from '../../src/shared/disclaimer';

describe('popup render utilities', () => {
  it('escapes text and attribute-sensitive characters', () => {
    expect(escapeHtml(`<img src="https://attacker.test/?x=1&y=2">`)).toBe(
      '&lt;img src=&quot;https://attacker.test/?x=1&amp;y=2&quot;&gt;',
    );
  });

  it('treats skipped files and warnings as a warning completion', () => {
    expect(
      getCompletionState({
        summary: { discovered: 2, succeeded: 2, failed: 0, skipped: 1, totalBytes: 2 },
        warnings: [],
      }),
    ).toBe('completed-with-warnings');
    expect(
      getCompletionState({
        summary: { discovered: 1, succeeded: 1, failed: 0, skipped: 0, totalBytes: 1 },
        warnings: ['warning'],
      }),
    ).toBe('completed-with-warnings');
  });

  it('renders warnings as escaped list items', () => {
    expect(renderWarnings(['<script>alert(1)</script>'])).toContain(
      '&lt;script&gt;alert(1)&lt;/script&gt;',
    );
  });

  it('provides the Base44 terms risk disclaimer', () => {
    expect(BASE44_TERMS_DISCLAIMER).toContain('DYOR');
    expect(BASE44_TERMS_DISCLAIMER).toContain('Terms of Service');
  });
});
