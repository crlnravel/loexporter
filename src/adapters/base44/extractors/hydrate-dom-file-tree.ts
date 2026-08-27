/**
 * Best-effort DOM fallback for virtualized or collapsed Base44 file trees.
 * This intentionally uses only visible page controls and never calls a
 * private endpoint or changes server-side authorization.
 */

export interface DomTreeHydrationResult {
  expandedDirectories: number;
  scrollContainers: number;
}

export async function hydrateDomFileTree(): Promise<DomTreeHydrationResult> {
  if (typeof document === 'undefined') {
    return {
      expandedDirectories: 0,
      scrollContainers: 0,
    };
  }

  const wait = (milliseconds: number): Promise<void> =>
    new Promise((resolve) => window.setTimeout(resolve, milliseconds));

  const expanded = new WeakMap<Element, string>();
  let expandedDirectories = 0;
  let scrollContainers = 0;

  for (let pass = 0; pass < 12; pass += 1) {
    let changed = false;
    const treeItems = Array.from(
      document.querySelectorAll<HTMLElement>(
        '[role="treeitem"], [data-tree-item], .tree-item, .file-tree-node',
      ),
    );

    for (const item of treeItems) {
      const ariaExpanded = item.getAttribute('aria-expanded');
      const dataExpanded = item.getAttribute('data-expanded');
      const isCollapsed = ariaExpanded === 'false' || dataExpanded === 'false';
      const label = item.textContent?.trim() || '';
      if (!isCollapsed || expanded.get(item) === label) {
        continue;
      }

      expanded.set(item, label);
      item.click();
      expandedDirectories += 1;
      changed = true;
      await wait(25);
    }

    const containers = Array.from(
      document.querySelectorAll<HTMLElement>(
        '[role="tree"], [data-file-tree], [class*="fileTree" i], [class*="file-tree" i]',
      ),
    );

    for (const container of containers) {
      if (container.scrollHeight <= container.clientHeight) {
        continue;
      }

      scrollContainers += 1;
      const previousScrollTop = container.scrollTop;
      container.scrollTop = container.scrollHeight;
      container.dispatchEvent(new Event('scroll', { bubbles: true }));
      if (container.scrollTop !== previousScrollTop) {
        changed = true;
      }
      await wait(25);
    }

    if (!changed) {
      break;
    }
  }

  return {
    expandedDirectories,
    scrollContainers,
  };
}
