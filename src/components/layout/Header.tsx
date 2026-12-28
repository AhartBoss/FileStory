import { CalendarRange, Menu, Upload } from 'lucide-react';
import type { BadgeVariant } from '../ui/Badge.tsx';
import { Badge } from '../ui/Badge.tsx';

export interface HeaderProps {
  readonly companyName: string;
  readonly reportingPeriod: string;
  readonly statusLabel?: string;
  readonly statusVariant?: BadgeVariant;
  readonly onOpenMobileMenu: () => void;
  readonly onUploadClick?: () => void;
}

/** Top application header displaying dataset context and the upload-filings action. */
export function Header({
  companyName,
  reportingPeriod,
  statusLabel,
  statusVariant = 'primary',
  onOpenMobileMenu,
  onUploadClick,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-20 flex min-h-16 flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900 lg:hidden"
          aria-label="Open navigation menu"
        >
          <Menu className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="truncate text-base font-semibold tracking-tight text-slate-900 sm:text-lg">
              {companyName}
            </h1>
            {statusLabel && <Badge variant={statusVariant}>{statusLabel}</Badge>}
          </div>

          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
            <CalendarRange className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{reportingPeriod}</span>
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={onUploadClick}
        disabled={!onUploadClick}
        title={
          onUploadClick
            ? 'Upload a company filings JSON dataset'
            : 'File upload will be implemented in a future stage'
        }
        className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600 disabled:hover:bg-slate-300"
      >
        <Upload className="h-4 w-4" aria-hidden="true" />
        <span>Upload Filings</span>
      </button>
    </header>
  );
}
