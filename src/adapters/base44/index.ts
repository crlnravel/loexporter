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

/**
 * Base44 Platform Adapter skeleton.
 * Implements PlatformAdapter for extracting Base44 web applications.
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
  async getProjectMetadata(_context: BrowserContext): Promise<ProjectMetadata> {
    throw new Error('Base44Adapter.getProjectMetadata: Method not implemented.');
  }

  /**
   * Discovers the file list within the Base44 application.
   */
  async discoverFiles(_context: BrowserContext): Promise<ProjectFile[]> {
    throw new Error('Base44Adapter.discoverFiles: Method not implemented.');
  }

  /**
   * Reads the content of a single project file.
   */
  async readFile(_context: BrowserContext, _file: ProjectFile): Promise<FileContent> {
    throw new Error('Base44Adapter.readFile: Method not implemented.');
  }

  /**
   * Validates the normalized project for completeness and integrity.
   */
  async validateProject(_project: NormalizedProject): Promise<ValidationResult> {
    throw new Error('Base44Adapter.validateProject: Method not implemented.');
  }
}

export * from './types';
export * from './detector';
export * from './probes';
