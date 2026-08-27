import { Base44Adapter } from './adapters/base44';
import type {
  BrowserContext,
  ExportedFileRecord,
  FileContent,
  NormalizedProject,
  ProjectMetadata,
} from './adapters/types';
import { ExportCancelledError, runExportPipeline } from './engine';
import {
  isArchiveWithinDataUrlLimit,
  waitForDownloadCompletion,
} from './background/download';
import {
  loadExportState,
  saveExportState,
  type PersistedExportState,
  type PersistedExportStatus,
} from './background/export-state';
import { isSecretEnvironmentFile } from './background/export-policy';
import {
  isTrustedInternalSender,
  isValidBrowserContext,
} from './background/message-security';
import {
  isCancelExportRequest,
  isDetectPlatformRequest,
  isDiscoverFilesRequest,
  isExtensionMessage,
  isGetMetadataRequest,
  isGetExportStateRequest,
  isPingRequest,
  isReadFileRequest,
  isStartExportRequest,
  type ExportProgressMessage,
  type ExtensionResponse,
  type StartExportResponse,
} from './shared/messages';

const base44Adapter = new Base44Adapter();

interface ActiveExport {
  tabId: number;
  cancelled: boolean;
}

let activeExport: ActiveExport | null = null;
let persistedExportState: PersistedExportState | null = null;

