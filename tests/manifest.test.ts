import { describe, expect, it } from 'vitest';
import manifest from '../src/manifest';

describe('extension manifest', () => {
  it('keeps the minimum permission surface and no dead entry points', () => {
    expect(manifest.permissions).toEqual(['activeTab', 'scripting', 'downloads']);
    expect(manifest.description).toContain('active Base44 project');
    expect(manifest).not.toHaveProperty('content_scripts');
    expect(manifest).not.toHaveProperty('options_page');
  });
});
