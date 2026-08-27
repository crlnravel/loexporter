import { afterEach, describe, expect, it, vi } from 'vitest';
import { ExportCancelledError } from '../../src/engine';
import {
  MAX_DATA_URL_ARCHIVE_BYTES,
  isArchiveWithinDataUrlLimit,
  waitForDownloadCompletion,
} from '../../src/background/download';

interface DownloadListener {
  (delta: {
    id: number;
    state?: { current?: string };
    error?: { current?: string };
  }): void;
}

const listeners = new Set<DownloadListener>();

afterEach(() => {
  listeners.clear();
  vi.useRealTimers();
  delete (globalThis as Record<string, unknown>).chrome;
});

function installChromeDownloadStub(
  searchResult: Array<{ id: number; state: string; error?: string }>,
): void {
  (globalThis as Record<string, unknown>).chrome = {
    downloads: {
      onChanged: {
        addListener: (listener: DownloadListener) => listeners.add(listener),
        removeListener: (listener: DownloadListener) => listeners.delete(listener),
      },
      search: vi.fn().mockResolvedValue(searchResult),
    },
  };
}

describe('download completion', () => {
  it('waits for a terminal complete event', async () => {
    installChromeDownloadStub([{ id: 7, state: 'in_progress' }]);
    const pending = waitForDownloadCompletion(7);

    for (const listener of listeners) {
      listener({ id: 7, state: { current: 'complete' } });
    }

    await expect(pending).resolves.toBeUndefined();
  });

  it('rejects when the browser reports an interrupted download', async () => {
    installChromeDownloadStub([{ id: 8, state: 'interrupted', error: 'USER_CANCELED' }]);

    await expect(waitForDownloadCompletion(8)).rejects.toThrow('USER_CANCELED');
  });

  it('rejects with typed cancellation while a download is pending', async () => {
    vi.useFakeTimers();
    installChromeDownloadStub([{ id: 9, state: 'in_progress' }]);
    const pending = waitForDownloadCompletion(9, () => true);
    const assertion = expect(pending).rejects.toBeInstanceOf(ExportCancelledError);
    await vi.advanceTimersByTimeAsync(100);

    await assertion;
  });

  it('exposes the explicit data-URL size ceiling', () => {
    expect(MAX_DATA_URL_ARCHIVE_BYTES).toBe(50 * 1024 * 1024);
    expect(isArchiveWithinDataUrlLimit(MAX_DATA_URL_ARCHIVE_BYTES)).toBe(true);
    expect(isArchiveWithinDataUrlLimit(MAX_DATA_URL_ARCHIVE_BYTES + 1)).toBe(false);
    expect(isArchiveWithinDataUrlLimit(Number.NaN)).toBe(false);
  });
});
