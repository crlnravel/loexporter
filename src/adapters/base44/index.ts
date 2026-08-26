import type {
  PlatformAdapter,
  BrowserContext,
  ProjectMetadata,
  ProjectFile,
  FileContent,
  NormalizedProject,
  ValidationResult,
} from '../types';
import { detectBase44 } from './detector';
import {
  extractProjectMetadata,
  extractFileTree,
  extractFileContent,
  extractAllMonacoFiles,
} from './extractors';

/**
 * Checks if a file path is a known binary format.
 */
function isBinaryPath(path: string): boolean {
  const binaryExtensions = [
    '.png',
    '.jpg',
    '.jpeg',
    '.gif',
    '.webp',
    '.ico',
    '.bmp',
    '.tiff',
    '.pdf',
    '.zip',
    '.gz',
    '.tar',
    '.woff',
    '.woff2',
    '.ttf',
    '.otf',
    '.eot',
    '.mp3',
    '.mp4',
    '.wav',
    '.ogg',
    '.webm',
  ];
  const lower = path.toLowerCase();
  return binaryExtensions.some((ext) => lower.endsWith(ext));
}

/**
 * Base44 Platform Adapter.
 * Implements PlatformAdapter for extracting Base44 web applications using
 * MAIN world script execution across Monaco editor models, React state, and DOM.
 */
export class Base44Adapter implements PlatformAdapter {
  readonly id = 'base44';

  /**
   * Detects if the current browser context is a Base44 application.
   */
  async detect(context: BrowserContext): Promise<boolean> {
    return detectBase44(context);
  }

  /**
   * Retrieves project metadata (name, slug, sourceUrl, exportedAt).
   */
  async getProjectMetadata(context: BrowserContext): Promise<ProjectMetadata> {
    if (!context.tabId) {
      return {
        platform: this.id,
        projectName: 'Base44 Project',
        sourceUrl: context.url,
        exportedAt: new Date().toISOString(),
      };
    }

    try {
      const results = await chrome.scripting.executeScript({
        target: {
          tabId: context.tabId,
          frameIds: context.frameId ? [context.frameId] : undefined,
        },
        world: 'MAIN',
        func: extractProjectMetadata,
      });

      const extracted = results?.[0]?.result;
      if (extracted) {
        return {
          platform: this.id,
          projectId: extracted.projectId,
          projectName: extracted.projectName || 'Base44 Project',
          projectSlug: extracted.projectSlug || extracted.projectId,
          sourceUrl: extracted.sourceUrl || context.url,
          exportedAt: new Date().toISOString(),
        };
      }
    } catch (err) {
      console.warn('[Base44Adapter] Failed to extract metadata via scripting:', err);
    }

    return {
      platform: this.id,
      projectName: 'Base44 Project',
      sourceUrl: context.url,
      exportedAt: new Date().toISOString(),
    };
  }

  /**
   * Discovers the file list within the Base44 application.
   * Multi-tier strategy:
   * 1. Extract file tree from React fiber / TanStack Query cache / DOM
   * 2. Supplement with all loaded Monaco editor models
   * 3. Merge and deduplicate
   */
  async discoverFiles(context: BrowserContext): Promise<ProjectFile[]> {
    if (!context.tabId) {
      return [];
    }

    const filesMap = new Map<string, ProjectFile>();

    // 1. Try file tree discovery (React state / TanStack / DOM)
    try {
      const treeResults = await chrome.scripting.executeScript({
        target: { tabId: context.tabId },
        world: 'MAIN',
        func: extractFileTree,
      });

      const treeData = treeResults?.[0]?.result;
      if (treeData?.files) {
        for (const item of treeData.files) {
          const type = isBinaryPath(item.path) ? 'binary' : 'text';
          filesMap.set(item.path, {
            id: item.path,
            path: item.path,
            type,
            size: item.size,
            metadata: {
              discoveryMethod: treeData.method,
            },
          });
        }
      }
    } catch (err) {
      console.warn('[Base44Adapter] File tree extraction failed:', err);
    }

    // 2. Supplement with Monaco Editor Models
    try {
      const monacoResults = await chrome.scripting.executeScript({
        target: { tabId: context.tabId },
        world: 'MAIN',
        func: extractAllMonacoFiles,
      });

      const monacoData = monacoResults?.[0]?.result;
      if (monacoData?.files) {
        for (const mFile of monacoData.files) {
          const existing = filesMap.get(mFile.path);
          const type = isBinaryPath(mFile.path) ? 'binary' : 'text';
          filesMap.set(mFile.path, {
            id: mFile.path,
            path: mFile.path,
            type,
            size: mFile.size ?? mFile.content.length,
            metadata: {
              ...(existing?.metadata || {}),
              language: mFile.language,
              lineCount: mFile.lineCount,
              monacoCached: true,
            },
          });
        }
      }
    } catch (err) {
      console.warn('[Base44Adapter] Monaco models extraction failed:', err);
    }

    return Array.from(filesMap.values()).sort((a, b) => a.path.localeCompare(b.path));
  }

