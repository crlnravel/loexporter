import '../shared/styles.css';
import type {
  DetectPlatformResponse,
  ExportProgressMessage,
  GetExportStateResponse,
  ProjectMetadata,
  StartExportResponse,
} from '../shared/messages';
import { escapeHtml, getCompletionState, renderWarnings } from './render-utils';
import { BASE44_TERMS_DISCLAIMER } from '../shared/disclaimer';

export type ExportUIState =
  | 'unsupported'
  | 'ready'
  | 'scanning'
  | 'exporting'
  | 'cancelled'
  | 'completed'
  | 'completed-with-warnings'
  | 'failed';

interface StateData {
  state: ExportUIState;
  metadata?: ProjectMetadata;
  platform?: string;
  progress?: {
    phase: string;
    current: number;
    total: number;
    currentFile?: string;
    percent: number;
  };
  result?: {
    filename?: string;
    summary?: {
      discovered: number;
      succeeded: number;
      failed: number;
      skipped: number;
      totalBytes: number;
    };
    warnings?: string[];
    error?: string;
    helperDirectory?: string;
  };
}

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) {
  throw new Error('Popup root element was not found.');
}

let currentState: StateData = {
  state: 'scanning',
};
let exportCancelRequested = false;

/**
 * Format bytes to readable string (e.g. 1.2 MB, 450 KB).
 */
function formatBytes(bytes?: number): string {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(sizes.length - 1, Math.floor(Math.log(bytes) / Math.log(k)));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

function safeCount(value: unknown): number {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? Math.floor(number) : 0;
}

function safePercent(value: unknown): number {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, Math.min(100, number)) : 15;
}

/**
 * Render the entire popup based on current state.
 */
