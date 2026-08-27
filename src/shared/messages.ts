import type {
  BrowserContext,
  FileContent,
  ProjectFile,
  ProjectMetadata,
} from '../adapters/types';

export type {
  BrowserContext,
  FileContent,
  ProjectFile,
  ProjectMetadata,
};

// ==========================================
// Message Request & Response Definitions
// ==========================================

export interface DetectPlatformRequest {
  type: 'DETECT_PLATFORM';
  payload?: {
    tabId?: number;
    url?: string;
  };
}

export interface DetectPlatformResponse {
  success: boolean;
  detected: boolean;
  platform?: string;
  metadata?: ProjectMetadata;
  error?: string;
}

export interface GetMetadataRequest {
  type: 'GET_METADATA';
  payload?: {
    tabId?: number;
    context?: BrowserContext;
  };
}

export interface GetMetadataResponse {
  success: boolean;
  metadata?: ProjectMetadata;
  error?: string;
}

export interface DiscoverFilesRequest {
  type: 'DISCOVER_FILES';
  payload: {
    tabId?: number;
    platform?: string;
    context?: BrowserContext;
  };
}

export interface DiscoverFilesResponse {
  success: boolean;
  files?: ProjectFile[];
  error?: string;
}

export interface ReadFileRequest {
  type: 'READ_FILE';
  payload: {
    tabId?: number;
    file: ProjectFile;
    context?: BrowserContext;
  };
}

export interface ReadFileResponse {
  success: boolean;
  file?: FileContent;
  error?: string;
}

export interface StartExportRequest {
  type: 'START_EXPORT';
  payload?: {
    tabId?: number;
    context?: BrowserContext;
  };
}

export interface StartExportResponse {
  success: boolean;
  cancelled?: boolean;
  downloadId?: number;
  filename?: string;
  helperDirectory?: string;
  summary?: {
    discovered: number;
    succeeded: number;
    failed: number;
    skipped: number;
    totalBytes: number;
  };
  warnings?: string[];
  error?: string;
}

export interface CancelExportRequest {
  type: 'CANCEL_EXPORT';
  payload?: {
    tabId?: number;
  };
}

export interface CancelExportResponse {
  success: boolean;
  cancelled: boolean;
}

export interface GetExportStateRequest {
  type: 'GET_EXPORT_STATE';
}

export interface GetExportStateResponse {
  success: boolean;
  state?: {
    jobId: string;
    tabId: number;
    status: 'exporting' | 'completed' | 'failed' | 'cancelled' | 'interrupted';
    progress?: ExportProgressMessage['payload'];
    result?: StartExportResponse;
    updatedAt: number;
  };
  error?: string;
}

export interface ExportProgressMessage {
  type: 'EXPORT_PROGRESS';
  payload: {
    phase: 'discovering' | 'reading' | 'validating' | 'hashing' | 'generating-manifest' | 'generating-setup' | 'building-zip' | 'downloading';
    current: number;
    total: number;
    currentFile?: string;
    percent: number;
  };
}

export interface PingRequest {
  type: 'PING';
  payload?: {
    timestamp?: number;
  };
}

export interface PingResponse {
  success: boolean;
  status: string;
  timestamp: number;
}

// ==========================================
// Union Types
// ==========================================

export type ExtensionMessage =
  | DetectPlatformRequest
  | GetMetadataRequest
  | DiscoverFilesRequest
  | ReadFileRequest
  | StartExportRequest
  | CancelExportRequest
  | GetExportStateRequest
  | ExportProgressMessage
  | PingRequest;

export type ExtensionResponse =
  | DetectPlatformResponse
  | GetMetadataResponse
  | DiscoverFilesResponse
  | ReadFileResponse
  | StartExportResponse
  | CancelExportResponse
  | GetExportStateResponse
  | PingResponse;

// ==========================================
// Type Guards
// ==========================================

export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function isExtensionMessage(msg: unknown): msg is ExtensionMessage {
  if (!isObject(msg) || typeof msg.type !== 'string') {
    return false;
  }
  return (
    msg.type === 'DETECT_PLATFORM' ||
    msg.type === 'GET_METADATA' ||
    msg.type === 'DISCOVER_FILES' ||
    msg.type === 'READ_FILE' ||
    msg.type === 'START_EXPORT' ||
    msg.type === 'CANCEL_EXPORT' ||
    msg.type === 'GET_EXPORT_STATE' ||
    msg.type === 'EXPORT_PROGRESS' ||
    msg.type === 'PING'
  );
}

export function isDetectPlatformRequest(msg: unknown): msg is DetectPlatformRequest {
  return isObject(msg) && msg.type === 'DETECT_PLATFORM';
}

export function isGetMetadataRequest(msg: unknown): msg is GetMetadataRequest {
  return isObject(msg) && msg.type === 'GET_METADATA';
}

export function isDiscoverFilesRequest(msg: unknown): msg is DiscoverFilesRequest {
  return isObject(msg) && msg.type === 'DISCOVER_FILES' && isObject(msg.payload);
}

export function isReadFileRequest(msg: unknown): msg is ReadFileRequest {
  return (
    isObject(msg) &&
    msg.type === 'READ_FILE' &&
    isObject(msg.payload) &&
    isObject((msg.payload as Record<string, unknown>).file)
  );
}

export function isStartExportRequest(msg: unknown): msg is StartExportRequest {
  return isObject(msg) && msg.type === 'START_EXPORT';
}

export function isCancelExportRequest(msg: unknown): msg is CancelExportRequest {
  return isObject(msg) && msg.type === 'CANCEL_EXPORT';
}

export function isGetExportStateRequest(msg: unknown): msg is GetExportStateRequest {
  return isObject(msg) && msg.type === 'GET_EXPORT_STATE';
}

export function isExportProgressMessage(msg: unknown): msg is ExportProgressMessage {
  return isObject(msg) && msg.type === 'EXPORT_PROGRESS' && isObject(msg.payload);
}

export function isPingRequest(msg: unknown): msg is PingRequest {
  return isObject(msg) && msg.type === 'PING';
}
