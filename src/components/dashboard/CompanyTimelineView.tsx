import {
  AlertTriangle,
  Building2,
  CalendarX2,
  Eye,
  FileText,
  Landmark,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { NormalizedDataset, NormalizedFiling } from '../../data/types.ts';
import { Badge } from '../ui/Badge.tsx';
import type { TimelineCategory } from './companyTimelineModel.ts';
import {
  buildCompanyTimeline,
  filterCompanyTimeline,
} from './companyTimelineModel.ts';
import { FilingDetailModal } from './FilingDetailModal.tsx';
import { getFilingStatusBadges } from './filingExplorerModel.ts';
import { SectionCard } from './SectionCard.tsx';

export interface CompanyTimelineViewProps {
  readonly normalized: NormalizedDataset;
}

const CATEGORY_OPTIONS: ReadonlyArray<{
  readonly id: TimelineCategory;
  readonly label: string;
}> = [
  { id: 'all', label: 'All Events' },
  { id: 'financials', label: 'Financials' },
  { id: 'capital_loans', label: 'Capital & Loans' },
  { id: 'governance', label: 'Governance' },
  { id: 'gaps', label: 'Missing Data' },
];

function getCategoryIcon(category: TimelineCategory) {
  switch (category) {
    case 'financials':
      return FileText;
    case 'capital_loans':
      return Landmark;
    case 'governance':
      return Building2;
    case 'gaps':
      return CalendarX2;
    case 'all':
      return FileText;
  }
}

/** Chronological corporate and financial filings timeline including missing-FY gaps. */
export function CompanyTimelineView({ normalized }: CompanyTimelineViewProps) {
  const [category, setCategory] = useState<TimelineCategory>('all');
  const [selectedFiling, setSelectedFiling] = useState<NormalizedFiling | null>(null);

  const allItems = useMemo(() => buildCompanyTimeline(normalized), [normalized]);
  const visibleItems = useMemo(
    () => filterCompanyTimeline(allItems, category),
    [allItems, category],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">
            Company Timeline
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Chronological view of deduplicated filings, revisions, governance changes, and
            missing financial years.
          </p>
        </div>
        <Badge variant="primary">{visibleItems.length} events</Badge>
      </div>

      <SectionCard
        title="Chronological Filing History"
        description="Sorted by normalized ISO filing date. Exact duplicate entries are omitted here; inspect them in Filing Explorer."
      >
        <div className="space-y-5">
          {/* Category filter pills */}
          <div
            role="group"
            aria-label="Filter timeline events by category"
            className="flex flex-wrap gap-2"
          >
            {CATEGORY_OPTIONS.map((option) => {
              const active = option.id === category;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setCategory(option.id)}
                  aria-pressed={active}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                    active
                      ? 'bg-blue-600 text-white'
                      : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          {visibleItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-10 text-center text-sm text-slate-600">
              No timeline events found for this filter.
            </div>
          ) : (
            <ol className="relative space-y-3 border-l-2 border-slate-200 pl-5 sm:pl-6">
              {visibleItems.map((item) => {
                const Icon = getCategoryIcon(item.category);
                const badges = item.filing ? getFilingStatusBadges(item.filing) : [];

                return (
                  <li key={item.id} className="relative">
                    <span
                      aria-hidden="true"
                      className={`absolute top-3.5 -left-[29px] flex h-5 w-5 items-center justify-center rounded-full ring-4 ring-white sm:-left-[33px] ${
                        item.kind === 'missing_fy'
                          ? 'bg-slate-200 text-slate-700'
                          : item.hasWarning
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-blue-100 text-blue-700'
                      }`}
                    >
                      {item.hasWarning && item.kind !== 'missing_fy' ? (
                        <AlertTriangle className="h-3 w-3" />
                      ) : (
                        <Icon className="h-3 w-3" />
                      )}
                    </span>

                    <div
                      className={`rounded-xl border p-4 ${
                        item.kind === 'missing_fy'
                          ? 'border-dashed border-slate-300 bg-slate-50/80'
                          : item.hasWarning
                            ? 'border-amber-200 bg-amber-50/40'
                            : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-700">
                              {item.displayDate}
                            </span>
                            {item.financialYear && item.kind !== 'missing_fy' && (
                              <span className="text-[11px] font-medium text-slate-600">
                                FY {item.financialYear}
                              </span>
                            )}
                          </div>
                          <h3 className="mt-1.5 text-sm font-semibold text-slate-900">
                            {item.title}
                          </h3>
                        </div>

                        {item.filing && (
                          <button
                            type="button"
                            onClick={() => setSelectedFiling(item.filing)}
                            aria-label={`Inspect filing ${item.filing.id}`}
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-blue-50 hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                          >
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            Inspect
                          </button>
                        )}
                      </div>

                      <p className="mt-1.5 text-xs leading-relaxed text-slate-600 sm:text-sm">
                        {item.subtitle}
                      </p>

                      {item.kind === 'missing_fy' ? (
                        <div className="mt-2.5">
                          <Badge variant="warning">Missing Data</Badge>
                        </div>
                      ) : (
                        badges.length > 0 && (
                          <div className="mt-2.5 flex flex-wrap gap-1.5">
                            {badges.map((badge) => (
                              <Badge key={badge.label} variant={badge.variant}>
                                {badge.label}
                              </Badge>
                            ))}
                          </div>
                        )
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </SectionCard>

      <FilingDetailModal
        filing={selectedFiling}
        allIssues={normalized.issues}
        onClose={() => setSelectedFiling(null)}
      />
    </div>
  );
}
