import {
  AlertCircle,
  CheckCircle2,
  FileJson2,
  Loader2,
  Lock,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import type { ChangeEvent, DragEvent } from 'react';
import { useId, useRef, useState } from 'react';
import type {
  DatasetSource,
  UploadFailure,
  UploadStatus,
} from '../../data/uploadParser.ts';
import { formatFileSize, MAX_UPLOAD_FILE_BYTES } from '../../data/uploadParser.ts';
import { Badge } from '../ui/Badge.tsx';
import { useModalFocusTrap } from '../ui/useModalFocusTrap.ts';

export interface UploadFilingsModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly onFileSelected: (file: File) => void;
  readonly onResetToSample: () => void;
  readonly uploadStatus: UploadStatus;
  readonly selectedFileName: string | null;
  readonly lastError: UploadFailure | null;
  readonly activeSource: DatasetSource;
}

const MAX_DISPLAYED_ERRORS = 40;

const ERROR_KIND_LABELS: Record<UploadFailure['kind'], string> = {
  empty_file: 'Empty File',
  file_too_large: 'File Too Large',
  invalid_file_type: 'Invalid File Type',
  invalid_json: 'Invalid JSON Syntax',
  validation_error: 'Schema Validation Failed',
  read_error: 'File Read Error',
  unexpected_error: 'Processing Error',
};

