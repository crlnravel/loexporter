import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import manifest from '../../src/manifest';

describe('production privacy boundary', () => {
  it('ships only the active-tab permissions and no external entry points', () => {
    expect(manifest.permissions).toEqual(['activeTab', 'scripting', 'downloads']);
    expect(manifest).not.toHaveProperty('content_scripts');
    expect(manifest).not.toHaveProperty('externally_connectable');
    expect(manifest).not.toHaveProperty('options_page');
  });

  it('does not retain the removed storage/content-script surfaces', () => {
    const sourceFiles = [
      'src/background.ts',
      'src/adapters/base44/index.ts',
      'src/popup/main.ts',
    ];
    const source = sourceFiles
      .map((file) => readFileSync(file, 'utf8'))
      .join('\n');

    expect(source).not.toContain('chrome.storage');
    expect(source).not.toContain('openOptionsPage');
    expect(source).not.toContain('tabs.update');
  });
});
