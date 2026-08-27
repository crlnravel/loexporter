import { describe, expect, it } from 'vitest';
import type { FileContent } from '../../src/adapters/types';
import {
  detectPackageSetup,
  generateSetupFiles,
} from '../../src/engine/setup-generator';

const manifest = {
  schemaVersion: 1 as const,
  exporterVersion: '0.1.0',
  platform: 'base44',
  project: {
    platform: 'base44',
    projectName: 'Example',
    projectSlug: 'example',
    projectId: 'project-123',
    appBaseUrl: 'https://example.base44.app',
    sourceUrl: 'https://app.base44.com/projects/example',
    exportedAt: '2026-08-26T00:00:00.000Z',
  },
  extraction: {
    method: 'project-state' as const,
    startedAt: '2026-08-26T00:00:00.000Z',
    completedAt: '2026-08-26T00:01:00.000Z',
  },
  summary: {
    discovered: 1,
    succeeded: 1,
    failed: 0,
    skipped: 0,
    totalBytes: 2,
  },
  files: [{ path: 'package.json', type: 'text' as const, status: 'success' as const, size: 2 }],
};

function textFile(path: string, data: string): FileContent {
  return { path, data, type: 'text' };
}

describe('setup generation', () => {
  it('detects package manager, dev script, and Base44 packages', () => {
    const info = detectPackageSetup(
      new Map([
        [
          'package.json',
          textFile(
            'package.json',
            JSON.stringify({
              packageManager: 'pnpm@9.0.0',
              scripts: { dev: 'vite --host' },
              dependencies: { '@base44/sdk': '^1.0.0' },
              devDependencies: { '@base44/vite-plugin': '^2.0.0' },
            }),
          ),
        ],
        ['pnpm-lock.yaml', textFile('pnpm-lock.yaml', 'lockfileVersion: 9')],
      ]),
    );

    expect(info).toMatchObject({
      hasPackageJson: true,
      packageJsonValid: true,
      packageManager: 'pnpm',
      installCommand: 'pnpm install',
      devCommand: 'pnpm run dev',
      base44Dependencies: ['@base44/sdk', '@base44/vite-plugin'],
    });
  });

  it('makes the selected helper directory and commands visible in generated files', () => {
    const setup = generateSetupFiles(
      manifest,
      ['VITE_BASE44_APP_ID'],
      '.loexporter-export-2',
      {
        hasPackageJson: true,
        packageJsonValid: true,
        packageManager: 'pnpm',
        installCommand: 'pnpm install',
        devCommand: 'pnpm run dev',
        base44Dependencies: ['@base44/sdk'],
      },
    );

    expect(setup.readme).toContain('.loexporter-export-2/export-manifest.json');
    expect(setup.readme).toContain('pnpm install');
    expect(setup.readme).toContain('@base44/sdk');
    expect(setup.setupSh).toContain('pnpm install');
    expect(setup.setupPs1).toContain('pnpm install');
    expect(setup.envExample).toContain('VITE_BASE44_APP_ID=project-123');
    expect(setup.envExample).toContain('VITE_BASE44_APP_BASE_URL=https://example.base44.app');
  });

  it('does not emit executable install or dev commands when package metadata is absent', () => {
    const setup = generateSetupFiles(
      { ...manifest, files: [] },
      [],
      '.loexporter',
      {
        hasPackageJson: false,
        packageJsonValid: false,
        packageManager: 'npm',
        installCommand: 'npm install',
        base44Dependencies: [],
      },
    );

    expect(setup.readme).toContain('No package.json was exported');
    expect(setup.readme).toContain('No `dev` script was detected');
    expect(setup.setupSh).toContain('No package.json found; dependency installation was skipped.');
  });
});