  /**
   * Reads the content of a single project file.
   * Checks Monaco models first, then global state / DOM, falling back to bulk Monaco model cache.
   */
  async readFile(context: BrowserContext, file: ProjectFile): Promise<FileContent> {
    if (!context.tabId) {
      throw new Error(`Cannot read file "${file.path}": No tabId provided in BrowserContext.`);
    }

    // 1. Try single file extraction in MAIN world
    try {
      const singleResults = await chrome.scripting.executeScript({
        target: { tabId: context.tabId },
        world: 'MAIN',
        func: extractFileContent,
        args: [file.path],
      });

      const singleData = singleResults?.[0]?.result;
      if (singleData && singleData.content !== null) {
        return {
          path: file.path,
          data: singleData.content,
          type: file.type === 'binary' ? 'binary' : 'text',
        };
      }
    } catch (err) {
      console.warn(`[Base44Adapter] extractFileContent failed for ${file.path}:`, err);
    }

    // 2. Fallback: Query all Monaco models and search for match
    try {
      const allResults = await chrome.scripting.executeScript({
        target: { tabId: context.tabId },
        world: 'MAIN',
        func: extractAllMonacoFiles,
      });

      const allData = allResults?.[0]?.result;
      if (allData?.files) {
        const normalizedTarget = file.path.replace(/^\//, '');
        const matched = allData.files.find((f) => {
          const p = f.path.replace(/^\//, '');
          return (
            p === normalizedTarget ||
            p.endsWith('/' + normalizedTarget) ||
            normalizedTarget.endsWith('/' + p)
          );
        });

        if (matched) {
          return {
            path: file.path,
            data: matched.content,
            type: file.type === 'binary' ? 'binary' : 'text',
          };
        }
      }
    } catch (err) {
      console.warn(`[Base44Adapter] extractAllMonacoFiles fallback failed for ${file.path}:`, err);
    }

    throw new Error(`Failed to extract content for file "${file.path}".`);
  }

  /**
   * Validates the normalized project for completeness and integrity.
   * Checks for critical project files (package.json, vite.config.*, src/),
   * and environment variable dependencies.
   */
  async validateProject(project: NormalizedProject): Promise<ValidationResult> {
    const warnings: string[] = [];
    const errors: string[] = [];

    const filePaths = Array.from(project.files.keys());

    // 1. Check if project has files
    if (filePaths.length === 0) {
      errors.push('Project contains no extracted files.');
      return {
        valid: false,
        warnings,
        errors,
      };
    }

    // 2. Check for package.json
    const packageJsonFile = project.files.get('package.json');
    if (!packageJsonFile) {
      warnings.push('Missing package.json — dependencies may need to be initialized manually.');
    } else if (typeof packageJsonFile.data === 'string') {
      try {
        JSON.parse(packageJsonFile.data);
      } catch {
        warnings.push('package.json is not valid JSON.');
      }
    }

    // 3. Check for build/entry configuration
    const hasViteConfig = filePaths.some((p) => p.startsWith('vite.config.'));
    const hasHtmlEntry = filePaths.includes('index.html');
    if (!hasViteConfig && !hasHtmlEntry) {
      warnings.push('No Vite configuration (vite.config.*) or index.html found.');
    }

    // 4. Check for source files
    const hasSourceFiles = filePaths.some(
      (p) =>
        p.startsWith('src/') ||
        p.endsWith('.tsx') ||
        p.endsWith('.jsx') ||
        p.endsWith('.ts') ||
        p.endsWith('.js')
    );
    if (!hasSourceFiles) {
      warnings.push('No source files found in src/ directory.');
    }

    // 5. Check for environment variable references
    let referencesEnvVars = false;
    for (const [, content] of project.files) {
      if (typeof content.data === 'string') {
        if (content.data.includes('import.meta.env.') || content.data.includes('process.env.')) {
          referencesEnvVars = true;
          break;
        }
      }
    }

    const hasEnvFile = filePaths.some(
      (p) => p === '.env' || p === '.env.example' || p === '.env.local' || p.startsWith('.env.')
    );
    if (referencesEnvVars && !hasEnvFile) {
      warnings.push(
        'Project references environment variables (import.meta.env / process.env), but no .env or .env.example file was found.'
      );
    }

    return {
      valid: errors.length === 0,
      warnings,
      errors,
    };
  }
}

export * from './types';
export * from './detector';
export * from './probes';
export * from './extractors';
