/**
 * Client-side JSON upload validation, parsing, and dashboard session state helpers.
 *
 * Processing stays entirely local in the browser and reuses `loadDashboardData`,
 * which chains the existing pure engines without duplicating financial logic:
 *   validateDataset -> normalizeDataset -> computeFinancialMetrics -> generateFinancialStory
 */

import type { DashboardData, DashboardDataResult } from './dashboardData.ts';
import { loadDashboardData } from './dashboardData.ts';
import type { ValidationError } from './types.ts';

/** Maximum allowed uploaded JSON file size (5 MB). */
export const MAX_UPLOAD_FILE_BYTES = 5 * 1024 * 1024;

export type UploadErrorKind =
  | 'empty_file'
  | 'file_too_large'
  | 'invalid_file_type'
  | 'invalid_json'
  | 'validation_error'
  | 'read_error'
  | 'unexpected_error';

export interface UploadFailure {
  readonly kind: UploadErrorKind;
  readonly fileName: string;
  readonly message: string;
  readonly validationErrors: readonly ValidationError[];
}

export interface UploadSuccess {
  readonly ok: true;
  readonly fileName: string;
  readonly fileSizeBytes: number;
  readonly data: DashboardData;
}

export type UploadResult =
  | UploadSuccess
  | { readonly ok: false; readonly error: UploadFailure };

export type DatasetSource =
  | { readonly kind: 'sample' }
  | {
      readonly kind: 'uploaded';
      readonly fileName: string;
      readonly fileSizeBytes: number;
    };

export type UploadStatus = 'idle' | 'loading' | 'processing' | 'success' | 'error';

export interface DashboardSessionState {
  readonly activeSource: DatasetSource;
  readonly activeResult: DashboardDataResult;
  readonly uploadStatus: UploadStatus;
  readonly selectedFileName: string | null;
  readonly successMessage: string | null;
  readonly lastError: UploadFailure | null;
  /** True while the transient post-upload success banner should be emphasized. */
  readonly showSuccessBanner: boolean;
}

/** Minimal File-like interface enabling browser File objects and unit-test stubs. */
export interface ReadableUploadFile {
  readonly name: string;
  readonly size: number;
  readonly type?: string;
  text(): Promise<string>;
}

/** Formats byte counts into compact human-readable labels for error/status copy. */
export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/** Checks whether a filename ends with `.json` (case-insensitive). */
export function isJsonFileName(fileName: string): boolean {
  return fileName.trim().toLowerCase().endsWith('.json');
}

function isAcceptedJsonFile(file: ReadableUploadFile): boolean {
  if (isJsonFileName(file.name)) {
    return true;
  }
  const mime = (file.type ?? '').trim().toLowerCase();
  return mime === 'application/json' || mime === 'text/json';
}

function getUtf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).byteLength;
}

function makeFailure(
  kind: UploadErrorKind,
  fileName: string,
  message: string,
  validationErrors: readonly ValidationError[] = [],
): UploadResult {
  return {
    ok: false,
    error: {
      kind,
      fileName,
      message,
      validationErrors,
    },
  };
}

/**
 * Parses and processes raw JSON text through the full FileStory pipeline.
 * Never throws and never repairs malformed input.
 */
export function parseUploadedDatasetText(
  rawText: string,
  fileName: string,
  fileSizeBytes?: number,
): UploadResult {
  const effectiveBytes =
    fileSizeBytes !== undefined ? fileSizeBytes : getUtf8ByteLength(rawText);

  if (effectiveBytes > MAX_UPLOAD_FILE_BYTES) {
    return makeFailure(
      'file_too_large',
      fileName,
      `File "${fileName}" is ${formatFileSize(effectiveBytes)}, which exceeds the ${formatFileSize(MAX_UPLOAD_FILE_BYTES)} limit. Please upload a smaller JSON file.`,
    );
  }

  if (rawText.trim().length === 0) {
    return makeFailure(
      'empty_file',
      fileName,
      `File "${fileName}" is empty. Please upload a JSON file containing "note", "company", and "filings".`,
    );
  }

  // Strip a leading UTF-8 BOM without modifying JSON content.
  const textToParse = rawText.charCodeAt(0) === 0xfeff ? rawText.slice(1) : rawText;

  let parsed: unknown;
  try {
    parsed = JSON.parse(textToParse);
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'Syntax error.';
    return makeFailure(
      'invalid_json',
      fileName,
      `Could not parse "${fileName}" as valid JSON. Check for missing commas, quotes, or brackets. (${detail})`,
    );
  }

  const pipelineResult = loadDashboardData(parsed);
  if (!pipelineResult.ok) {
    const kind: UploadErrorKind =
      pipelineResult.error.kind === 'validation_error'
        ? 'validation_error'
        : 'unexpected_error';
    return makeFailure(
      kind,
      fileName,
      pipelineResult.error.message,
      pipelineResult.error.validationErrors,
    );
  }

  return {
    ok: true,
    fileName,
    fileSizeBytes: effectiveBytes,
    data: pipelineResult.data,
  };
}

