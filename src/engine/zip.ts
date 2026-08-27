/**
 * ZIP Archive Builder for LoExporter.
 * Bundles project source files and generated .loexporter/ helper files
 * into a single compressed ZIP archive using fflate.
 */

import { zip, strToU8 } from 'fflate';
import type { FileContent } from '../adapters/types';

/**
 * Builds a ZIP archive from a map of file paths to contents,
 * plus any additional generated files (manifest, setup helpers).
 * Returns the ZIP as a Uint8Array blob.
 */
export async function buildZip(params: {
  files: Map<string, FileContent>;
  generatedFiles: Map<string, string>;
}): Promise<Uint8Array> {
  const { files, generatedFiles } = params;
  const zippable: Record<string, Uint8Array> = Object.create(null) as Record<string, Uint8Array>;

  function addEntry(path: string, data: Uint8Array): void {
    if (Object.prototype.hasOwnProperty.call(zippable, path)) {
      throw new Error(`Duplicate ZIP entry path: ${path}`);
    }
    zippable[path] = data;
  }

  // Add source project files
  for (const [filePath, fileContent] of files.entries()) {
    const data = typeof fileContent.data === 'string'
      ? strToU8(fileContent.data)
      : fileContent.data;
    addEntry(filePath, data);
  }

  // Add generated helper files (manifest, README, setup scripts)
  for (const [genPath, text] of generatedFiles.entries()) {
    addEntry(genPath, strToU8(text));
  }

  return new Promise<Uint8Array>((resolve, reject) => {
    zip(zippable, { level: 6 }, (error, data) => {
      if (error) {
        reject(error);
        return;
      }
      resolve(data);
    });
  });
}
