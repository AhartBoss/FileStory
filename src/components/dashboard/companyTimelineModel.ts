/**
 * Pure chronological timeline builder combining deduplicated filings with
 * explicit missing-FY gap markers from `NormalizedDataset`.
 */

import type {
  AccountsTimelineEntry,
  FilingForm,
  NormalizedDataset,
  NormalizedFiling,
} from '../../data/types.ts';
import { formatInrFull } from '../../utils/format.ts';

export type TimelineCategory =
  | 'all'
  | 'financials'
  | 'capital_loans'
  | 'governance'
  | 'gaps';

export interface CompanyTimelineItem {
  readonly id: string;
  readonly kind: 'filing' | 'missing_fy';
  readonly category: Exclude<TimelineCategory, 'all'>;
  readonly sortDate: string;
  readonly displayDate: string;
  readonly title: string;
  readonly subtitle: string;
  readonly financialYear: string | null;
  readonly filing: NormalizedFiling | null;
  readonly hasWarning: boolean;
}

function classifyFilingCategory(
  form: FilingForm,
): Exclude<TimelineCategory, 'all' | 'gaps'> {
  if (form === 'Accounts' || form === 'Annual return') {
    return 'financials';
  }
  if (form === 'Share allotment' || form === 'Loan registered' || form === 'Loan repaid') {
    return 'capital_loans';
  }
  return 'governance';
}

function estimateMissingFySortDate(financialYear: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(financialYear);
  if (!match) return '9999-12-31';
  const endYear = Number(match[1]) + 1;
  // Place missing FY around typical annual Accounts filing window (end of FY + Oct).
  return `${endYear}-10-31`;
}

function buildFilingSubtitle(filing: NormalizedFiling): string {
  const raw = filing.raw;
  switch (raw.form) {
    case 'Accounts':
      return `Declared revenue: ${raw.revenue ?? 'Unavailable'} ${raw.unit}, profit: ${raw.profit ?? 'Unavailable'} ${raw.unit}${raw.note ? ` (${raw.note})` : ''}`;
    case 'Annual return':
      return raw.shareholders !== null
        ? `Shareholders reported: ${raw.shareholders}`
        : 'Shareholder count unavailable';
    case 'Incorporation':
      return `Initial directors: ${raw.directors.join(', ')} · Capital: ${formatInrFull(raw.capital_inr)}`;
    case 'Share allotment':
      return `${raw.shares !== null ? new Intl.NumberFormat('en-IN').format(raw.shares) : 'Unavailable'} shares allotted · Raised ${formatInrFull(raw.raised_inr)}`;
    case 'Loan registered':
      return `Lender: ${raw.lender} · ${formatInrFull(raw.amount_inr)}`;
    case 'Loan repaid':
      return `Lender: ${raw.lender} · ${formatInrFull(raw.amount_inr)}`;
    case 'Director joined':
      return `${raw.name} joined the board`;
    case 'Director left':
      return `${raw.name} left the board`;
  }
}

function missingEntryToItem(entry: AccountsTimelineEntry): CompanyTimelineItem {
  return {
    id: `missing-fy-${entry.financialYear}`,
    kind: 'missing_fy',
    category: 'gaps',
    sortDate: estimateMissingFySortDate(entry.financialYear),
    displayDate: `FY ${entry.financialYear}`,
    title: `Missing Accounts Filing (FY ${entry.financialYear})`,
    subtitle:
      'No Accounts filing was recorded for this financial year. Revenue and profit remain unavailable (never set to zero).',
    financialYear: entry.financialYear,
    filing: null,
    hasWarning: true,
  };
}

/** Builds a chronologically ordered company timeline including explicit missing-FY gaps. */
export function buildCompanyTimeline(
  normalized: NormalizedDataset,
): readonly CompanyTimelineItem[] {
  const items: CompanyTimelineItem[] = normalized.uniqueFilings.map((filing) => ({
    id: `filing-${filing.sourceIndex}-${filing.id}`,
    kind: 'filing',
    category: classifyFilingCategory(filing.form),
    sortDate: filing.parsedDateIso ?? '9999-12-31',
    displayDate: filing.parsedDateIso ?? filing.originalFiledDate,
    title: `${filing.form} (${filing.id})`,
    subtitle: buildFilingSubtitle(filing),
    financialYear: filing.financialYear,
    filing,
    hasWarning: filing.issueCodes.some(
      (code) =>
        code === 'SUSPECTED_UNIT_MISMATCH' ||
        code === 'LOAN_REPAID_BEFORE_REGISTERED' ||
        code === 'NON_ISO_DATE_FORMAT' ||
        code === 'INVALID_DATE',
    ),
  }));

  for (const entry of normalized.accountsTimeline) {
    if (entry.isMissing) {
      items.push(missingEntryToItem(entry));
    }
  }

  return items.sort((a, b) => {
    if (a.sortDate !== b.sortDate) {
      return a.sortDate < b.sortDate ? -1 : 1;
    }
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

/** Filters timeline entries by category. */
export function filterCompanyTimeline(
  items: readonly CompanyTimelineItem[],
  category: TimelineCategory,
): readonly CompanyTimelineItem[] {
  if (category === 'all') {
    return items;
  }
  return items.filter((item) => item.category === category);
}
