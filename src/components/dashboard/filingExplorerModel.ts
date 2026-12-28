/**
 * Pure filtering, search, and display helpers for the Filing Explorer.
 * Preserves raw declared values and units without mutating or recalculating source data.
 */

import type { DataIssue, FilingForm, NormalizedFiling } from '../../data/types.ts';
import { formatInrFull } from '../../utils/format.ts';
import type { BadgeVariant } from '../ui/Badge.tsx';

export interface FilingExplorerFilters {
  readonly search: string;
  readonly filingType: 'all' | FilingForm;
  readonly financialYear: 'all' | 'none' | string;
  readonly filingId: string;
}

export const DEFAULT_FILING_FILTERS: FilingExplorerFilters = {
  search: '',
  filingType: 'all',
  financialYear: 'all',
  filingId: '',
};

export interface FilingFinancialSummary {
  readonly primaryValue: string;
  readonly secondaryValue: string | null;
  readonly declaredUnit: string;
}

export interface FilingStatusBadge {
  readonly label: string;
  readonly variant: BadgeVariant;
}

export interface FilingDetailRow {
  readonly label: string;
  readonly declared: string;
  readonly normalized: string | null;
}

function formatDeclaredNumber(value: number | null, unit: string | null): string {
  if (value === null || !Number.isFinite(value)) {
    return 'Unavailable';
  }
  const formatted = new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 4,
  }).format(value);
  return unit ? `${formatted} ${unit}` : formatted;
}

/** Extracts distinct filing form types in sorted order for the type filter dropdown. */
export function getFilingTypeOptions(
  filings: readonly NormalizedFiling[],
): readonly FilingForm[] {
  const unique = new Set<FilingForm>();
  for (const filing of filings) {
    unique.add(filing.form);
  }
  return [...unique].sort();
}

/** Extracts distinct financial year labels in chronological order for the FY filter dropdown. */
export function getFinancialYearOptions(
  filings: readonly NormalizedFiling[],
): readonly string[] {
  const unique = new Set<string>();
  for (const filing of filings) {
    if (filing.financialYear !== null) {
      unique.add(filing.financialYear);
    }
  }
  return [...unique].sort();
}

/** Returns true when a dataset contains at least one filing without a financial year. */
export function hasNonFyFilings(filings: readonly NormalizedFiling[]): boolean {
  return filings.some((filing) => filing.financialYear === null);
}

function buildSearchableText(filing: NormalizedFiling): string {
  const parts: string[] = [
    filing.id,
    filing.form,
    filing.originalFiledDate,
    filing.parsedDateIso ?? '',
    filing.financialYear ?? '',
    filing.note ?? '',
    filing.revisionStatus,
    filing.isDuplicate ? 'duplicate' : '',
    ...filing.issueCodes,
  ];

  const raw = filing.raw;
  switch (raw.form) {
    case 'Incorporation':
      parts.push(...raw.directors);
      break;
    case 'Loan registered':
    case 'Loan repaid':
      parts.push(raw.lender);
      break;
    case 'Director left':
    case 'Director joined':
      parts.push(raw.name);
      break;
    case 'Accounts':
      parts.push(raw.unit);
      break;
    case 'Annual return':
    case 'Share allotment':
      break;
  }

  return parts.join(' ').toLowerCase();
}

/** Filters normalized filings (preserving duplicates and revisions) without mutating order. */
export function filterFilings(
  filings: readonly NormalizedFiling[],
  filters: FilingExplorerFilters,
): readonly NormalizedFiling[] {
  const searchQuery = filters.search.trim().toLowerCase();
  const idQuery = filters.filingId.trim().toLowerCase();

  return filings.filter((filing) => {
    if (filters.filingType !== 'all' && filing.form !== filters.filingType) {
      return false;
    }

    if (filters.financialYear === 'none') {
      if (filing.financialYear !== null) return false;
    } else if (
      filters.financialYear !== 'all' &&
      filing.financialYear !== filters.financialYear
    ) {
      return false;
    }

    if (idQuery.length > 0 && !filing.id.toLowerCase().includes(idQuery)) {
      return false;
    }

    if (searchQuery.length > 0 && !buildSearchableText(filing).includes(searchQuery)) {
      return false;
    }

    return true;
  });
}

/** Formats concise relevant financial value & declared unit for table/card display. */
export function getFilingFinancialSummary(
  filing: NormalizedFiling,
): FilingFinancialSummary {
  const raw = filing.raw;

  switch (raw.form) {
    case 'Accounts':
      return {
        primaryValue: `Rev: ${formatDeclaredNumber(raw.revenue, null)}`,
        secondaryValue: `Profit: ${formatDeclaredNumber(raw.profit, null)}`,
        declaredUnit: raw.unit,
      };
    case 'Incorporation':
      return {
        primaryValue: `Capital: ${formatInrFull(raw.capital_inr)}`,
        secondaryValue: `${raw.directors.length} ${raw.directors.length === 1 ? 'director' : 'directors'}`,
        declaredUnit: 'INR',
      };
    case 'Share allotment':
      return {
        primaryValue: `Raised: ${formatInrFull(raw.raised_inr)}`,
        secondaryValue:
          raw.shares !== null
            ? `${new Intl.NumberFormat('en-IN').format(raw.shares)} shares`
            : 'Shares: Unavailable',
        declaredUnit: 'INR',
      };
    case 'Loan registered':
    case 'Loan repaid':
      return {
        primaryValue: formatInrFull(raw.amount_inr),
        secondaryValue: `Lender: ${raw.lender}`,
        declaredUnit: 'INR',
      };
    case 'Annual return':
      return {
        primaryValue:
          raw.shareholders !== null
            ? `${new Intl.NumberFormat('en-IN').format(raw.shareholders)} shareholders`
            : 'Shareholders: Unavailable',
        secondaryValue: null,
        declaredUnit: '—',
      };
    case 'Director left':
    case 'Director joined':
      return {
        primaryValue: raw.name,
        secondaryValue: null,
        declaredUnit: '—',
      };
  }
}

