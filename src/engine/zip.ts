/**
 * ZIP Archive Builder for ProjectPort.
 * Bundles project source files and generated .projectport/ helper files
 * into a single compressed ZIP archive using fflate.
 */

import { zipSync, strToU8 } from 'fflate';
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
  const zippable: Record<string, Uint8Array> = {};

  // Add source project files
  for (const [filePath, fileContent] of files.entries()) {
    const data = typeof fileContent.data === 'string'
      ? strToU8(fileContent.data)
      : fileContent.data;
    zippable[filePath] = data;
  }

  // Add generated helper files (manifest, README, setup scripts)
  for (const [genPath, text] of generatedFiles.entries()) {
    zippable[genPath] = strToU8(text);
  }

  return zipSync(zippable, { level: 6 });
}
