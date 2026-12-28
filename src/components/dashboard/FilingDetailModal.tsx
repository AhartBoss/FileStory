import { AlertTriangle, FileCode2, FileText, X } from 'lucide-react';
import { useId, useRef } from 'react';
import type { DataIssue, NormalizedFiling } from '../../data/types.ts';
import { Badge } from '../ui/Badge.tsx';
import { useModalFocusTrap } from '../ui/useModalFocusTrap.ts';
import {
  formatRawFilingJson,
  getFilingDetailRows,
  getFilingStatusBadges,
  getRelatedIssues,
} from './filingExplorerModel.ts';

export interface FilingDetailModalProps {
  readonly filing: NormalizedFiling | null;
  readonly allIssues: readonly DataIssue[];
  readonly onClose: () => void;
}

/** Accessible filing detail dialog showing declared values, normalized audit metadata, and raw JSON. */
export function FilingDetailModal({
  filing,
  allIssues,
  onClose,
}: FilingDetailModalProps) {
  const titleId = useId();
  const descId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useModalFocusTrap({
    open: filing !== null,
    containerRef: dialogRef,
    initialFocusRef: closeButtonRef,
    onEscape: onClose,
  });

  if (!filing) {
    return null;
  }

  const badges = getFilingStatusBadges(filing);
  const detailRows = getFilingDetailRows(filing);
  const relatedIssues = getRelatedIssues(filing, allIssues);
  const rawJson = formatRawFilingJson(filing);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-[1px] sm:p-4"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        tabIndex={-1}
        className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl focus:outline-none"
        onClick={(event) => event.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <FileText className="h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
              <h2 id={titleId} className="text-base font-semibold text-slate-900 sm:text-lg">
                {filing.form} · <span className="font-mono">{filing.id}</span>
              </h2>
            </div>
            <p id={descId} className="mt-0.5 text-xs text-slate-500">
              Source record index {filing.sourceIndex} · Original declared values preserved
              without modification.
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {badges.map((badge) => (
                <Badge key={badge.label} variant={badge.variant}>
                  {badge.label}
                </Badge>
              ))}
            </div>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close filing details dialog"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
          {/* Metadata grid */}
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <dt className="text-[11px] font-medium tracking-wide text-slate-500 uppercase">
                Filing Date (Original)
              </dt>
              <dd className="mt-1 font-mono text-sm font-medium text-slate-900">
                {filing.originalFiledDate}
              </dd>
              {filing.parsedDateIso && filing.parsedDateIso !== filing.originalFiledDate && (
                <dd className="mt-0.5 text-xs text-amber-800">
                  Parsed ISO: <span className="font-mono">{filing.parsedDateIso}</span> (
                  {filing.dateFormat})
                </dd>
              )}
              {filing.parsedDateIso === null && (
                <dd className="mt-0.5 text-xs text-red-700">Unrecognized or invalid date</dd>
              )}
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <dt className="text-[11px] font-medium tracking-wide text-slate-500 uppercase">
                Financial Year
              </dt>
              <dd className="mt-1 text-sm font-medium text-slate-900">
                {filing.financialYear ? `FY ${filing.financialYear}` : 'Not applicable (event filing)'}
              </dd>
              {filing.note && (
                <dd className="mt-0.5 text-xs text-slate-600">Note: {filing.note}</dd>
              )}
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <dt className="text-[11px] font-medium tracking-wide text-slate-500 uppercase">
                Revision Status
              </dt>
              <dd className="mt-1 text-sm font-medium capitalize text-slate-900">
                {filing.revisionStatus}
              </dd>
              {filing.supersedesSourceIndex !== null && (
                <dd className="mt-0.5 text-xs text-slate-600">
                  Supersedes sourceIndex {filing.supersedesSourceIndex}
                </dd>
              )}
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <dt className="text-[11px] font-medium tracking-wide text-slate-500 uppercase">
                Duplicate Status
              </dt>
              <dd className="mt-1 text-sm font-medium text-slate-900">
                {filing.isDuplicate ? 'Duplicate record (preserved)' : 'Canonical / unique'}
              </dd>
              {filing.duplicateOfSourceIndex !== null && (
                <dd className="mt-0.5 text-xs text-slate-600">
                  Duplicate of sourceIndex {filing.duplicateOfSourceIndex}
                </dd>
              )}
            </div>
          </dl>

          {/* Declared vs Normalized values */}
          <section aria-label="Declared and normalized values" className="space-y-2.5">
            <h3 className="text-xs font-semibold tracking-wide text-slate-600 uppercase">
              Declared Values
            </h3>
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full min-w-[360px] text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th scope="col" className="px-3 py-2 font-semibold">
                      Field
                    </th>
                    <th scope="col" className="px-3 py-2 font-semibold">
                      Original Declared
                    </th>
                    <th scope="col" className="px-3 py-2 font-semibold">
                      Normalized INR
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {detailRows.map((row) => (
                    <tr key={row.label}>
                      <th scope="row" className="px-3 py-2 font-medium text-slate-700">
                        {row.label}
                      </th>
                      <td className="px-3 py-2 font-mono text-slate-900">{row.declared}</td>
                      <td className="px-3 py-2 font-mono text-slate-600">
                        {row.normalized ?? '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Related issues */}
          {relatedIssues.length > 0 && (
            <section aria-label="Related data quality warnings" className="space-y-2.5">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-amber-800 uppercase">
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                Associated Data Quality Flags ({relatedIssues.length})
              </h3>
              <ul className="space-y-2">
                {relatedIssues.map((issue, index) => (
                  <li
                    key={`${issue.code}-${index}`}
                    className="rounded-lg border border-amber-200 bg-amber-50/60 p-3 text-xs leading-relaxed text-amber-950"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-900">
                        {issue.code}
                      </span>
                      <span className="capitalize text-amber-800">
                        {issue.kind.replace('_', ' ')} · {issue.severity}
                      </span>
                    </div>
                    <p className="mt-1">{issue.message}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Raw unmodified JSON */}
          <section aria-label="Raw filing JSON" className="space-y-2">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-600 uppercase">
              <FileCode2 className="h-3.5 w-3.5" aria-hidden="true" />
              Raw Source Filing Record
            </h3>
            <pre className="max-h-64 overflow-auto rounded-lg border border-slate-200 bg-slate-900 p-3.5 font-mono text-xs leading-relaxed text-slate-100">
              {rawJson}
            </pre>
          </section>
        </div>

        {/* Footer */}
        <div className="flex justify-end border-t border-slate-100 bg-slate-50 px-5 py-3 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
