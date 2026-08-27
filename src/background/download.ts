import { ExportCancelledError } from '../engine';

export const MAX_DATA_URL_ARCHIVE_BYTES = 50 * 1024 * 1024;

export function isArchiveWithinDataUrlLimit(byteLength: number): boolean {
  return Number.isFinite(byteLength) && byteLength >= 0 && byteLength <= MAX_DATA_URL_ARCHIVE_BYTES;
}

export function waitForDownloadCompletion(
  downloadId: number,
  shouldCancel?: () => boolean,
): Promise<void> {
  return new Promise((resolve, reject) => {
    let settled = false;
    let cancelTimer: ReturnType<typeof setInterval> | undefined;

    const cleanup = (): void => {
      chrome.downloads.onChanged.removeListener(onChanged);
      if (cancelTimer) {
        clearInterval(cancelTimer);
      }
    };

    const finish = (error?: Error): void => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      if (error) {
        reject(error);
      } else {
        resolve();
      }
    };

    const onChanged = (delta: chrome.downloads.DownloadDelta): void => {
      if (delta.id !== downloadId || !delta.state?.current) {
        return;
      }
      if (delta.state.current === 'complete') {
        finish();
      } else if (delta.state.current === 'interrupted') {
        finish(new Error(delta.error?.current || 'The browser download was interrupted.'));
      }
    };

    chrome.downloads.onChanged.addListener(onChanged);
    if (shouldCancel) {
      cancelTimer = setInterval(() => {
        if (shouldCancel()) {
          finish(new ExportCancelledError());
        }
      }, 100);
    }

    void chrome.downloads.search({ id: downloadId }).then((items) => {
      const currentState = items[0]?.state;
      if (currentState === 'complete') {
        finish();
      } else if (currentState === 'interrupted') {
        finish(new Error(items[0]?.error || 'The browser download was interrupted.'));
      }
    }).catch((error: unknown) => {
      finish(error instanceof Error ? error : new Error(String(error)));
    });
  });
}