function renderUI(): void {
  const { state, metadata, progress, result } = currentState;

  let statusBadge = '<span class="badge badge-neutral"><span class="badge-dot" aria-hidden="true"></span>Scanning</span>';
  if (state === 'unsupported') {
    statusBadge = '<span class="badge badge-neutral"><span class="badge-dot" aria-hidden="true"></span>No App Detected</span>';
  } else if (state === 'ready') {
    statusBadge = '<span class="badge badge-success"><span class="badge-dot" aria-hidden="true"></span>Base44 Connected</span>';
  } else if (state === 'exporting' || state === 'scanning') {
    statusBadge = '<span class="badge badge-warning"><span class="pulse-spinner pulse-spinner-small" aria-hidden="true"></span>Active</span>';
  } else if (state === 'cancelled') {
    statusBadge = '<span class="badge badge-neutral"><span class="badge-dot" aria-hidden="true"></span>Cancelled</span>';
  } else if (state === 'completed') {
    statusBadge = '<span class="badge badge-success"><span class="badge-dot" aria-hidden="true"></span>Exported</span>';
  } else if (state === 'completed-with-warnings') {
    statusBadge = '<span class="badge badge-warning"><span class="badge-dot" aria-hidden="true"></span>Warnings</span>';
  } else if (state === 'failed') {
    statusBadge = '<span class="badge badge-error"><span class="badge-dot" aria-hidden="true"></span>Error</span>';
  }

  let bodyContent = '';

  switch (state) {
    case 'unsupported':
      bodyContent = `
        <div class="state-container">
          <div class="project-title-box">
            <h2 class="project-title">No Supported App Open</h2>
            <p class="setting-copy">Navigate to an accessible Base44 project at <a class="inline-link" href="https://app.base44.com" target="_blank">app.base44.com</a> and reopen LoExporter.</p>
          </div>
          <div class="stat-card supported-card">
            <div class="card-label">Supported Platforms</div>
            <div class="platform-row"><span aria-hidden="true">•</span> <strong>Base44</strong> <span class="platform-detail">Full project and entity export</span></div>
            <div class="platform-row platform-row-muted"><span aria-hidden="true">•</span> Lovable, Bolt, Replit <span class="platform-detail">Planned</span></div>
          </div>
          <div class="action-block">
            <button class="secondary-button" id="btn-recheck" type="button">Check Active Tab Again</button>
          </div>
        </div>
      `;
      break;

    case 'ready':
      bodyContent = `
        <div class="state-container">
          <div class="project-title-box">
            <h2 class="project-title">${escapeHtml(metadata?.projectName || 'Base44 Project')}</h2>
            <p class="project-url">${escapeHtml(metadata?.sourceUrl || 'app.base44.com')}</p>
          </div>
          <div class="checklist">
            <div class="check-item"><span class="check-icon">✓</span> Frontend Code</div>
            <div class="check-item"><span class="check-icon">✓</span> Entity Schemas</div>
            <div class="check-item"><span class="check-icon">✓</span> Functions</div>
            <div class="check-item"><span class="check-icon">✓</span> Setup Helpers</div>
          </div>
          <div class="action-block">
            <button class="primary-action-btn" id="btn-start-export" type="button">Export to ZIP</button>
          </div>
          <p class="legal-disclaimer">${escapeHtml(BASE44_TERMS_DISCLAIMER)}</p>
        </div>
      `;
      break;

    case 'scanning':
      bodyContent = `
        <div class="state-container state-centered">
          <div class="pulse-spinner pulse-spinner-large" aria-hidden="true"></div>
          <h2 class="project-title">Scanning Project...</h2>
          <p class="setting-copy">Detecting active project files and runtime models.</p>
        </div>
      `;
      break;

    case 'exporting': {
      const pct = safePercent(progress?.percent);
      const fileLabel = progress?.currentFile || 'Initializing extraction pipeline...';
      const total = safeCount(progress?.total);
      const fileCount = total > 0
        ? `${Math.min(safeCount(progress?.current), total)} / ${total}`
        : '';

      bodyContent = `
        <div class="state-container">
          <div class="project-title-box">
            <h2 class="project-title">Exporting Project...</h2>
            <p class="setting-copy">Preserving raw source files & directory structure.</p>
          </div>
          <div class="progress-box">
            <div class="progress-header">
              <span>${escapeHtml(progress?.phase?.toUpperCase() || 'EXTRACTING')}</span>
              <span>${pct}% ${fileCount ? `(${fileCount})` : ''}</span>
            </div>
            <div class="progress-track">
              <div class="progress-fill" style="width: ${pct}%;"></div>
            </div>
            <div class="current-file-label" title="${escapeHtml(fileLabel)}">${escapeHtml(fileLabel)}</div>
          </div>
          <div class="action-block">
            <button class="cancel-btn" id="btn-cancel-export" type="button">Cancel Export</button>
          </div>
        </div>
      `;
      break;
    }

    case 'completed':
      bodyContent = `
        <div class="state-container">
          <div class="project-title-box">
            <h2 class="project-title state-title-success">Export Complete</h2>
            <p class="setting-copy">Your project has been packaged and downloaded.</p>
          </div>
          <div class="stats-grid">
            <div class="stat-card">
              <div class="stat-num">${safeCount(result?.summary?.succeeded)}</div>
              <div class="stat-label">Files Exported</div>
            </div>
            <div class="stat-card">
              <div class="stat-num">${formatBytes(safeCount(result?.summary?.totalBytes))}</div>
              <div class="stat-label">Total Size</div>
            </div>
          </div>
          <div class="stat-card file-summary">
            <div class="file-name"><span aria-hidden="true">ZIP</span> ${escapeHtml(result?.filename || 'project.zip')}</div>
            <div class="file-detail">Includes <code>${escapeHtml(result?.helperDirectory || '.loexporter')}/</code> manifest and local setup scripts.</div>
          </div>
          <div class="action-block">
            <button class="primary-action-btn" id="btn-export-again" type="button">Export Again</button>
          </div>
        </div>
      `;
      break;

    case 'completed-with-warnings': {
      const warningList = renderWarnings(result?.warnings);
      const helperDirectory = escapeHtml(result?.helperDirectory || '.loexporter');
      bodyContent = `
        <div class="state-container">
          <div class="project-title-box">
            <h2 class="project-title state-title-warning">Export Completed with Warnings</h2>
            <p class="setting-copy">Some files could not be read, but remaining files were packaged.</p>
          </div>
          <div class="stats-grid">
            <div class="stat-card">
                <div class="stat-num">${safeCount(result?.summary?.succeeded)}</div>
              <div class="stat-label">Exported</div>
            </div>
            <div class="stat-card">
                <div class="stat-num stat-num-warning">${safeCount(result?.summary?.failed) + safeCount(result?.summary?.skipped)}</div>
                <div class="stat-label">Failed/Skipped</div>
            </div>
          </div>
          <div class="alert-callout alert-callout-warning">
            Check <code>${helperDirectory}/export-manifest.json</code> inside the ZIP archive for details on unread files.
          </div>
          ${warningList}
          <div class="action-block">
            <button class="primary-action-btn" id="btn-export-again" type="button">Export Again</button>
          </div>
        </div>
      `;
      break;
    }

    case 'failed':
      bodyContent = `
        <div class="state-container">
          <div class="project-title-box">
            <h2 class="project-title state-title-error">Export Failed</h2>
            <p class="setting-copy">An error occurred during extraction.</p>
          </div>
          <div class="alert-callout alert-callout-error">
            ${escapeHtml(result?.error || 'Unknown extraction error occurred.')}
          </div>
          ${renderWarnings(result?.warnings)}
          <div class="action-block">
            <button class="primary-action-btn" id="btn-retry" type="button">Retry Export</button>
          </div>
        </div>
      `;
      break;
    case 'cancelled':
      bodyContent = `
        <div class="state-container">
          <div class="project-title-box">
            <h2 class="project-title state-title-warning">Export Cancelled</h2>
            <p class="setting-copy">The export was stopped before completion.</p>
          </div>
          <div class="action-block">
            <button class="primary-action-btn" id="btn-retry" type="button">Retry Export</button>
          </div>
        </div>
      `;
      break;
  }

  const rootEl = document.querySelector<HTMLDivElement>('#app');
  if (!rootEl) return;

  rootEl.innerHTML = `
    <main class="popup-shell shell">
      <header class="brand-row">
        <div class="brand">
          <span>LoExporter</span>
        </div>
        <div class="status-line">${statusBadge}</div>
      </header>

      <section class="card" aria-live="polite">
        ${bodyContent}
      </section>

      <footer class="footer">
        <span class="footer-copy">Reads the active Base44 tab only. Source is packaged locally and never uploaded.</span>
      </footer>
    </main>
  `;

  attachEventListeners();
}

