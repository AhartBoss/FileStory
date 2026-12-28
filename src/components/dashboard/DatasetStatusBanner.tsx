import { CheckCircle2, FileJson2, RotateCcw, Upload, X } from 'lucide-react';
import type { DatasetSource } from '../../data/uploadParser.ts';
import { formatFileSize } from '../../data/uploadParser.ts';

export interface DatasetStatusBannerProps {
  readonly activeSource: DatasetSource;
  readonly showSuccessBanner: boolean;
  readonly successMessage: string | null;
  readonly onUploadAnother: () => void;
  readonly onResetToSample: () => void;
  readonly onDismissSuccess: () => void;
}

/** Displays active uploaded-file context, confirmation feedback, and reset controls. */
export function DatasetStatusBanner({
  activeSource,
  showSuccessBanner,
  successMessage,
  onUploadAnother,
  onResetToSample,
  onDismissSuccess,
}: DatasetStatusBannerProps) {
  if (activeSource.kind !== 'uploaded') {
    return null;
  }

  if (showSuccessBanner && successMessage) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
      >
        <div className="flex min-w-0 items-start gap-2.5">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
          <div className="min-w-0">
            <p className="font-medium text-emerald-950">{successMessage}</p>
            <p className="mt-0.5 text-xs text-emerald-800">
              All KPIs, charts, narrative sections, and warnings now reflect this local file (
              {formatFileSize(activeSource.fileSizeBytes)}).
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onUploadAnother}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-medium text-emerald-900 transition-colors hover:bg-emerald-100/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            Replace Dataset
          </button>
          <button
            type="button"
            onClick={onResetToSample}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-medium text-emerald-900 transition-colors hover:bg-emerald-100/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset to Sample
          </button>
          <button
            type="button"
            onClick={onDismissSuccess}
            aria-label="Dismiss upload success message"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-emerald-700 transition-colors hover:bg-emerald-100"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-2.5 text-xs text-blue-900">
      <div className="flex min-w-0 max-w-full flex-1 items-center gap-2">
        <FileJson2 className="h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
        <span className="truncate">
          Viewing uploaded dataset:{' '}
          <strong className="font-mono font-semibold text-blue-950">
            {activeSource.fileName}
          </strong>{' '}
          <span className="text-blue-700">({formatFileSize(activeSource.fileSizeBytes)})</span>
        </span>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onUploadAnother}
          className="inline-flex items-center gap-1.5 rounded-lg border border-blue-300 bg-white px-2.5 py-1 font-medium text-blue-900 transition-colors hover:bg-blue-100/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        >
          <Upload className="h-3 w-3" aria-hidden="true" />
          Replace Dataset
        </button>
        <button
          type="button"
          onClick={onResetToSample}
          className="inline-flex items-center gap-1.5 rounded-lg border border-blue-300 bg-white px-2.5 py-1 font-medium text-blue-900 transition-colors hover:bg-blue-100/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        >
          <RotateCcw className="h-3 w-3" aria-hidden="true" />
          Reset to Sample
        </button>
      </div>
    </div>
  );
}
