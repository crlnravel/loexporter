import '../shared/styles.css';
import type {
  DetectPlatformResponse,
  ExportProgressMessage,
  ProjectMetadata,
  StartExportResponse,
} from '../shared/messages';

export type ExportUIState =
  | 'unsupported'
  | 'ready'
  | 'scanning'
  | 'exporting'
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
  };
}

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) {
  throw new Error('Popup root element was not found.');
}

let currentState: StateData = {
  state: 'scanning',
};

/**
 * Format bytes to readable string (e.g. 1.2 MB, 450 KB).
 */
function formatBytes(bytes?: number): string {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

/**
 * Render the entire popup based on current state.
 */
function renderUI(): void {
  const { state, metadata, progress, result } = currentState;

  let statusBadge = '<span class="badge badge-neutral">Scanning</span>';
  if (state === 'unsupported') {
    statusBadge = '<span class="badge badge-neutral">No App Detected</span>';
  } else if (state === 'ready') {
    statusBadge = '<span class="badge badge-success">● Base44 Connected</span>';
  } else if (state === 'exporting' || state === 'scanning') {
    statusBadge = '<span class="badge badge-warning"><span class="pulse-spinner"></span> Active</span>';
  } else if (state === 'completed') {
    statusBadge = '<span class="badge badge-success">✓ Exported</span>';
  } else if (state === 'completed-with-warnings') {
    statusBadge = '<span class="badge badge-warning">⚠ Warnings</span>';
  } else if (state === 'failed') {
    statusBadge = '<span class="badge badge-error">✕ Error</span>';
  }

  let bodyContent = '';

  switch (state) {
    case 'unsupported':
      bodyContent = `
        <div class="state-container">
          <div class="project-title-box">
            <h2 class="project-title">No Supported App Open</h2>
            <p class="setting-copy">Navigate to an accessible Base44 project at <a href="https://app.base44.com" target="_blank" style="color: #1f6b52; font-weight: 600;">app.base44.com</a> and reopen ProjectPort.</p>
          </div>
          <div class="stat-card" style="text-align: left; padding: 12px;">
            <div style="font-size: 11px; font-weight: 750; color: #1f6b52; text-transform: uppercase; margin-bottom: 6px;">Supported Platforms</div>
            <div style="font-size: 12px; color: #2a4037;">• <strong>Base44</strong> (Full Project & Entities Export)</div>
            <div style="font-size: 12px; color: #647770; margin-top: 2px;">• Lovable, Bolt, Replit (Planned)</div>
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
            <h2 class="project-title">${metadata?.projectName || 'Base44 Project'}</h2>
            <p class="project-url">${metadata?.sourceUrl || 'app.base44.com'}</p>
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
        </div>
      `;
      break;

    case 'scanning':
      bodyContent = `
        <div class="state-container" style="text-align: center; padding: 20px 0;">
          <div class="pulse-spinner" style="width: 24px; height: 24px; margin: 0 auto 12px; border-width: 3px;"></div>
          <h2 class="project-title">Scanning Project...</h2>
          <p class="setting-copy">Detecting active project files and runtime models.</p>
        </div>
      `;
      break;

    case 'exporting': {
      const pct = progress?.percent || 15;
      const fileLabel = progress?.currentFile || 'Initializing extraction pipeline...';
      const fileCount = progress?.total ? `${progress.current} / ${progress.total}` : '';

      bodyContent = `
        <div class="state-container">
          <div class="project-title-box">
            <h2 class="project-title">Exporting Project...</h2>
            <p class="setting-copy">Preserving raw source files & directory structure.</p>
          </div>
          <div class="progress-box">
            <div class="progress-header">
              <span>${progress?.phase?.toUpperCase() || 'EXTRACTING'}</span>
              <span>${pct}% ${fileCount ? `(${fileCount})` : ''}</span>
            </div>
            <div class="progress-track">
              <div class="progress-fill" style="width: ${pct}%;"></div>
            </div>
            <div class="current-file-label" title="${fileLabel}">${fileLabel}</div>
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
            <h2 class="project-title" style="color: #1f6b52;">✓ Export Complete!</h2>
            <p class="setting-copy">Your project has been packaged and downloaded.</p>
          </div>
          <div class="stats-grid">
            <div class="stat-card">
              <div class="stat-num">${result?.summary?.succeeded || 0}</div>
              <div class="stat-label">Files Exported</div>
            </div>
            <div class="stat-card">
              <div class="stat-num">${formatBytes(result?.summary?.totalBytes)}</div>
              <div class="stat-label">Total Size</div>
            </div>
          </div>
          <div class="stat-card" style="text-align: left; padding: 10px; font-size: 11px;">
            <div style="font-weight: 700; color: #14251f;">📦 ${result?.filename || 'project.zip'}</div>
            <div style="color: #647770; margin-top: 3px;">Includes <code>.projectport/</code> manifest & local setup scripts.</div>
          </div>
          <div class="action-block">
            <button class="primary-action-btn" id="btn-export-again" type="button">Export Again</button>
          </div>
        </div>
      `;
      break;

    case 'completed-with-warnings':
      bodyContent = `
        <div class="state-container">
          <div class="project-title-box">
            <h2 class="project-title" style="color: #8c5916;">⚠ Export Completed with Warnings</h2>
            <p class="setting-copy">Some files could not be read, but remaining files were packaged.</p>
          </div>
          <div class="stats-grid">
            <div class="stat-card">
              <div class="stat-num">${result?.summary?.succeeded || 0}</div>
              <div class="stat-label">Exported</div>
            </div>
            <div class="stat-card">
              <div class="stat-num" style="color: #8c5916;">${result?.summary?.failed || 0}</div>
              <div class="stat-label">Failed/Skipped</div>
            </div>
          </div>
          <div class="alert-callout alert-callout-warning">
            Check <code>.projectport/export-manifest.json</code> inside the ZIP archive for details on unread files.
          </div>
          <div class="action-block">
            <button class="primary-action-btn" id="btn-export-again" type="button">Export Again</button>
          </div>
        </div>
      `;
      break;

    case 'failed':
      bodyContent = `
        <div class="state-container">
          <div class="project-title-box">
            <h2 class="project-title" style="color: #8a2424;">✕ Export Failed</h2>
            <p class="setting-copy">An error occurred during extraction.</p>
          </div>
          <div class="alert-callout alert-callout-error">
            ${result?.error || 'Unknown extraction error occurred.'}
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
          <span class="brand-mark">PP</span>
          <span>ProjectPort</span>
        </div>
        <div class="status-line">${statusBadge}</div>
      </header>

      <section class="card" style="margin-top: 14px;">
        ${bodyContent}
      </section>

      <footer class="footer">
        <span class="footer-copy">100% Local Browser Export</span>
        <button class="text-button" id="open-options" type="button">Settings</button>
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
  const btnOptions = document.querySelector<HTMLButtonElement>('#open-options');

  btnStart?.addEventListener('click', startExport);
  btnCancel?.addEventListener('click', cancelExport);
  btnAgain?.addEventListener('click', () => {
    currentState.state = 'ready';
    renderUI();
  });
  btnRetry?.addEventListener('click', startExport);
  btnRecheck?.addEventListener('click', checkActiveTabPlatform);
  btnOptions?.addEventListener('click', () => {
    void chrome.runtime.openOptionsPage();
  });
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

    if (response?.detected) {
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

    if (response.success) {
      const hasFailures = (response.summary?.failed || 0) > 0;
      currentState = {
        ...currentState,
        state: hasFailures ? 'completed-with-warnings' : 'completed',
        result: {
          filename: response.filename,
          summary: response.summary,
          warnings: response.warnings,
        },
      };
    } else {
      currentState = {
        ...currentState,
        state: 'failed',
        result: {
          error: response.error || 'Failed to export project.',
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
  try {
    await chrome.runtime.sendMessage({
      type: 'CANCEL_EXPORT',
    });
  } catch {
    // Ignore error
  }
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

// Initialize on popup opening
void checkActiveTabPlatform();