/**
 * Attach button event listeners after rendering.
 */
function attachEventListeners(): void {
  const btnStart = document.querySelector<HTMLButtonElement>('#btn-start-export');
  const btnCancel = document.querySelector<HTMLButtonElement>('#btn-cancel-export');
  const btnAgain = document.querySelector<HTMLButtonElement>('#btn-export-again');
  const btnRetry = document.querySelector<HTMLButtonElement>('#btn-retry');
  const btnRecheck = document.querySelector<HTMLButtonElement>('#btn-recheck');

  btnStart?.addEventListener('click', startExport);
  btnCancel?.addEventListener('click', cancelExport);
  btnAgain?.addEventListener('click', () => {
    currentState.state = 'ready';
    renderUI();
  });
  btnRetry?.addEventListener('click', startExport);
  btnRecheck?.addEventListener('click', checkActiveTabPlatform);
}

/**
 * Detects whether the active tab is a supported Base44 project.
 */
async function checkActiveTabPlatform(): Promise<void> {
  currentState.state = 'scanning';
  renderUI();

  try {
    const response = (await chrome.runtime.sendMessage({
      type: 'DETECT_PLATFORM',
    })) as DetectPlatformResponse;

    if (response?.success === false) {
      currentState = {
        state: 'failed',
        result: {
          error: response.error || 'Platform detection failed.',
        },
      };
    } else if (response?.detected) {
      currentState = {
        state: 'ready',
        platform: response.platform,
        metadata: response.metadata,
      };
    } else {
      currentState = {
        state: 'unsupported',
      };
    }
  } catch (err) {
    currentState = {
      state: 'unsupported',
      result: {
        error: err instanceof Error ? err.message : String(err),
      },
    };
  }

  renderUI();
}

