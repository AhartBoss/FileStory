import { CalendarRange, FileJson2, Menu, Upload } from 'lucide-react';
import type { BadgeVariant } from '../ui/Badge.tsx';
import { Badge } from '../ui/Badge.tsx';

export interface HeaderProps {
  readonly companyName: string;
  readonly reportingPeriod: string;
  readonly statusLabel?: string;
  readonly statusVariant?: BadgeVariant;
  readonly sourceMode?: 'sample' | 'uploaded';
  readonly uploadedFileName?: string;
  readonly mobileMenuOpen?: boolean;
  readonly onOpenMobileMenu: () => void;
  readonly onUploadClick?: () => void;
}

/** Top application header displaying dataset context and the upload/replace action. */
export function Header({
  companyName,
  reportingPeriod,
  statusLabel,
  statusVariant = 'primary',
  sourceMode = 'sample',
  uploadedFileName,
  mobileMenuOpen = false,
  onOpenMobileMenu,
  onUploadClick,
}: HeaderProps) {
  const buttonLabel = sourceMode === 'uploaded' ? 'Replace Dataset' : 'Upload Filings';

  return (
    <header className="sticky top-0 z-20 flex min-h-16 flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 sm:px-6 lg:px-8">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-expanded={mobileMenuOpen}
          aria-controls="primary-navigation-drawer"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 lg:hidden"
          aria-label="Open navigation menu"
        >
          <Menu className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="max-w-full truncate text-base font-semibold tracking-tight text-slate-900 sm:text-lg">
              {companyName}
            </h1>
            {statusLabel && (
              <Badge variant={statusVariant} className="whitespace-nowrap">
                {statusLabel}
              </Badge>
            )}
          </div>

          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-600">
            <p className="flex items-center gap-1.5">
              <CalendarRange className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{reportingPeriod}</span>
            </p>
            {sourceMode === 'uploaded' && uploadedFileName && (
              <p className="hidden items-center gap-1 truncate sm:flex">
                <FileJson2 className="h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden="true" />
                <span className="truncate font-mono text-[11px] text-slate-700">
                  {uploadedFileName}
                </span>
              </p>
            )}
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={onUploadClick}
        disabled={!onUploadClick}
        title={
          onUploadClick
            ? sourceMode === 'uploaded'
              ? 'Replace the currently loaded JSON filings dataset'
              : 'Upload a company filings JSON dataset'
            : 'Upload unavailable'
        }
        className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600 sm:px-3.5 sm:text-sm"
      >
        <Upload className="h-4 w-4" aria-hidden="true" />
        <span>{buttonLabel}</span>
      </button>
    </header>
  );
}
