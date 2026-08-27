import type {
  PlatformAdapter,
  BrowserContext,
  ProjectMetadata,
  ProjectFile,
  FileContent,
  NormalizedProject,
  ValidationResult,
  ExtractionMethod,
} from '../types';
import { detectBase44 } from './detector';
import {
  extractProjectMetadata,
  extractFileTree,
  extractFileContent,
  extractAllMonacoFiles,
  hydrateDomFileTree,
  openBase44FileEditor,
  isBase44CodeEditorReady,
} from './extractors';

/**
 * Checks if a file path is a known binary format.
 */
const MINIMUM_SUCCESS_RATIO = 0.8;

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

function mapExtractionMethod(method: string | undefined): ExtractionMethod {
  switch (method) {
    case 'monaco-models':
      return 'editor-model';
    case 'dom-tree':
      return 'dom-traversal';
    case 'global-base44-state':
    case 'react-fiber-state':
    default:
      return 'project-state';
  }
}

function decodeBinaryData(data: string): Uint8Array | null {
  if (!data.startsWith('data:') || !data.includes(',')) {
    return null;
  }

  const [header, encoded] = data.split(',', 2);
  if (!header.toLowerCase().includes(';base64')) {
    return null;
  }

  try {
    const decoded = atob(encoded);
    const bytes = new Uint8Array(decoded.length);
    for (let i = 0; i < decoded.length; i += 1) {
      bytes[i] = decoded.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function normalizeExtractedData(
  data: string | Uint8Array,
  fileType: ProjectFile['type'],
): string | Uint8Array {
  if (fileType === 'binary') {
    if (data instanceof Uint8Array) {
      return new Uint8Array(data);
    }
    const decoded = decodeBinaryData(data);
    if (decoded) {
      return decoded;
    }
    throw new Error('Binary file content was not returned as raw bytes.');
  }

  return data instanceof Uint8Array ? new TextDecoder().decode(data) : data;
}

/**
 * Base44 Platform Adapter.
 * Implements PlatformAdapter for extracting Base44 web applications using
 * MAIN world script execution across Monaco editor models, React state, and DOM.
 */
export class Base44Adapter implements PlatformAdapter {
  readonly id = 'base44';
  lastExtractionMethod: ExtractionMethod = 'project-state';
  private readQueue: Promise<void> = Promise.resolve();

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
          frameIds: context.frameId !== undefined ? [context.frameId] : undefined,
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
            appBaseUrl: extracted.appBaseUrl,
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
    const duplicateFiles: ProjectFile[] = [];
    this.lastExtractionMethod = 'project-state';

    try {
      const editorResults = await chrome.scripting.executeScript({
        target: {
          tabId: context.tabId,
          frameIds: context.frameId !== undefined ? [context.frameId] : undefined,
        },
        world: 'MAIN',
        func: openBase44FileEditor,
      });
      const editorResult = editorResults?.[0]?.result;
      if (editorResult && !editorResult.opened) {
        console.warn('[Base44Adapter] Could not open the full file editor:', editorResult.error);
      }

      for (let attempt = 0; attempt < 30; attempt += 1) {
        await new Promise<void>((resolve) => setTimeout(resolve, 250));
        try {
          const readyResults = await chrome.scripting.executeScript({
            target: {
              tabId: context.tabId,
              frameIds: context.frameId !== undefined ? [context.frameId] : undefined,
            },
            world: 'MAIN',
            func: isBase44CodeEditorReady,
          });
          if (readyResults?.[0]?.result === true) {
            break;
          }
        } catch {
          // The tab may still be navigating to the editor route.
        }
      }
    } catch (err) {
      console.warn('[Base44Adapter] Full file editor opening failed:', err);
    }

    const mergeTreeData = (treeData: {
      method: string;
      files: Array<{ path: string; size?: number }>;
      duplicatePaths?: string[];
    }): void => {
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

      for (const duplicatePath of treeData.duplicatePaths || []) {
        const existing = filesMap.get(duplicatePath);
        if (existing) {
          duplicateFiles.push({
            ...existing,
            id: `${existing.id}#duplicate-${duplicateFiles.length + 1}`,
            metadata: {
              ...(existing.metadata || {}),
              duplicateDiscovery: true,
            },
          });
        }
      }
    };

    // 1. Try file tree discovery (React state / TanStack / DOM)
    try {
      const treeResults = await chrome.scripting.executeScript({
        target: {
          tabId: context.tabId,
          frameIds: context.frameId !== undefined ? [context.frameId] : undefined,
        },
        world: 'MAIN',
        func: extractFileTree,
      });

      const treeData = treeResults?.[0]?.result;
      this.lastExtractionMethod = mapExtractionMethod(treeData?.method);
      if (treeData?.files) {
        mergeTreeData(treeData);
      }

      if (!treeData?.files?.length || treeData.method === 'dom-tree') {
        try {
          await chrome.scripting.executeScript({
            target: {
              tabId: context.tabId,
              frameIds: context.frameId !== undefined ? [context.frameId] : undefined,
            },
            world: 'MAIN',
            func: hydrateDomFileTree,
          });

          const hydratedResults = await chrome.scripting.executeScript({
            target: {
              tabId: context.tabId,
              frameIds: context.frameId !== undefined ? [context.frameId] : undefined,
            },
            world: 'MAIN',
            func: extractFileTree,
          });
          const hydratedData = hydratedResults?.[0]?.result;
          if (hydratedData?.files) {
            if (filesMap.size === 0) {
              this.lastExtractionMethod = mapExtractionMethod(hydratedData.method);
            }
            mergeTreeData(hydratedData);
          }
        } catch (err) {
          console.warn('[Base44Adapter] DOM file tree hydration failed:', err);
        }
      }
    } catch (err) {
      console.warn('[Base44Adapter] File tree extraction failed:', err);
    }

    // 2. Supplement with Monaco Editor Models
    try {
      const monacoResults = await chrome.scripting.executeScript({
        target: {
          tabId: context.tabId,
          frameIds: context.frameId !== undefined ? [context.frameId] : undefined,
        },
        world: 'MAIN',
        func: extractAllMonacoFiles,
      });

      const monacoData = monacoResults?.[0]?.result;
      if (monacoData?.files) {
        if (filesMap.size === 0 && monacoData.files.length > 0) {
          this.lastExtractionMethod = 'editor-model';
        }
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

    return [...Array.from(filesMap.values()), ...duplicateFiles]
      .sort((a, b) => a.path.localeCompare(b.path) || a.id.localeCompare(b.id));
  }

  /**
   * Reads the content of a single project file.
   * Checks Monaco models first, then global state / DOM, falling back to bulk Monaco model cache.
   */
  async readFile(context: BrowserContext, file: ProjectFile): Promise<FileContent> {
    const previousRead = this.readQueue;
    let releaseRead: () => void = () => undefined;
    this.readQueue = new Promise<void>((resolve) => {
      releaseRead = resolve;
    });
    await previousRead;

    try {
      return await this.readFileUnlocked(context, file);
    } finally {
      releaseRead();
    }
  }

  private async readFileUnlocked(context: BrowserContext, file: ProjectFile): Promise<FileContent> {
    if (!context.tabId) {
      throw new Error(`Cannot read file "${file.path}": No tabId provided in BrowserContext.`);
    }

    // 1. Try single file extraction in MAIN world
    try {
      const singleResults = await chrome.scripting.executeScript({
        target: {
          tabId: context.tabId,
          frameIds: context.frameId !== undefined ? [context.frameId] : undefined,
        },
        world: 'MAIN',
        func: extractFileContent,
        args: [file.path, file.type === 'binary' ? 'binary' : 'text'],
      });

      const singleData = singleResults?.[0]?.result;
      if (singleData && singleData.content !== null) {
        return {
          path: file.path,
          data: normalizeExtractedData(singleData.content, file.type),
          type: file.type === 'binary' ? 'binary' : 'text',
        };
      }
    } catch (err) {
      console.warn(`[Base44Adapter] extractFileContent failed for ${file.path}:`, err);
    }

    if (file.type === 'binary') {
      throw new Error(`Binary file "${file.path}" is not available as raw bytes.`);
    }

    // 2. Fallback: Query all Monaco models and search for an unambiguous match
    try {
      const allResults = await chrome.scripting.executeScript({
        target: {
          tabId: context.tabId,
          frameIds: context.frameId !== undefined ? [context.frameId] : undefined,
        },
        world: 'MAIN',
        func: extractAllMonacoFiles,
      });

      const allData = allResults?.[0]?.result;
      if (allData?.files) {
        const normalizedTarget = file.path.replace(/^\//, '');
        const matches = allData.files.filter((f) => {
          const p = f.path.replace(/^\//, '');
          return (
            p === normalizedTarget ||
            p.endsWith('/' + normalizedTarget) ||
            normalizedTarget.endsWith('/' + p)
          );
        });

        if (matches.length > 1) {
          throw new Error(`Multiple Monaco models match file "${file.path}".`);
        }

        const matched = matches[0];
        if (matched) {
          return {
            path: file.path,
            data: matched.content,
            type: 'text',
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

    // 2. Check for a recognizable Base44 project root. A partial scrape of
    // arbitrary files must not be presented as a usable project export.
    const packageJsonFile = project.files.get('package.json');
    const hasBase44Config = project.files.has('base44/config.jsonc');
    if (!packageJsonFile && !hasBase44Config) {
      errors.push('Missing both package.json and base44/config.jsonc; project discovery may be incomplete.');
    } else if (packageJsonFile && typeof packageJsonFile.data === 'string') {
      try {
        JSON.parse(packageJsonFile.data);
      } catch {
        errors.push('package.json is not valid JSON.');
      }
    }

    const discoveredCount = project.results.length;
    const succeededCount = project.results.filter((result) => result.status === 'success').length;
    const skippedCount = project.results.filter((result) => result.status === 'skipped').length;
    const requiredCount = discoveredCount - skippedCount;
    const successRatio = requiredCount > 0 ? succeededCount / requiredCount : 1;
    if (discoveredCount > 0 && successRatio < MINIMUM_SUCCESS_RATIO) {
      errors.push(
        `Only ${succeededCount} of ${requiredCount} non-skipped discovered files were read successfully ` +
          `(${Math.round(successRatio * 100)}%); refusing to create a misleading partial export.`,
      );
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
        'Project references environment variables (import.meta.env / process.env). Review the generated .env.example and fill VITE_BASE44_APP_BASE_URL before using the backend.'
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
export * from './extractors';