function formatReceivedValue(value: unknown): string {
  if (value === undefined) return 'undefined';
  if (value === null) return 'null';
  if (typeof value === 'string') {
    const clipped = value.length > 60 ? `${value.slice(0, 60)}…` : value;
    return `"${clipped}"`;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  try {
    const serialized = JSON.stringify(value);
    return serialized.length > 60 ? `${serialized.slice(0, 60)}…` : serialized;
  } catch {
    return typeof value;
  }
}

/** Accessible drag-and-drop and file-picker modal for local JSON filing uploads. */
export function UploadFilingsModal({
  open,
  onClose,
  onFileSelected,
  onResetToSample,
  uploadStatus,
  selectedFileName,
  lastError,
  activeSource,
}: UploadFilingsModalProps) {
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const chooseButtonRef = useRef<HTMLButtonElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const isBusy = uploadStatus === 'loading' || uploadStatus === 'processing';

  useModalFocusTrap({
    open,
    containerRef: dialogRef,
    initialFocusRef: chooseButtonRef,
    onEscape: onClose,
    disableEscape: isBusy,
  });

  if (!open) {
    return null;
  }

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Clear input value so selecting the same file again after fixing errors still triggers change.
    event.target.value = '';
    if (file) {
      onFileSelected(file);
    }
  };

  const handleDragEnter = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (!isBusy) {
      setIsDragging(true);
    }
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (!isBusy && !isDragging) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    // Only clear drag highlight when leaving the dropzone itself, not moving between child nodes.
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setIsDragging(false);
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
    if (isBusy) return;

    const file = event.dataTransfer.files?.[0];
    if (file) {
      onFileSelected(file);
    }
  };

  const validationErrors = lastError?.validationErrors ?? [];
  const displayedErrors = validationErrors.slice(0, MAX_DISPLAYED_ERRORS);
  const hiddenErrorCount = Math.max(0, validationErrors.length - displayedErrors.length);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[1px]"
      onClick={() => {
        if (!isBusy) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        tabIndex={-1}
        className="flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl focus:outline-none"
        onClick={(event) => event.stopPropagation()}
      >
        {/* Modal header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2 id={titleId} className="text-base font-semibold text-slate-900 sm:text-lg">
              Upload Company Filings JSON
            </h2>
            <p id={descriptionId} className="mt-0.5 text-xs text-slate-500 sm:text-sm">
              Select a `.json` file matching the FileStory filings schema to generate a
              dashboard locally.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isBusy}
            aria-label="Close upload dialog"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5 sm:px-6">
          <input
            ref={inputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileChange}
            className="sr-only"
            aria-label="Choose JSON filings file"
            disabled={isBusy}
          />

          {/* Drop zone */}
          <div
            onDragEnter={handleDragEnter}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-5 py-8 text-center transition-colors ${
              isDragging
                ? 'border-blue-500 bg-blue-50'
                : isBusy
                  ? 'border-slate-200 bg-slate-50'
                  : 'border-slate-300 bg-slate-50/70 hover:border-blue-400 hover:bg-blue-50/30'
            }`}
          >
            {isBusy ? (
              <div role="status" aria-live="polite" className="flex flex-col items-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-100 text-blue-600">
                  <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
                </div>
                <p className="mt-3 text-sm font-semibold text-slate-900">
                  {uploadStatus === 'loading'
                    ? 'Reading file…'
                    : 'Validating and generating dashboard…'}
                </p>
                {selectedFileName && (
                  <p className="mt-1 max-w-sm truncate font-mono text-xs text-slate-600">
                    {selectedFileName}
                  </p>
                )}
              </div>
            ) : (
              <>
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-blue-600">
                  <Upload className="h-5 w-5" aria-hidden="true" />
                </div>
                <p className="mt-3 text-sm font-medium text-slate-900">
                  {isDragging ? 'Drop your JSON file here' : 'Drag and drop a .json file here'}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  or browse from your computer (max {formatFileSize(MAX_UPLOAD_FILE_BYTES)})
                </p>
                <button
                  ref={chooseButtonRef}
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  className="mt-4 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                >
                  <FileJson2 className="h-4 w-4" aria-hidden="true" />
                  <span>Choose JSON File</span>
                </button>
              </>
            )}
          </div>

          {/* Selected file summary when idle or after error */}
          {selectedFileName && !isBusy && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
              <div className="flex min-w-0 items-center gap-2">
                <FileJson2 className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                <span className="truncate font-mono text-slate-800">{selectedFileName}</span>
              </div>
              {lastError ? (
                <Badge variant="negative">Failed</Badge>
              ) : (
                <Badge variant="positive">
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  Loaded
                </Badge>
              )}
            </div>
          )}

          {/* Error state with structured validation details */}
          {lastError && !isBusy && (
            <div
              role="alert"
              aria-live="assertive"
              className="space-y-3 rounded-xl border border-red-200 bg-red-50/70 p-4"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-red-900">
                      {ERROR_KIND_LABELS[lastError.kind]}
                    </p>
                    {validationErrors.length > 0 && (
                      <Badge variant="negative">
                        {validationErrors.length}{' '}
                        {validationErrors.length === 1 ? 'error' : 'errors'}
                      </Badge>
                    )}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-red-800">
                    {lastError.message}
                  </p>
                  <p className="mt-1.5 text-[11px] font-medium text-red-700">
                    Your currently displayed dataset has not been replaced.
                  </p>
                </div>
              </div>

              {displayedErrors.length > 0 && (
                <ul className="max-h-48 space-y-2 overflow-y-auto rounded-lg border border-red-200 bg-white p-2.5">
                  {displayedErrors.map((err, index) => (
                    <li
                      key={`${err.path}-${err.code}-${index}`}
                      className="rounded-md bg-slate-50 px-2.5 py-2 text-xs text-slate-700"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono font-semibold text-slate-900">
                          {err.path}
                        </span>
                        <span className="rounded bg-red-50 px-1.5 py-0.5 font-mono text-[10px] text-red-700">
                          {err.code}
                        </span>
                      </div>
                      <p className="mt-1 text-slate-600">{err.message}</p>
                      {err.receivedValue !== undefined && (
                        <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                          Received: {formatReceivedValue(err.receivedValue)}
                        </p>
                      )}
                    </li>
                  ))}
                  {hiddenErrorCount > 0 && (
                    <li className="px-2 py-1 text-center text-xs font-medium text-slate-500">
                      + {hiddenErrorCount} more validation error(s) not shown
                    </li>
                  )}
                </ul>
              )}
            </div>
          )}

          {/* Local processing privacy notice */}
          <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
            <p>
              Processed locally in your browser. Filings are never transmitted to any external
              service, and malformed values are never silently repaired.
            </p>
          </div>
        </div>

        {/* Modal footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5 sm:px-6">
          <div>
            {activeSource.kind === 'uploaded' && (
              <button
                type="button"
                onClick={onResetToSample}
                disabled={isBusy}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset to Sample Dataset
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isBusy}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
