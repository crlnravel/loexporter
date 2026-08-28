import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { basename, dirname, join, relative } from 'node:path';
import { strFromU8, unzipSync } from 'fflate';

const SECRET_ENV_FILE = /^\.env(?:$|\.(?!example$|sample$|template$)[a-z0-9_-]+$)/i;

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function findManifest(entries) {
  const manifestPath = Object.keys(entries).find((path) => basename(path) === 'export-manifest.json');
  if (!manifestPath) {
    throw new Error('Archive does not contain an export-manifest.json file.');
  }
  return { path: manifestPath, manifest: JSON.parse(strFromU8(entries[manifestPath])) };
}

function walkSourceFiles(root, current = root, output = new Map()) {
  for (const entry of readdirSync(current)) {
    if (entry === 'node_modules' || entry === '.git' || entry.startsWith('.loexporter')) {
      continue;
    }
    const absolutePath = join(current, entry);
    const relativePath = relative(root, absolutePath).split('\\').join('/');
    const stats = statSync(absolutePath);
    if (stats.isDirectory()) {
      walkSourceFiles(root, absolutePath, output);
    } else if (!SECRET_ENV_FILE.test(entry)) {
      output.set(relativePath, readFileSync(absolutePath));
    }
  }
  return output;
}

export function verifyArchive(buffer, { sourceDirectory } = {}) {
  const entries = unzipSync(buffer);
  const { path: manifestPath, manifest } = findManifest(entries);
  const errors = [];
  const warnings = [];
  const files = Array.isArray(manifest.files) ? manifest.files : [];
  const summary = manifest.summary || {};
  const counts = { succeeded: 0, failed: 0, skipped: 0 };

  for (const file of files) {
    const countKey = file.status === 'success' ? 'succeeded' : file.status;
    if (Object.prototype.hasOwnProperty.call(counts, countKey)) {
      counts[countKey] += 1;
    } else {
      errors.push(`Unknown file status for ${file.path}: ${file.status}`);
    }

    const entry = entries[file.path];
    if (file.status === 'success') {
      if (!entry) {
        errors.push(`Successful file is missing from the archive: ${file.path}`);
        continue;
      }
      if (typeof file.size === 'number' && entry.byteLength !== file.size) {
        errors.push(`Size mismatch for ${file.path}: manifest=${file.size}, archive=${entry.byteLength}`);
      }
      if (file.sha256 && sha256(entry) !== file.sha256) {
        errors.push(`SHA-256 mismatch for ${file.path}.`);
      }
    } else if (entry) {
      errors.push(`Non-success file was placed in the archive: ${file.path}`);
    }
  }

  if (summary.discovered !== files.length) {
    errors.push(`Manifest discovered count ${summary.discovered} does not match ${files.length} records.`);
  }
  for (const status of Object.keys(counts)) {
    if (summary[status] !== counts[status]) {
      errors.push(`Manifest ${status} count ${summary[status]} does not match ${counts[status]} records.`);
    }
  }

  if (sourceDirectory) {
    if (!existsSync(sourceDirectory) || !statSync(sourceDirectory).isDirectory()) {
      errors.push(`Source directory does not exist: ${sourceDirectory}`);
    } else {
      const sourceFiles = walkSourceFiles(sourceDirectory);
      for (const [path, sourceBytes] of sourceFiles) {
        const archiveBytes = entries[path];
        if (!archiveBytes) {
          errors.push(`Source file is not present in the archive: ${path}`);
        } else if (sha256(sourceBytes) !== sha256(archiveBytes)) {
          errors.push(`Source byte mismatch for ${path}.`);
        }
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    failedFiles: files.filter((file) => file.status === 'failed').map((file) => ({ path: file.path, error: file.error })),
    skippedFiles: files.filter((file) => file.status === 'skipped').map((file) => ({ path: file.path, error: file.error })),
    manifestPath,
    manifest,
  };
}

function main() {
  const [archivePath, sourceFlag, sourceDirectory] = process.argv.slice(2);
  if (!archivePath || (sourceFlag && sourceFlag !== '--source')) {
    console.error('Usage: npm run verify:archive -- <archive.zip> [--source <project-directory>]');
    process.exitCode = 2;
    return;
  }

  const result = verifyArchive(readFileSync(archivePath), { sourceDirectory });
  console.log(JSON.stringify({
    valid: result.valid,
    manifestPath: result.manifestPath,
    summary: result.manifest.summary,
    errors: result.errors,
    warnings: result.warnings,
    failedFiles: result.failedFiles,
    skippedFiles: result.skippedFiles,
  }, null, 2));
  process.exitCode = result.valid ? 0 : 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main();
}
