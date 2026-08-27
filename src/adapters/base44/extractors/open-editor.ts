/**
 * Opens Base44's full file editor through the same visible controls a user
 * would use. This is intentionally a DOM action, not a private API call.
 */

export interface OpenEditorResult {
  opened: boolean;
  alreadyOpen?: boolean;
  error?: string;
}

export function isBase44CodeEditorReady(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof document !== 'undefined' &&
    /\/editor\/workspace\/code(?:\/|$)/i.test(window.location.pathname) &&
    document.querySelector('[role="tree"][aria-label*="code" i]') !== null
  );
}

export async function openBase44FileEditor(): Promise<OpenEditorResult> {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return { opened: false, error: 'Window context not available.' };
  }

  const isEditorOpen = (): boolean =>
    /\/editor\/workspace\/code(?:\/|$)/i.test(window.location.pathname) ||
    document.querySelector('[role="tree"][aria-label*="code" i]') !== null;

  if (isEditorOpen()) {
    return { opened: true, alreadyOpen: true };
  }

  const wait = (milliseconds: number): Promise<void> =>
    new Promise((resolve) => window.setTimeout(resolve, milliseconds));

  const findMenuItem = (label: string): HTMLElement | null =>
    Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"], button'))
      .find((element) => element.textContent?.trim().replace(/\s+/g, ' ') === label) || null;

  const toolbarMenu =
    document.querySelector<HTMLElement>('[data-testid="app-editor-toolbar-actions-menu"]') ||
    Array.from(document.querySelectorAll<HTMLElement>('button[aria-label="More actions"]')).find(
      (element) => element.closest('[data-testid*="toolbar" i]') !== null,
    ) ||
    null;

  if (!toolbarMenu) {
    return { opened: false, error: 'Base44 editor actions menu was not found.' };
  }

  toolbarMenu.click();
  await wait(100);

  const pageFilesItem =
    Array.from(
      document.querySelectorAll<HTMLElement>(
        '[data-testid="ds-action-menu-sub"] > button[data-testid="ds-action-menu-item"]',
      ),
    ).find((element) => element.textContent?.trim().replace(/\s+/g, ' ') === "This page's files") ||
    findMenuItem("This page's files");
  if (!pageFilesItem) {
    return { opened: false, error: 'Base44 "This page\'s files" menu item was not found.' };
  }

  pageFilesItem.focus();
  pageFilesItem.click();
  await wait(150);

  // The current Base44 component handles this exact nested button directly;
  // selecting the wrapper would not invoke the submenu action.
  const seeAllFilesItem =
    document.querySelector<HTMLElement>(
      '[data-testid="ds-action-menu-footer"] > button[data-testid="ds-action-menu-item"]',
    ) || findMenuItem('See all files');
  if (!seeAllFilesItem) {
    return { opened: false, error: 'Base44 "See all files" menu action was not found.' };
  }

  seeAllFilesItem.click();
  for (let attempt = 0; attempt < 40; attempt += 1) {
    if (isEditorOpen()) {
      return { opened: true };
    }
    await wait(100);
  }

  return { opened: false, error: 'Base44 did not open the full file editor in time.' };
}
