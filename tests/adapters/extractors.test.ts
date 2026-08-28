// @vitest-environment happy-dom

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { extractFileContent } from '../../src/adapters/base44/extractors/get-file-content';
import { extractFileTree } from '../../src/adapters/base44/extractors/get-file-tree';
import { extractProjectMetadata } from '../../src/adapters/base44/extractors/get-project-metadata';
import { hydrateDomFileTree } from '../../src/adapters/base44/extractors/hydrate-dom-file-tree';
import { extractAllMonacoFiles } from '../../src/adapters/base44/extractors/get-all-monaco-files';
import {
  isBase44CodeEditorReady,
  openBase44FileEditor,
} from '../../src/adapters/base44/extractors/open-editor';
import { Base44Adapter } from '../../src/adapters/base44';
import { detectBase44, isBase44Url } from '../../src/adapters/base44/detector';

function setPageGlobal(value: unknown): void {
  (window as unknown as Record<string, unknown>).__BASE44__ = value;
}

beforeEach(() => {
  document.body.innerHTML = '';
  window.history.replaceState({}, '', '/');
  const page = window as unknown as Record<string, unknown>;
  delete page.__BASE44__;
  delete page.base44;
  delete page.monaco;
});

describe('Base44 page extractors', () => {
  it('requires HTTPS Base44 project routes and a page-owned signal', async () => {
    expect(isBase44Url('http://app.base44.com/projects/project-1')).toBe(false);
    expect(isBase44Url('https://example.com/projects/project-1')).toBe(false);

    expect(
      await detectBase44({
        tabId: 1,
        url: 'https://app.base44.com/',
      }),
    ).toBe(false);

    window.history.replaceState({}, '', '/projects/project-1');
    setPageGlobal({ projectId: 'project-1' });
    expect(
      await detectBase44({
        tabId: 1,
        url: 'https://app.base44.com/projects/project-1',
      }),
    ).toBe(true);
  });

  it('recursively discovers nested global tree nodes and asset extensions', () => {
    setPageGlobal({
      fileTree: {
        type: 'directory',
        path: 'src',
        children: [
          { type: 'file', name: 'main.ts', size: 10 },
          {
            type: 'directory',
            name: 'components',
            children: [{ type: 'file', name: 'Button.tsx' }],
          },
        ],
      },
      files: [{ path: 'assets/font.woff2' }, { path: '.env.local' }],
    });

    const result = extractFileTree();

    expect(result.method).toBe('global-base44-state');
    expect(result.files.map((file) => file.path)).toEqual([
      '.env.local',
      'assets/font.woff2',
      'src/components/Button.tsx',
      'src/main.ts',
    ]);
  });

  it('retains repeated discovery paths for content-aware deduplication', () => {
    setPageGlobal({
      files: [{ path: 'src/main.ts' }, { path: 'src/main.ts' }],
    });

    const result = extractFileTree();

    expect(result.files.map((file) => file.path)).toEqual(['src/main.ts']);
    expect(result.duplicatePaths).toEqual(['src/main.ts']);
  });

  it('supplements loaded Monaco models with hierarchical DOM tree paths', () => {
    document.body.innerHTML = `
      <div role="treeitem" aria-level="1" aria-expanded="true">src</div>
      <div role="treeitem" aria-level="2" aria-expanded="true">pages</div>
      <div role="treeitem" aria-level="3">SettingsPage.jsx</div>
      <div role="treeitem" aria-level="1">package.json</div>
      <div role="treeitem" aria-level="1">index.html</div>
    `;
    const page = window as unknown as Record<string, unknown>;
    page.monaco = {
      editor: {
        getModels: () => [
          {
            uri: { path: '/user-app/app-1/editors/editor-1/src/pages/SettingsPage.jsx' },
            getValue: () => 'export default {}',
            getLanguageId: () => 'javascript',
          },
        ],
      },
    };

    const tree = extractFileTree();
    const monaco = extractAllMonacoFiles();

    expect(tree.method).toBe('dom-tree');
    expect(tree.files.map((file) => file.path)).toEqual([
      'index.html',
      'package.json',
      'src/pages/SettingsPage.jsx',
    ]);
    expect(monaco.files[0].path).toBe('src/pages/SettingsPage.jsx');
  });

  it('strips both Base44 internal workspace URI prefix shapes', () => {
    const page = window as unknown as Record<string, unknown>;
    page.monaco = {
      editor: {
        getModels: () => [
          {
            uri: { path: '/user-app/app-1/src/main.ts' },
            getValue: () => 'export const main = true;',
            getLanguageId: () => 'typescript',
          },
        ],
      },
    };

    const result = extractAllMonacoFiles();

    expect(result.files[0].path).toBe('src/main.ts');
  });

  it('uses the normalized short-prefix model for exact content reads', async () => {
    const page = window as unknown as Record<string, unknown>;
    page.monaco = {
      editor: {
        getModels: () => [
          {
            uri: { path: '/user-app/app-1/src/main.ts' },
            getValue: () => 'export const shortPrefix = true;',
          },
        ],
      },
    };

    const result = await extractFileContent('src/main.ts');

    expect(result.content).toBe('export const shortPrefix = true;');
  });

  it('rejects ambiguous Monaco suffix matches instead of choosing arbitrarily', async () => {
    const page = window as unknown as Record<string, unknown>;
    page.monaco = {
      editor: {
        getModels: () => [
          { uri: { path: '/workspace/src/Button.tsx' }, getValue: () => 'one' },
          { uri: { path: '/other/src/Button.tsx' }, getValue: () => 'two' },
        ],
      },
    };

    const result = await extractFileContent('src/Button.tsx');

    expect(result.content).toBeNull();
    expect(result.method).toBe('ambiguous-monaco-model');
  });

  it('returns binary bytes from a Base64 data URL', async () => {
    setPageGlobal({
      files: [{ path: 'assets/icon.png', content: 'data:image/png;base64,AP8B' }],
    });

    const result = await extractFileContent('assets/icon.png', 'binary');

    expect(result.content).toBeInstanceOf(Uint8Array);
    expect(Array.from(result.content as Uint8Array)).toEqual([0, 255, 1]);
  });

  it('returns binary bytes from a structured typed-array value', async () => {
    setPageGlobal({
      files: [{ path: 'assets/data.bin', bytes: new Uint8Array([0, 255, 1]) }],
    });

    const result = await extractFileContent('assets/data.bin', 'binary');

    expect(Array.from(result.content as Uint8Array)).toEqual([0, 255, 1]);
  });

  it('reads content from a path-keyed global file map', async () => {
    setPageGlobal({
      files: {
        'src/main.ts': { content: 'export const main = true;' },
      },
    });

    const result = await extractFileContent('src/main.ts');

    expect(result.content).toBe('export const main = true;');
    expect(result.method).toBe('global-state-content');
  });

  it('uses the full DOM tree path when duplicate basenames exist', async () => {
    document.body.innerHTML = `
      <div role="treeitem" aria-level="1" aria-expanded="true">src</div>
      <div role="treeitem" aria-level="2" aria-expanded="true">pages</div>
      <div role="treeitem" aria-level="3">index.jsx</div>
      <div role="treeitem" aria-level="2" aria-expanded="true">components</div>
      <div role="treeitem" aria-level="3" id="target-file">index.jsx</div>
    `;
    const target = document.querySelector<HTMLElement>('#target-file');
    const activeTab = document.createElement('div');
    activeTab.setAttribute('role', 'tab');
    activeTab.setAttribute('aria-selected', 'true');
    activeTab.setAttribute('data-path', 'src/components/index.jsx');
    activeTab.textContent = 'src/components/index.jsx';
    document.body.appendChild(activeTab);
    target?.addEventListener('click', () => {
      const editor = document.createElement('div');
      editor.className = 'cm-content';
      editor.textContent = 'target content';
      document.body.appendChild(editor);
    });

    const result = await extractFileContent('src/components/index.jsx');

    expect(result.content).toBe('target content');
    expect(result.method).toBe('dom-click-codemirror');
  });

  it('does not return a stale editor buffer for an unloaded target file', async () => {
    document.body.innerHTML = `
      <div role="treeitem" aria-level="1" aria-expanded="true">src</div>
      <div role="treeitem" aria-level="2">target.jsx</div>
      <div role="tab" aria-selected="true" data-path="src/previous.jsx">previous.jsx</div>
      <div class="cm-content">previous content</div>
    `;

    const result = await extractFileContent('src/target.jsx');

    expect(result.content).toBeNull();
    expect(result.method).toBe('not-found');
  });

  it('extracts project identity from page metadata', () => {
    document.title = 'Base44 Workspace';
    const meta = document.createElement('meta');
    meta.name = 'base44-project-id';
    meta.content = 'project-456';
    document.head.appendChild(meta);
    window.history.pushState({}, '', '/projects/project-456');

    const result = extractProjectMetadata();

    expect(result.projectId).toBe('project-456');
    expect(result.sourceUrl).toContain('/projects/project-456');
  });

  it('extracts the public Base44 app origin without query parameters', () => {
    const appLink = document.createElement('div');
    appLink.setAttribute('data-app-url', 'https://project-management-app.base44.app/?access_token=secret');
    document.body.appendChild(appLink);

    const result = extractProjectMetadata();

    expect(result.appBaseUrl).toBe('https://project-management-app.base44.app');
  });

  it('does not treat arbitrary links as the backend origin', () => {
    const externalLink = document.createElement('a');
    externalLink.href = 'https://attacker.example/app.base44.app?token=secret';
    document.body.appendChild(externalLink);
    const editorLink = document.createElement('a');
    editorLink.href = 'https://app.base44.com/apps/project-1';
    document.body.appendChild(editorLink);

    const result = extractProjectMetadata();

    expect(result.appBaseUrl).toBeUndefined();
  });

  it('expands collapsed tree items during DOM hydration', async () => {
    const item = document.createElement('div');
    item.setAttribute('role', 'treeitem');
    item.setAttribute('aria-expanded', 'false');
    let clicks = 0;
    item.addEventListener('click', () => {
      clicks += 1;
      item.setAttribute('aria-expanded', 'true');
    });
    document.body.appendChild(item);

    const result = await hydrateDomFileTree();

    expect(clicks).toBe(1);
    expect(result.expandedDirectories).toBe(1);
  });

  it('opens the full editor through the visible Base44 menu sequence', async () => {
    const toolbar = document.createElement('button');
    toolbar.dataset.testid = 'app-editor-toolbar-actions-menu';
    toolbar.addEventListener('click', () => {
      const submenu = document.createElement('div');
      submenu.dataset.testid = 'ds-action-menu-sub';
      const pageFiles = document.createElement('button');
      pageFiles.dataset.testid = 'ds-action-menu-item';
      pageFiles.setAttribute('role', 'menuitem');
      pageFiles.textContent = "This page's files";
      pageFiles.addEventListener('click', () => {
        const footer = document.createElement('div');
        footer.dataset.testid = 'ds-action-menu-footer';
        const seeAll = document.createElement('button');
        seeAll.dataset.testid = 'ds-action-menu-item';
        seeAll.setAttribute('role', 'menuitem');
        seeAll.textContent = 'See all files';
        seeAll.addEventListener('click', () => {
          window.history.pushState({}, '', '/apps/project-1/editor/workspace/code');
        });
        footer.appendChild(seeAll);
        document.body.appendChild(footer);
      });
      submenu.appendChild(pageFiles);
      document.body.appendChild(submenu);
    });
    document.body.appendChild(toolbar);

    const result = await openBase44FileEditor();

    expect(result.opened).toBe(true);
    expect(result.alreadyOpen).toBeUndefined();
  });

  it('recognizes the loaded Code files editor route', () => {
    window.history.replaceState({}, '', '/apps/project-1/editor/workspace/code');
    const tree = document.createElement('div');
    tree.setAttribute('role', 'tree');
    tree.setAttribute('aria-label', 'Code files');
    document.body.appendChild(tree);

    expect(isBase44CodeEditorReady()).toBe(true);
  });

  it('fails closed when neither a package nor Base44 config file is present', async () => {
    const result = await new Base44Adapter().validateProject({
      metadata: {
        platform: 'base44',
        projectName: 'Malformed',
        sourceUrl: 'https://app.base44.com/projects/malformed',
        exportedAt: '2026-08-26T00:00:00.000Z',
      },
      files: new Map([
        ['src/main.ts', { path: 'src/main.ts', type: 'text', data: 'export {}' }],
      ]),
      results: [{ path: 'src/main.ts', type: 'text', status: 'success' }],
    });

    expect(result.valid).toBe(false);
    expect(result.errors[0]).toContain('package.json');
  });

  it('fails closed when the successful-read ratio is below the minimum', async () => {
    const result = await new Base44Adapter().validateProject({
      metadata: {
        platform: 'base44',
        projectName: 'Partial',
        sourceUrl: 'https://app.base44.com/projects/partial',
        exportedAt: '2026-08-26T00:00:00.000Z',
      },
      files: new Map([
        ['package.json', { path: 'package.json', type: 'text', data: '{}' }],
      ]),
      results: [
        { path: 'package.json', type: 'text', status: 'success' },
        { path: 'src/main.ts', type: 'text', status: 'failed', error: 'missing' },
        { path: 'src/App.tsx', type: 'text', status: 'failed', error: 'missing' },
      ],
    });

    expect(result.valid).toBe(false);
    expect(result.errors.some((error) => error.includes('successfully'))).toBe(true);
  });

  it('does not treat intentionally skipped secret files as unreadable source', async () => {
    const result = await new Base44Adapter().validateProject({
      metadata: {
        platform: 'base44',
        projectName: 'Secrets',
        sourceUrl: 'https://app.base44.com/projects/secrets',
        exportedAt: '2026-08-26T00:00:00.000Z',
      },
      files: new Map([
        ['package.json', { path: 'package.json', type: 'text', data: '{}' }],
      ]),
      results: [
        { path: 'package.json', type: 'text', status: 'success' },
        { path: '.env.local', type: 'text', status: 'skipped' },
      ],
    });

    expect(result.valid).toBe(true);
  });

  it('reports unavailable binary data as an explicit read failure', async () => {
    const previousChrome = (globalThis as Record<string, unknown>).chrome;
    (globalThis as Record<string, unknown>).chrome = {
      scripting: {
        executeScript: vi.fn().mockResolvedValue([
          { result: { path: 'assets/icon.png', content: null, method: 'none' } },
        ]),
      },
    };

    try {
      await expect(
        new Base44Adapter().readFile(
          { tabId: 1, url: 'https://app.base44.com/apps/project-1', frameId: 0 },
          { id: 'assets/icon.png', path: 'assets/icon.png', type: 'binary' },
        ),
      ).rejects.toThrow('not available as raw bytes');
    } finally {
      if (previousChrome === undefined) {
        delete (globalThis as Record<string, unknown>).chrome;
      } else {
        (globalThis as Record<string, unknown>).chrome = previousChrome;
      }
    }
  });
});