/** Builds transparent revision, duplicate, and issue status badges for a filing. */
export function getFilingStatusBadges(
  filing: NormalizedFiling,
): readonly FilingStatusBadge[] {
  const badges: FilingStatusBadge[] = [];

  if (filing.isDuplicate) {
    badges.push({ label: 'Duplicate', variant: 'warning' });
  }

  switch (filing.revisionStatus) {
    case 'revised':
      badges.push({ label: 'Revised', variant: 'primary' });
      break;
    case 'superseded':
      badges.push({ label: 'Superseded', variant: 'neutral' });
      break;
    case 'ambiguous':
      badges.push({ label: 'Ambiguous', variant: 'negative' });
      break;
    case 'active':
      badges.push({ label: 'Active', variant: 'positive' });
      break;
    case 'none':
      if (!filing.isDuplicate) {
        badges.push({ label: 'Recorded', variant: 'neutral' });
      }
      break;
  }

  if (filing.issueCodes.includes('SUSPECTED_UNIT_MISMATCH')) {
    badges.push({ label: 'Unit Mismatch', variant: 'warning' });
  } else if (filing.issueCodes.includes('LOAN_REPAID_BEFORE_REGISTERED')) {
    badges.push({ label: 'Chronology Flag', variant: 'warning' });
  } else if (filing.issueCodes.includes('NON_ISO_DATE_FORMAT')) {
    badges.push({ label: 'Date Format', variant: 'warning' });
  } else if (filing.issueCodes.includes('INVALID_DATE')) {
    badges.push({ label: 'Invalid Date', variant: 'negative' });
  }

  return badges;
}

/** Builds detailed declared-vs-normalized field rows for the filing detail inspector. */
export function getFilingDetailRows(
  filing: NormalizedFiling,
): readonly FilingDetailRow[] {
  const raw = filing.raw;

  switch (raw.form) {
    case 'Accounts':
      return [
        {
          label: 'Revenue',
          declared: formatDeclaredNumber(raw.revenue, raw.unit),
          normalized: formatInrFull(filing.revenue?.valueInr ?? null),
        },
        {
          label: 'Profit / Loss',
          declared: formatDeclaredNumber(raw.profit, raw.unit),
          normalized: formatInrFull(filing.profit?.valueInr ?? null),
        },
        {
          label: 'Declared Unit',
          declared: raw.unit,
          normalized: 'Normalized to INR for analysis',
        },
      ];
    case 'Incorporation':
      return [
        {
          label: 'Paid-up Capital',
          declared: formatInrFull(raw.capital_inr),
          normalized: formatInrFull(filing.monetaryAmount?.valueInr ?? null),
        },
        {
          label: 'Initial Directors',
          declared: raw.directors.length > 0 ? raw.directors.join(', ') : 'None listed',
          normalized: null,
        },
      ];
    case 'Share allotment':
      return [
        {
          label: 'Amount Raised',
          declared: formatInrFull(raw.raised_inr),
          normalized: formatInrFull(filing.monetaryAmount?.valueInr ?? null),
        },
        {
          label: 'Shares Allotted',
          declared:
            raw.shares !== null
              ? new Intl.NumberFormat('en-IN').format(raw.shares)
              : 'Unavailable',
          normalized: null,
        },
      ];
    case 'Loan registered':
    case 'Loan repaid':
      return [
        {
          label: 'Loan Amount',
          declared: formatInrFull(raw.amount_inr),
          normalized: formatInrFull(filing.monetaryAmount?.valueInr ?? null),
        },
        {
          label: 'Lender',
          declared: raw.lender,
          normalized: null,
        },
      ];
    case 'Annual return':
      return [
        {
          label: 'Shareholders',
          declared:
            raw.shareholders !== null
              ? new Intl.NumberFormat('en-IN').format(raw.shareholders)
              : 'Unavailable',
          normalized: null,
        },
      ];
    case 'Director left':
    case 'Director joined':
      return [
        {
          label: 'Director Name',
          declared: raw.name,
          normalized: null,
        },
      ];
  }
}

/** Finds all normalized dataset issues affecting a specific raw filing index. */
export function getRelatedIssues(
  filing: NormalizedFiling,
  issues: readonly DataIssue[],
): readonly DataIssue[] {
  return issues.filter((issue) =>
    issue.affectedSourceIndices.includes(filing.sourceIndex),
  );
}

/** Serializes the unmodified raw source record for transparent inspection. */
export function formatRawFilingJson(filing: NormalizedFiling): string {
  return JSON.stringify(filing.raw, null, 2);
}

/** Returns true when any Filing Explorer filter is currently active. */
export function hasActiveFilingFilters(filters: FilingExplorerFilters): boolean {
  return (
    filters.search.trim().length > 0 ||
    filters.filingType !== 'all' ||
    filters.financialYear !== 'all' ||
    filters.filingId.trim().length > 0
  );
}
