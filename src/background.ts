import { Base44Adapter } from './adapters/base44';
import type {
  BrowserContext,
  ExportedFileRecord,
  FileContent,
  NormalizedProject,
  ProjectMetadata,
} from './adapters/types';
import { runExportPipeline } from './engine';
import {
  isCancelExportRequest,
  isDetectPlatformRequest,
  isDiscoverFilesRequest,
  isExtensionMessage,
  isGetMetadataRequest,
  isPingRequest,
  isReadFileRequest,
  isStartExportRequest,
  type ExportProgressMessage,
  type ExtensionResponse,
} from './shared/messages';

const base44Adapter = new Base44Adapter();
let isExportCancelled = false;

chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === 'install') {
    console.log('[ProjectPort] Extension installed.');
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
async function resolveActiveTabContext(tabId?: number, url?: string): Promise<BrowserContext | null> {
  if (tabId && url) {
    return { tabId, url };
  }

  if (tabId) {
    try {
      const tab = await chrome.tabs.get(tabId);
      if (tab?.url) {
        return { tabId, url: tab.url };
      }
    } catch (err) {
      console.warn('[ProjectPort] Failed to get tab by ID:', err);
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
chrome.runtime.onMessage.addListener((message, _sender, sendResponse: (response: ExtensionResponse) => void) => {
  if (!isExtensionMessage(message)) {
    return false;
  }

  if (isPingRequest(message)) {
    sendResponse({
      success: true,
      status: 'pong',
      timestamp: Date.now(),
    });
    return true;
  }

  if (isCancelExportRequest(message)) {
    isExportCancelled = true;
    sendResponse({
      success: true,
      cancelled: true,
    });
    return true;
  }

  if (isDetectPlatformRequest(message)) {
    void (async () => {
      try {
        const context = await resolveActiveTabContext(message.payload?.tabId, message.payload?.url);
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
            console.warn('[ProjectPort] Failed to retrieve project metadata:', err);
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
      isExportCancelled = false;
      const startedAt = new Date().toISOString();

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

        // 1. Verify Platform
        const isDetected = await base44Adapter.detect(context);
        if (!isDetected) {
          sendResponse({
            success: false,
            error: 'Active tab is not a supported Base44 project.',
          });
          return;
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
          sendResponse({
            success: false,
            error: 'No files were discovered in this Base44 project.',
          });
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
        const results: ExportedFileRecord[] = [];
        const total = discoveredFiles.length;

        for (let i = 0; i < total; i++) {
          if (isExportCancelled) {
            sendResponse({
              success: false,
              error: 'Export was cancelled by the user.',
            });
            return;
          }

          const file = discoveredFiles[i];
          const currentPercent = 15 + Math.round(((i + 1) / total) * 60);

          broadcastProgress({
            phase: 'reading',
            current: i + 1,
            total,
            currentFile: file.path,
            percent: currentPercent,
          });

          try {
            const content = await base44Adapter.readFile(context, file);
            filesMap.set(file.path, content);
            results.push({
              path: file.path,
              type: content.type,
              status: 'success',
            });
          } catch (err) {
            results.push({
              path: file.path,
              type: file.type,
              status: 'failed',
              error: err instanceof Error ? err.message : String(err),
            });
          }
        }

        // 5. Run Platform Validation
        const normalizedProject: NormalizedProject = {
          metadata,
          files: filesMap,
          results,
        };

        const validation = await base44Adapter.validateProject(normalizedProject);

        // 6. Run Export Pipeline (Validation, Hashing, Manifest, Setup, ZIP)
        const pipelineResult = await runExportPipeline({
          project: normalizedProject,
          extractionMethod: 'editor-model',
          exporterVersion: '0.1.0',
          startedAt,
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

        // 7. Trigger Browser Download via Chrome Downloads API
        broadcastProgress({
          phase: 'downloading',
          current: 1,
          total: 1,
          percent: 99,
        });

        const base64Data = uint8ArrayToBase64(pipelineResult.zipBlob);
        const dataUrl = `data:application/zip;base64,${base64Data}`;

        let downloadId: number | undefined;
        try {
          downloadId = await chrome.downloads.download({
            url: dataUrl,
            filename: pipelineResult.filename,
            saveAs: true,
          });
        } catch (downloadErr) {
          console.warn('[ProjectPort] chrome.downloads.download failed:', downloadErr);
        }

        sendResponse({
          success: pipelineResult.success,
          downloadId,
          filename: pipelineResult.filename,
          summary: pipelineResult.manifest.summary,
          warnings: validation.warnings,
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

  return false;
});