function createExportJobId(): string {
  return typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `export-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function updatePersistedExportState(
  patch: Partial<Omit<PersistedExportState, 'jobId' | 'tabId'>>,
): void {
  if (!persistedExportState) {
    return;
  }

  persistedExportState = {
    ...persistedExportState,
    ...patch,
    updatedAt: Date.now(),
  };
  void saveExportState(persistedExportState);
}

function finishPersistedExport(
  status: PersistedExportStatus,
  result?: StartExportResponse,
): void {
  updatePersistedExportState({ status, result });
}

chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === 'install') {
    console.log('[LoExporter] Extension installed.');
  }
});

/**
 * Converts a Uint8Array into a base64 encoded string using chunked translation.
 */
function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode.apply(null, chunk as unknown as number[]);
  }
  return btoa(binary);
}

/**
 * Broadcasts an export progress event to any open popup listeners.
 */
function broadcastProgress(payload: ExportProgressMessage['payload']): void {
  updatePersistedExportState({ progress: payload });
  chrome.runtime.sendMessage({
    type: 'EXPORT_PROGRESS',
    payload,
  }).catch(() => {
    // Popup might be closed or inactive; ignore connection errors
  });
}

/**
 * Resolves the active browser context for the current tab.
 */
async function resolveActiveTabContext(
  tabId?: number,
  url?: string,
  frameId?: number,
): Promise<BrowserContext | null> {
  if (tabId && url) {
    return { tabId, url, frameId };
  }

  if (tabId) {
    try {
      const tab = await chrome.tabs.get(tabId);
      if (tab?.url) {
        return { tabId, url: tab.url };
      }
    } catch (err) {
      console.warn('[LoExporter] Failed to get tab by ID:', err);
    }
  }

  const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (activeTab?.id && activeTab?.url) {
    return {
      tabId: activeTab.id,
      url: activeTab.url,
    };
  }

  return null;
}

// Background message routing
chrome.runtime.onMessage.addListener((message, sender, sendResponse: (response: ExtensionResponse) => void) => {
  if (!isExtensionMessage(message)) {
    return false;
  }

  if (!isTrustedInternalSender(sender.id, chrome.runtime.id)) {
    sendResponse({
      success: false,
      error: 'Untrusted message sender.',
    });
    return true;
  }

  const rawContext = (message as { payload?: { context?: unknown } }).payload?.context;
  if (rawContext !== undefined && !isValidBrowserContext(rawContext)) {
    sendResponse({
      success: false,
      error: 'Invalid browser context.',
    });
    return true;
  }

  if (isPingRequest(message)) {
    sendResponse({
      success: true,
      status: 'pong',
      timestamp: Date.now(),
    });
    return true;
  }

  if (isGetExportStateRequest(message)) {
    void (async () => {
      let state = persistedExportState || await loadExportState();
      if (state && state.status === 'exporting' && !activeExport) {
        state = {
          ...state,
          status: 'interrupted',
          result: {
            success: false,
            cancelled: false,
            error: 'The previous export stopped when the extension worker ended. Retry the export.',
          },
          updatedAt: Date.now(),
        };
        persistedExportState = state;
        void saveExportState(state);
      }

      sendResponse({
        success: true,
        state: state || undefined,
      });
    })();
    return true;
  }

  if (isCancelExportRequest(message)) {
    const requestedTabId = message.payload?.tabId;
    const canCancel =
      activeExport !== null &&
      (requestedTabId === undefined || requestedTabId === activeExport.tabId);
    if (canCancel && activeExport) {
      activeExport.cancelled = true;
    }
    sendResponse({
      success: true,
      cancelled: canCancel,
    });
    return true;
  }

  if (isDetectPlatformRequest(message)) {
    void (async () => {
      try {
        const context = await resolveActiveTabContext(
          message.payload?.tabId,
          message.payload?.url,
          undefined,
        );
        if (!context) {
          sendResponse({
            success: false,
            detected: false,
            error: 'No active tab context available.',
          });
          return;
        }

        const isBase44 = await base44Adapter.detect(context);
        if (isBase44) {
          let metadata: ProjectMetadata | undefined;
          try {
            metadata = await base44Adapter.getProjectMetadata(context);
          } catch (err) {
            console.warn('[LoExporter] Failed to retrieve project metadata:', err);
          }

          sendResponse({
            success: true,
            detected: true,
            platform: base44Adapter.id,
            metadata,
          });
          return;
        }

        sendResponse({
          success: true,
          detected: false,
          platform: undefined,
        });
      } catch (err) {
        sendResponse({
          success: false,
          detected: false,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    })();
    return true;
  }

  if (isGetMetadataRequest(message)) {
    void (async () => {
      try {
        const context =
          message.payload?.context ||
          (await resolveActiveTabContext(message.payload?.tabId));
        if (!context) {
          sendResponse({
            success: false,
            error: 'No active tab context available.',
          });
          return;
        }

        const metadata = await base44Adapter.getProjectMetadata(context);
        sendResponse({
          success: true,
          metadata,
        });
      } catch (err) {
        sendResponse({
          success: false,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    })();
    return true;
  }

  if (isDiscoverFilesRequest(message)) {
    void (async () => {
      try {
        const context =
          message.payload.context ||
          (await resolveActiveTabContext(message.payload.tabId));
        if (!context) {
          sendResponse({
            success: false,
            error: 'No active tab context available.',
          });
          return;
        }

        const files = await base44Adapter.discoverFiles(context);
        sendResponse({
          success: true,
          files,
        });
      } catch (err) {
        sendResponse({
          success: false,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    })();
    return true;
  }

  if (isReadFileRequest(message)) {
    void (async () => {
      try {
        const context =
          message.payload.context ||
          (await resolveActiveTabContext(message.payload.tabId));
        if (!context) {
          sendResponse({
            success: false,
            error: 'No active tab context available.',
          });
          return;
        }

        const fileContent = await base44Adapter.readFile(context, message.payload.file);
        sendResponse({
          success: true,
          file: fileContent,
        });
      } catch (err) {
        sendResponse({
          success: false,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    })();
    return true;
  }

  if (isStartExportRequest(message)) {
    void (async () => {
      const startedAt = new Date().toISOString();
      let exportJob: ActiveExport | null = null;

      try {
        const context =
          message.payload?.context ||
          (await resolveActiveTabContext(message.payload?.tabId));
        if (!context) {
          sendResponse({
            success: false,
            error: 'No active tab context available.',
          });
          return;
        }

        if (activeExport) {
          sendResponse({
            success: false,
            error: 'Another export is already in progress. Wait for it to finish before starting a new export.',
          });
          return;
        }

        exportJob = {
          tabId: context.tabId,
          cancelled: false,
        };
        activeExport = exportJob;
        persistedExportState = {
          jobId: createExportJobId(),
          tabId: context.tabId,
          status: 'exporting',
          progress: {
            phase: 'discovering',
            current: 0,
            total: 100,
            percent: 5,
          },
          updatedAt: Date.now(),
        };
        void saveExportState(persistedExportState);
        const shouldCancel = (): boolean =>
          exportJob?.cancelled === true || activeExport !== exportJob;

        // 1. Verify Platform
        const isDetected = await base44Adapter.detect(context);
        if (!isDetected) {
          const response = {
            success: false,
            error: 'Active tab is not a supported Base44 project.',
          } satisfies StartExportResponse;
          finishPersistedExport('failed', response);
          sendResponse(response);
          return;
        }

        if (shouldCancel()) {
          throw new ExportCancelledError();
        }

        // 2. Discover Metadata
        broadcastProgress({
          phase: 'discovering',
          current: 0,
          total: 100,
          percent: 5,
        });

        let metadata: ProjectMetadata;
        try {
          metadata = await base44Adapter.getProjectMetadata(context);
        } catch {
          metadata = {
            platform: 'base44',
            projectName: 'Base44 Project',
            sourceUrl: context.url,
            exportedAt: startedAt,
          };
        }

        // 3. Discover File Tree
        const discoveredFiles = await base44Adapter.discoverFiles(context);
        if (discoveredFiles.length === 0) {
          const response = {
            success: false,
            error: 'No files were discovered in this Base44 project.',
          } satisfies StartExportResponse;
          finishPersistedExport('failed', response);
          sendResponse(response);
          return;
        }

        broadcastProgress({
          phase: 'discovering',
          current: discoveredFiles.length,
          total: discoveredFiles.length,
          percent: 15,
        });

        // 4. Retrieve All Files
        const filesMap = new Map<string, FileContent>();
        const fileContentsByIndex: Array<FileContent | undefined> = [];
        const resultsByIndex: Array<ExportedFileRecord | undefined> = [];
        const total = discoveredFiles.length;

        let nextIndex = 0;
        const readWorker = async (): Promise<void> => {
          while (true) {
            if (shouldCancel()) {
              throw new ExportCancelledError();
            }

            const index = nextIndex;
            nextIndex += 1;
            if (index >= total) {
              return;
            }

            const file = discoveredFiles[index];
            const currentPercent = 15 + Math.round(((index + 1) / total) * 60);

            broadcastProgress({
              phase: 'reading',
              current: index + 1,
              total,
              currentFile: file.path,
              percent: currentPercent,
            });

            if (isSecretEnvironmentFile(file.path)) {
              resultsByIndex[index] = {
                path: file.path,
                type: file.type,
                status: 'skipped',
                error: 'Skipped to protect environment secret values; variable names are reported separately.',
              };
              continue;
            }

            try {
              const content = await base44Adapter.readFile(context, file);
              if (!filesMap.has(file.path)) {
                filesMap.set(file.path, content);
              }
              fileContentsByIndex[index] = content;
              resultsByIndex[index] = {
                path: file.path,
                type: content.type,
                status: 'success',
              };
            } catch (err) {
              resultsByIndex[index] = {
                path: file.path,
                type: file.type,
                status: 'failed',
                error: err instanceof Error ? err.message : String(err),
              };
            }
          }
        };

        const workerCount = Math.min(4, total);
        await Promise.all(Array.from({ length: workerCount }, () => readWorker()));
        if (shouldCancel()) {
          throw new ExportCancelledError();
        }

        const fileContents = fileContentsByIndex.filter(
          (content): content is FileContent => content !== undefined,
        );
        const results = resultsByIndex.filter(
          (result): result is ExportedFileRecord => result !== undefined,
        );
        filesMap.clear();
        for (const content of fileContents) {
          if (!filesMap.has(content.path)) {
            filesMap.set(content.path, content);
          }
        }

        // 5. Run Platform Validation
        const normalizedProject: NormalizedProject = {
          metadata,
          files: filesMap,
          fileContents,
          results,
        };

        const validation = await base44Adapter.validateProject(normalizedProject);
        const validationMessages = [
          ...validation.warnings,
          ...validation.errors.map((error) => `Validation error: ${error}`),
        ];

        if (!validation.valid) {
          const response = {
            success: false,
            warnings: validationMessages,
            error: validation.errors.join(' '),
          } satisfies StartExportResponse;
          finishPersistedExport('failed', response);
          sendResponse(response);
          return;
        }

        // 6. Run Export Pipeline (Validation, Hashing, Manifest, Setup, ZIP)
        const pipelineResult = await runExportPipeline({
          project: normalizedProject,
          extractionMethod: base44Adapter.lastExtractionMethod,
          exporterVersion: '0.1.0',
          startedAt,
          shouldCancel,
          onProgress: (prog) => {
            const phaseWeights: Record<string, number> = {
              validating: 78,
              hashing: 84,
              'generating-manifest': 90,
              'generating-setup': 93,
              'building-zip': 96,
            };
            broadcastProgress({
              phase: prog.phase,
              current: prog.current,
              total: prog.total,
              currentFile: prog.currentFile,
              percent: phaseWeights[prog.phase] || 85,
            });
          },
        });

        if (shouldCancel()) {
          throw new ExportCancelledError();
        }

        // 7. Trigger Browser Download via Chrome Downloads API
        broadcastProgress({
          phase: 'downloading',
          current: 1,
          total: 1,
          percent: 99,
        });

        if (!isArchiveWithinDataUrlLimit(pipelineResult.zipBlob.byteLength)) {
          const response = {
            success: false,
            filename: pipelineResult.filename,
            helperDirectory: pipelineResult.helperDirectory,
            summary: pipelineResult.manifest.summary,
            error: 'The archive exceeds the 50 MB browser-download safety limit.',
          } satisfies StartExportResponse;
          finishPersistedExport('failed', response);
          sendResponse(response);
          return;
        }
        const base64Data = uint8ArrayToBase64(pipelineResult.zipBlob);
        const dataUrl = `data:application/zip;base64,${base64Data}`;

        let downloadId: number | undefined;
        try {
          downloadId = await chrome.downloads.download({
            url: dataUrl,
            filename: pipelineResult.filename,
            saveAs: true,
          });
          if (downloadId === undefined) {
            throw new Error('The browser did not return a download ID.');
          }
          await waitForDownloadCompletion(downloadId, shouldCancel);
        } catch (downloadErr) {
          console.warn('[LoExporter] chrome.downloads.download failed:', downloadErr);
          const response = {
            success: false,
            cancelled: downloadErr instanceof ExportCancelledError,
            filename: pipelineResult.filename,
            helperDirectory: pipelineResult.helperDirectory,
            summary: pipelineResult.manifest.summary,
            warnings: validationMessages,
            error: `The ZIP was built but could not be downloaded: ${
              downloadErr instanceof Error ? downloadErr.message : String(downloadErr)
            }`,
          } satisfies StartExportResponse;
          finishPersistedExport(
            downloadErr instanceof ExportCancelledError ? 'cancelled' : 'failed',
            response,
          );
          sendResponse(response);
          return;
        }

        const pipelineError = pipelineResult.success
          ? undefined
          : 'No files were successfully exported.';
        const response = {
          success: pipelineResult.success && validation.valid,
          downloadId,
          filename: pipelineResult.filename,
          helperDirectory: pipelineResult.helperDirectory,
          summary: pipelineResult.manifest.summary,
          warnings: validationMessages,
          error:
            validation.errors.length > 0
              ? validation.errors.join(' ')
              : pipelineError,
        } satisfies StartExportResponse;
        finishPersistedExport(response.success ? 'completed' : 'failed', response);
        sendResponse(response);
      } catch (err) {
        const response = {
          success: false,
          cancelled: err instanceof ExportCancelledError,
          error: err instanceof Error ? err.message : String(err),
        } satisfies StartExportResponse;
        finishPersistedExport(response.cancelled ? 'cancelled' : 'failed', response);
        sendResponse(response);
      } finally {
        if (exportJob && activeExport === exportJob) {
          activeExport = null;
        }
      }
    })();
    return true;
  }

  return false;
});