/**
 * Starts the full export pipeline.
 */
async function startExport(): Promise<void> {
  if (currentState.state === 'exporting') {
    return;
  }

  exportCancelRequested = false;
  currentState = {
    ...currentState,
    state: 'exporting',
    progress: {
      phase: 'discovering',
      current: 0,
      total: 100,
      percent: 5,
    },
  };
  renderUI();

  try {
    const response = (await chrome.runtime.sendMessage({
      type: 'START_EXPORT',
    })) as StartExportResponse;

    if (exportCancelRequested) {
      return;
    }

    if (response.cancelled) {
      currentState = {
        ...currentState,
        state: 'cancelled',
        result: {
          error: response.error,
        },
      };
    } else if (response.success) {
      currentState = {
        ...currentState,
        state: getCompletionState(response),
        result: {
          filename: response.filename,
          summary: response.summary,
          warnings: response.warnings,
          helperDirectory: response.helperDirectory,
        },
      };
    } else {
      currentState = {
        ...currentState,
        state: 'failed',
        result: {
          error: response.error || 'Failed to export project.',
          warnings: response.warnings,
          summary: response.summary,
          filename: response.filename,
          helperDirectory: response.helperDirectory,
        },
      };
    }
  } catch (err) {
    currentState = {
      ...currentState,
      state: 'failed',
      result: {
        error: err instanceof Error ? err.message : String(err),
      },
    };
  }

  renderUI();
}

/**
 * Cancels an active export.
 */
async function cancelExport(): Promise<void> {
  if (currentState.state !== 'exporting') {
    return;
  }

  exportCancelRequested = true;
  currentState = {
    ...currentState,
    state: 'cancelled',
    result: {
      error: 'Export cancellation requested.',
    },
  };
  renderUI();

  try {
    await chrome.runtime.sendMessage({
      type: 'CANCEL_EXPORT',
    });
  } catch {
    // Ignore error
  }
}

async function initializePopup(): Promise<void> {
  try {
    const response = (await chrome.runtime.sendMessage({
      type: 'GET_EXPORT_STATE',
    })) as GetExportStateResponse;
    const persisted = response?.state;

    if (persisted) {
      if (persisted.status === 'exporting') {
        currentState = {
          state: 'exporting',
          progress: persisted.progress,
        };
      } else if (persisted.status === 'completed' && persisted.result) {
        currentState = {
          state: getCompletionState(persisted.result),
          result: {
            filename: persisted.result.filename,
            summary: persisted.result.summary,
            warnings: persisted.result.warnings,
            error: persisted.result.error,
            helperDirectory: persisted.result.helperDirectory,
          },
        };
      } else if (persisted.status === 'cancelled') {
        currentState = {
          state: 'cancelled',
          result: persisted.result
            ? { error: persisted.result.error }
            : undefined,
        };
      } else if (persisted.status === 'failed' || persisted.status === 'interrupted') {
        currentState = {
          state: 'failed',
          result: persisted.result
            ? {
                filename: persisted.result.filename,
                summary: persisted.result.summary,
                warnings: persisted.result.warnings,
                error: persisted.result.error,
                helperDirectory: persisted.result.helperDirectory,
              }
            : { error: 'The previous export failed before a result was recorded.' },
        };
      }

      renderUI();
      return;
    }
  } catch {
    // Fall through to active-tab detection when state recovery is unavailable.
  }

  await checkActiveTabPlatform();
}

// Listen for real-time progress updates broadcasted from background
chrome.runtime.onMessage.addListener((msg: unknown) => {
  const message = msg as ExportProgressMessage;
  if (message && message.type === 'EXPORT_PROGRESS' && message.payload) {
    if (currentState.state === 'exporting') {
      currentState.progress = message.payload;
      renderUI();
    }
  }
});

// Initialize on popup opening, preferring an in-flight or terminal export result.
void initializePopup();
