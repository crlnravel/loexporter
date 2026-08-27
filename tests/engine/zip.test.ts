import { describe, expect, it } from 'vitest';
import { unzipSync, strFromU8 } from 'fflate';
import { buildZip } from '../../src/engine/zip';

describe('ZIP builder', () => {
  it('round-trips text, empty files, and exact binary bytes', async () => {
    const binary = new Uint8Array([0, 255, 1, 128]);
    const archive = await buildZip({
      files: new Map([
        ['src/main.ts', { path: 'src/main.ts', type: 'text', data: 'export const ok = true;' }],
        ['empty.txt', { path: 'empty.txt', type: 'text', data: '' }],
        ['assets/icon.png', { path: 'assets/icon.png', type: 'binary', data: binary }],
      ]),
      generatedFiles: new Map([['.loexporter/export-manifest.json', '{}']]),
    });
    const files = unzipSync(archive);

    expect(strFromU8(files['src/main.ts'])).toBe('export const ok = true;');
    expect(files['empty.txt']).toHaveLength(0);
    expect(Array.from(files['assets/icon.png'])).toEqual(Array.from(binary));
    expect(strFromU8(files['.loexporter/export-manifest.json'])).toBe('{}');
  });

  it('rejects duplicate source and generated entry paths', async () => {
    await expect(
      buildZip({
        files: new Map([
          ['.loexporter/export-manifest.json', { path: '.loexporter/export-manifest.json', type: 'text', data: 'source' }],
        ]),
        generatedFiles: new Map([['.loexporter/export-manifest.json', 'generated']]),
      }),
    ).rejects.toThrow('Duplicate ZIP entry path');
  });

  it('round-trips Unicode entry names with the ZIP UTF-8 name flag', async () => {
    const archive = await buildZip({
      files: new Map([
        ['src/你好.ts', { path: 'src/你好.ts', type: 'text', data: 'export {}' }],
        ['assets/emoji-😀.txt', { path: 'assets/emoji-😀.txt', type: 'text', data: 'ok' }],
      ]),
      generatedFiles: new Map(),
    });
    const files = unzipSync(archive);

    expect(strFromU8(files['src/你好.ts'])).toBe('export {}');
    expect(strFromU8(files['assets/emoji-😀.txt'])).toBe('ok');
  });
});