/**
 * Validates file type and size before reading text from disk, then executes the
 * full FileStory pipeline locally in memory.
 */
export async function processUploadedFile(
  file: ReadableUploadFile,
): Promise<UploadResult> {
  if (!isAcceptedJsonFile(file)) {
    return makeFailure(
      'invalid_file_type',
      file.name,
      `Unsupported file type for "${file.name}". Please select a .json file.`,
    );
  }

  if (file.size > MAX_UPLOAD_FILE_BYTES) {
    return makeFailure(
      'file_too_large',
      file.name,
      `File "${file.name}" is ${formatFileSize(file.size)}, which exceeds the ${formatFileSize(MAX_UPLOAD_FILE_BYTES)} limit. Please upload a smaller JSON file.`,
    );
  }

  if (file.size === 0) {
    return makeFailure(
      'empty_file',
      file.name,
      `File "${file.name}" is empty. Please upload a JSON file containing "note", "company", and "filings".`,
    );
  }

  let rawText: string;
  try {
    rawText = await file.text();
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'Unable to read file.';
    return makeFailure(
      'read_error',
      file.name,
      `Failed to read "${file.name}". (${detail})`,
    );
  }

  return parseUploadedDatasetText(rawText, file.name, file.size);
}

/* -------------------------------------------------------------------------- */
/*                      Pure Dashboard Session Transitions                    */
/* -------------------------------------------------------------------------- */

/** Creates the initial session state pointing at the bundled sample dataset. */
export function createInitialDashboardState(
  sampleResult: DashboardDataResult,
): DashboardSessionState {
  return {
    activeSource: { kind: 'sample' },
    activeResult: sampleResult,
    uploadStatus: 'idle',
    selectedFileName: null,
    successMessage: null,
    lastError: null,
    showSuccessBanner: false,
  };
}

/** Marks a file read as in progress without replacing the active valid dataset. */
export function beginFileUpload(
  state: DashboardSessionState,
  fileName: string,
): DashboardSessionState {
  return {
    ...state,
    uploadStatus: 'loading',
    selectedFileName: fileName,
    lastError: null,
  };
}

/** Marks JSON parsing and pipeline processing as in progress. */
export function markProcessingUpload(
  state: DashboardSessionState,
): DashboardSessionState {
  return {
    ...state,
    uploadStatus: 'processing',
  };
}

/**
 * Applies an upload result to the dashboard session state.
 * - On success: switches the active dashboard to the uploaded dataset.
 * - On failure: records error details while preserving the currently displayed valid dataset.
 */
export function applyUploadResult(
  state: DashboardSessionState,
  result: UploadResult,
): DashboardSessionState {
  if (!result.ok) {
    return {
      ...state,
      uploadStatus: 'error',
      selectedFileName: result.error.fileName,
      lastError: result.error,
      successMessage: null,
      showSuccessBanner: false,
    };
  }

  const companyLabel = result.data.normalized.company.trim();
  const yearCount = result.data.metrics.summary.totalYears;
  const filingCount = result.data.normalized.filings.length;
  const periodText = result.data.story.periodRange
    ? `, ${result.data.story.periodRange}`
    : '';

  return {
    activeSource: {
      kind: 'uploaded',
      fileName: result.fileName,
      fileSizeBytes: result.fileSizeBytes,
    },
    activeResult: { ok: true, data: result.data },
    uploadStatus: 'success',
    selectedFileName: result.fileName,
    successMessage: `Loaded "${result.fileName}" — ${companyLabel} (${filingCount} ${filingCount === 1 ? 'filing' : 'filings'}, ${yearCount} financial ${yearCount === 1 ? 'year' : 'years'}${periodText}).`,
    lastError: null,
    showSuccessBanner: true,
  };
}

/** Restores the bundled sample dataset and clears transient upload messages. */
export function resetToSampleDataset(
  sampleResult: DashboardDataResult,
): DashboardSessionState {
  return createInitialDashboardState(sampleResult);
}

/** Clears the modal error state without changing the active dataset. */
export function clearUploadError(
  state: DashboardSessionState,
): DashboardSessionState {
  if (state.uploadStatus !== 'error' && state.lastError === null) {
    return state;
  }
  return {
    ...state,
    uploadStatus: state.activeSource.kind === 'uploaded' ? 'success' : 'idle',
    lastError: null,
  };
}

/** Dismisses the transient green confirmation message while keeping the uploaded dataset active. */
export function dismissSuccessBanner(
  state: DashboardSessionState,
): DashboardSessionState {
  if (!state.showSuccessBanner) {
    return state;
  }
  return {
    ...state,
    showSuccessBanner: false,
  };
}
