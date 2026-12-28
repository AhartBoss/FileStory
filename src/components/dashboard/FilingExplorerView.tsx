import { Eye, FilterX, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { FilingForm, NormalizedDataset, NormalizedFiling } from '../../data/types.ts';
import { Badge } from '../ui/Badge.tsx';
import { FilingDetailModal } from './FilingDetailModal.tsx';
import type { FilingExplorerFilters } from './filingExplorerModel.ts';
import {
  DEFAULT_FILING_FILTERS,
  filterFilings,
  getFilingFinancialSummary,
  getFilingStatusBadges,
  getFilingTypeOptions,
  getFinancialYearOptions,
  hasActiveFilingFilters,
  hasNonFyFilings,
} from './filingExplorerModel.ts';
import { SectionCard } from './SectionCard.tsx';

export interface FilingExplorerViewProps {
  readonly normalized: NormalizedDataset;
}

/** Searchable, filterable explorer preserving every raw filing including duplicates and revisions. */
export function FilingExplorerView({ normalized }: FilingExplorerViewProps) {
  const [filters, setFilters] = useState<FilingExplorerFilters>(DEFAULT_FILING_FILTERS);
  const [selectedFiling, setSelectedFiling] = useState<NormalizedFiling | null>(null);

  const filingTypes = useMemo(
    () => getFilingTypeOptions(normalized.filings),
    [normalized.filings],
  );
  const financialYears = useMemo(
    () => getFinancialYearOptions(normalized.filings),
    [normalized.filings],
  );
  const showNonFyOption = useMemo(
    () => hasNonFyFilings(normalized.filings),
    [normalized.filings],
  );
  const filteredFilings = useMemo(
    () => filterFilings(normalized.filings, filters),
    [normalized.filings, filters],
  );

  const filtersActive = hasActiveFilingFilters(filters);

  const handleResetFilters = () => {
    setFilters(DEFAULT_FILING_FILTERS);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">
            Filing Explorer
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Inspect every raw filing record including duplicates, superseded revisions, and
            non-ISO dates.
          </p>
        </div>
        <Badge variant="primary">
          {filteredFilings.length} of {normalized.filings.length} filings
        </Badge>
      </div>

      <SectionCard
        title="Search & Filter Filings"
        description="Filter by filing type, financial year, filing ID, or keyword (lender, director, note, issue code)."
        action={
          filtersActive ? (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              <FilterX className="h-3.5 w-3.5" aria-hidden="true" />
              Clear Filters
            </button>
          ) : undefined
        }
      >
        <div className="space-y-5">
          {/* Responsive filter controls */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1">
              <label
                htmlFor="filing-search-input"
                className="block text-xs font-medium text-slate-700"
              >
                Search
              </label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-500"
                  aria-hidden="true"
                />
                <input
                  id="filing-search-input"
                  type="search"
                  value={filters.search}
                  onChange={(event) =>
                    setFilters((prev) => ({ ...prev, search: event.target.value }))
                  }
                  placeholder="ID, lender, director, note…"
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="filing-id-filter"
                className="block text-xs font-medium text-slate-700"
              >
                Filing ID
              </label>
              <input
                id="filing-id-filter"
                type="text"
                value={filters.filingId}
                onChange={(event) =>
                  setFilters((prev) => ({ ...prev, filingId: event.target.value }))
                }
                placeholder="e.g. S1081"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="filing-type-filter"
                className="block text-xs font-medium text-slate-700"
              >
                Filing Type
              </label>
              <select
                id="filing-type-filter"
                value={filters.filingType}
                onChange={(event) =>
                  setFilters((prev) => ({
                    ...prev,
                    filingType: event.target.value as 'all' | FilingForm,
                  }))
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 focus:outline-none"
              >
                <option value="all">All filing types</option>
                {filingTypes.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="filing-fy-filter"
                className="block text-xs font-medium text-slate-700"
              >
                Financial Year
              </label>
              <select
                id="filing-fy-filter"
                value={filters.financialYear}
                onChange={(event) =>
                  setFilters((prev) => ({ ...prev, financialYear: event.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 focus:outline-none"
              >
                <option value="all">All financial years</option>
                {financialYears.map((fy) => (
                  <option key={fy} value={fy}>
                    FY {fy}
                  </option>
                ))}
                {showNonFyOption && (
                  <option value="none">No FY (event filings)</option>
                )}
              </select>
            </div>
          </div>

          {/* Empty state */}
          {filteredFilings.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-10 text-center">
              <p className="text-sm font-medium text-slate-800">
                {normalized.filings.length === 0
                  ? 'This dataset contains zero filings.'
                  : 'No filings match your current filters.'}
              </p>
              {filtersActive && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="mt-3 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  Reset filters
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Desktop & tablet table */}
              <div className="hidden overflow-x-auto rounded-lg border border-slate-200 md:block">
                <table
                  aria-label="Company filings records"
                  className="w-full min-w-[780px] text-left text-xs"
                >
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <tr>
                      <th scope="col" className="px-3.5 py-2.5 font-semibold">
                        Filing ID
                      </th>
                      <th scope="col" className="px-3.5 py-2.5 font-semibold">
                        Type
                      </th>
                      <th scope="col" className="px-3.5 py-2.5 font-semibold">
                        Filed Date
                      </th>
                      <th scope="col" className="px-3.5 py-2.5 font-semibold">
                        FY
                      </th>
                      <th scope="col" className="px-3.5 py-2.5 font-semibold">
                        Financial / Event Details
                      </th>
                      <th scope="col" className="px-3.5 py-2.5 font-semibold">
                        Unit
                      </th>
                      <th scope="col" className="px-3.5 py-2.5 font-semibold">
                        Status
                      </th>
                      <th scope="col" className="px-3.5 py-2.5 text-right font-semibold">
                        Inspect
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {filteredFilings.map((filing) => {
                      const summary = getFilingFinancialSummary(filing);
                      const badges = getFilingStatusBadges(filing);
                      const dateMismatch =
                        filing.parsedDateIso !== null &&
                        filing.parsedDateIso !== filing.originalFiledDate;

                      return (
                        <tr
                          key={`${filing.sourceIndex}-${filing.id}`}
                          className={`transition-colors hover:bg-slate-50 ${
                            filing.isDuplicate ? 'bg-amber-50/30' : ''
                          }`}
                        >
                          <td className="px-3.5 py-3 font-mono font-semibold text-slate-900">
                            {filing.id}
                          </td>
                          <td className="px-3.5 py-3 font-medium text-slate-800">
                            {filing.form}
                          </td>
                          <td className="px-3.5 py-3 font-mono text-slate-700">
                            <div>{filing.parsedDateIso ?? filing.originalFiledDate}</div>
                            {dateMismatch && (
                              <div className="text-[11px] text-amber-800">
                                Raw: {filing.originalFiledDate}
                              </div>
                            )}
                          </td>
                          <td className="px-3.5 py-3 text-slate-700">
                            {filing.financialYear ? `FY ${filing.financialYear}` : '—'}
                          </td>
                          <td className="px-3.5 py-3 text-slate-800">
                            <div className="font-medium tabular-nums">
                              {summary.primaryValue}
                            </div>
                            {summary.secondaryValue && (
                              <div className="text-[11px] text-slate-600 tabular-nums">
                                {summary.secondaryValue}
                              </div>
                            )}
                          </td>
                          <td className="px-3.5 py-3 text-slate-600">
                            {summary.declaredUnit}
                          </td>
                          <td className="px-3.5 py-3">
                            <div className="flex flex-wrap gap-1">
                              {badges.map((badge) => (
                                <Badge key={badge.label} variant={badge.variant}>
                                  {badge.label}
                                </Badge>
                              ))}
                            </div>
                          </td>
                          <td className="px-3.5 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => setSelectedFiling(filing)}
                              aria-label={`Inspect filing ${filing.id} (${filing.form})`}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-blue-50 hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                            >
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              Details
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile card layout */}
              <ul aria-label="Company filings records" className="space-y-3 md:hidden">
                {filteredFilings.map((filing) => {
                  const summary = getFilingFinancialSummary(filing);
                  const badges = getFilingStatusBadges(filing);

                  return (
                    <li
                      key={`${filing.sourceIndex}-${filing.id}`}
                      className={`rounded-xl border p-4 ${
                        filing.isDuplicate
                          ? 'border-amber-200 bg-amber-50/40'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-mono text-sm font-semibold text-slate-900">
                            {filing.id}
                          </p>
                          <p className="text-xs font-medium text-slate-700">{filing.form}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedFiling(filing)}
                          aria-label={`Inspect filing ${filing.id} (${filing.form})`}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-blue-50 hover:text-blue-700"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          Details
                        </button>
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <span className="text-slate-500">Filed:</span>{' '}
                          <span className="font-mono text-slate-800">
                            {filing.originalFiledDate}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500">FY:</span>{' '}
                          <span className="text-slate-800">
                            {filing.financialYear ? `FY ${filing.financialYear}` : '—'}
                          </span>
                        </div>
                        <div className="col-span-2">
                          <span className="text-slate-500">Values:</span>{' '}
                          <span className="font-medium text-slate-900 tabular-nums">
                            {summary.primaryValue}
                            {summary.secondaryValue ? ` · ${summary.secondaryValue}` : ''}
                          </span>
                        </div>
                        <div className="col-span-2">
                          <span className="text-slate-500">Declared unit:</span>{' '}
                          <span className="text-slate-800">{summary.declaredUnit}</span>
                        </div>
                      </div>

                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {badges.map((badge) => (
                          <Badge key={badge.label} variant={badge.variant}>
                            {badge.label}
                          </Badge>
                        ))}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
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
