import type {
  BrowserContext,
  FileContent,
  ProjectFile,
  ProjectMetadata,
} from '../adapters/types';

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
  | PingRequest;

export type ExtensionResponse =
  | DetectPlatformResponse
  | GetMetadataResponse
  | DiscoverFilesResponse
  | ReadFileResponse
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

export function isPingRequest(msg: unknown): msg is PingRequest {
  return isObject(msg) && msg.type === 'PING';
}
