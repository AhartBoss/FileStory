/**
 * Deterministic financial metrics engine for FileStory.
 *
 * Accepts a `NormalizedDataset` and computes year-over-year metrics, trend series,
 * and transparent rule-based observations without mutating input records, inventing
 * missing values, or replacing flagged anomalies with estimates.
 *
 * Presentation formatting (currency symbols, rounding, unit abbreviations) is kept
 * separate from numeric outputs so UI layers control display precision.
 */

import type {
  AccountsTimelineEntry,
  DataIssue,
  DataIssueCode,
  NormalizedDataset,
  TimelineEntryStatus,
} from './types.ts';

export type TrendDirection = 'increase' | 'decrease' | 'flat' | 'unavailable';

export type ProfitTransition =
  | 'loss_to_profit'
  | 'profit_to_loss'
  | 'continued_profit'
  | 'continued_loss'
  | 'breakeven'
  | 'unavailable';

export type ObservationCategory =
  | 'revenue_trend'
  | 'profit_transition'
  | 'profit_margin'
  | 'missing_data'
  | 'data_quality';

/** Calculated financial metrics for a single financial-year timeline entry. */
export interface FinancialYearMetrics {
  readonly financialYear: string;
  readonly previousFinancialYear: string | null;
  readonly status: TimelineEntryStatus;
  readonly isMissing: boolean;
  readonly activeFilingId: string | null;
  readonly revenueInr: number | null;
  readonly profitInr: number | null;
  /** YoY revenue growth % vs previous contiguous FY; null if missing or previous revenue <= 0. */
  readonly revenueGrowthPct: number | null;
  /** Net profit margin % = (profit / revenue) * 100; null if missing or revenue === 0. */
  readonly netProfitMarginPct: number | null;
  /** Absolute profit/loss change in INR (current - previous); null if either year is missing. */
  readonly profitChangeInr: number | null;
  /** Change in net profit margin in percentage points; null if either margin is unavailable. */
  readonly marginChangePctPoints: number | null;
  readonly profitTransition: ProfitTransition;
  readonly revenueDirection: TrendDirection;
  readonly issueCodes: readonly DataIssueCode[];
  readonly hasAnomaly: boolean;
}

/** Single chart-ready data point preserving missing years as `null` gaps. */
export interface TrendSeriesPoint {
  readonly financialYear: string;
  readonly valueInr: number | null;
  readonly status: TimelineEntryStatus;
  readonly isMissing: boolean;
  readonly activeFilingId: string | null;
  readonly issueCodes: readonly DataIssueCode[];
  readonly hasAnomaly: boolean;
}

/** Rule-based, deterministic narrative observation backed by numeric values. */
export interface FinancialObservation {
  readonly id: string;
  readonly category: ObservationCategory;
  readonly title: string;
  readonly explanation: string;
  readonly financialYears: readonly string[];
  readonly supportingValues: Readonly<Record<string, number | null>>;
  readonly issueCodes: readonly DataIssueCode[];
}

export interface FinancialMetricsSummary {
  readonly totalYears: number;
  readonly reportedYears: number;
  readonly missingYears: readonly string[];
  readonly ambiguousYears: readonly string[];
  readonly flaggedYears: readonly string[];
}

export interface FinancialMetricsResult {
  readonly company: string;
  readonly sourceNote: string;
  readonly years: readonly FinancialYearMetrics[];
  readonly revenueTrend: readonly TrendSeriesPoint[];
  readonly profitTrend: readonly TrendSeriesPoint[];
  readonly observations: readonly FinancialObservation[];
  readonly summary: FinancialMetricsSummary;
}

/* -------------------------------------------------------------------------- */
/*                         Pure Calculation Helpers                           */
/* -------------------------------------------------------------------------- */

function isFiniteOrNull(value: number | null): value is number {
  return value !== null && Number.isFinite(value);
}

/** ((current - previous) / previous) * 100; null when missing or previous <= 0. */
export function calculateRevenueGrowthPct(
  currentRevenueInr: number | null,
  previousRevenueInr: number | null,
): number | null {
  if (!isFiniteOrNull(currentRevenueInr) || !isFiniteOrNull(previousRevenueInr)) {
    return null;
  }
  if (previousRevenueInr <= 0) {
    return null;
  }
  const growth = ((currentRevenueInr - previousRevenueInr) / previousRevenueInr) * 100;
  return Number.isFinite(growth) ? growth : null;
}

/** (profit / revenue) * 100; null when missing or revenue === 0. */
export function calculateNetProfitMarginPct(
  profitInr: number | null,
  revenueInr: number | null,
): number | null {
  if (!isFiniteOrNull(profitInr) || !isFiniteOrNull(revenueInr)) {
    return null;
  }
  if (revenueInr === 0) {
    return null;
  }
  const margin = (profitInr / revenueInr) * 100;
  return Number.isFinite(margin) ? margin : null;
}

/** currentProfit - previousProfit; null when either value is missing. */
export function calculateProfitChangeInr(
  currentProfitInr: number | null,
  previousProfitInr: number | null,
): number | null {
  if (!isFiniteOrNull(currentProfitInr) || !isFiniteOrNull(previousProfitInr)) {
    return null;
  }
  const diff = currentProfitInr - previousProfitInr;
  return Number.isFinite(diff) ? diff : null;
}

function classifyRevenueDirection(growthPct: number | null): TrendDirection {
  if (growthPct === null) return 'unavailable';
  if (growthPct > 0) return 'increase';
  if (growthPct < 0) return 'decrease';
  return 'flat';
}

function classifyProfitTransition(
  currentProfitInr: number | null,
  previousProfitInr: number | null,
): ProfitTransition {
  if (!isFiniteOrNull(currentProfitInr) || !isFiniteOrNull(previousProfitInr)) {
    return 'unavailable';
  }
  if (previousProfitInr < 0 && currentProfitInr > 0) return 'loss_to_profit';
  if (previousProfitInr > 0 && currentProfitInr < 0) return 'profit_to_loss';
  if (previousProfitInr > 0 && currentProfitInr > 0) return 'continued_profit';
  if (previousProfitInr < 0 && currentProfitInr < 0) return 'continued_loss';
  return 'breakeven';
}

function getAnomalyIssueCodes(issues: readonly DataIssue[]): Set<DataIssueCode> {
  const codes = new Set<DataIssueCode>();
  for (const issue of issues) {
    if (issue.kind === 'potential_anomaly') {
      codes.add(issue.code);
    }
  }
  return codes;
}

function getEntryMetrics(
  entry: AccountsTimelineEntry,
  prevEntry: AccountsTimelineEntry | null,
  prevMetrics: FinancialYearMetrics | null,
  anomalyCodes: ReadonlySet<DataIssueCode>,
): FinancialYearMetrics {
  const revenueInr = entry.revenue?.valueInr ?? null;
  const profitInr = entry.profit?.valueInr ?? null;
  const prevRevenueInr = prevEntry?.revenue?.valueInr ?? null;
  const prevProfitInr = prevEntry?.profit?.valueInr ?? null;

  const revenueGrowthPct = calculateRevenueGrowthPct(revenueInr, prevRevenueInr);
  const netProfitMarginPct = calculateNetProfitMarginPct(profitInr, revenueInr);
  const profitChangeInr = calculateProfitChangeInr(profitInr, prevProfitInr);
  const marginChangePctPoints =
    netProfitMarginPct !== null && prevMetrics?.netProfitMarginPct !== null && prevMetrics !== null
      ? netProfitMarginPct - prevMetrics.netProfitMarginPct
      : null;

  const hasAnomaly = entry.issueCodes.some((code) => anomalyCodes.has(code));

  return {
    financialYear: entry.financialYear,
    previousFinancialYear: prevEntry?.financialYear ?? null,
    status: entry.status,
    isMissing: entry.isMissing,
    activeFilingId: entry.activeAccounts?.id ?? null,
    revenueInr,
    profitInr,
    revenueGrowthPct,
    netProfitMarginPct,
    profitChangeInr,
    marginChangePctPoints,
    profitTransition: classifyProfitTransition(profitInr, prevProfitInr),
    revenueDirection: classifyRevenueDirection(revenueGrowthPct),
    issueCodes: entry.issueCodes,
    hasAnomaly,
  };
}

function uniqueCodes(
  ...groups: readonly (readonly DataIssueCode[])[]
): DataIssueCode[] {
  const seen = new Set<DataIssueCode>();
  for (const group of groups) {
    for (const code of group) {
      seen.add(code);
    }
  }
  return [...seen];
}

function buildPlainNumber(value: number): string {
  return value.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

function buildObservations(
  years: readonly FinancialYearMetrics[],
  dataset: NormalizedDataset,
): FinancialObservation[] {
  const observations: FinancialObservation[] = [];

  for (let i = 0; i < years.length; i++) {
    const curr = years[i];
    const prev = i > 0 ? years[i - 1] : null;

    if (curr.isMissing) {
      observations.push({
        id: `missing-fy-${curr.financialYear}`,
        category: 'missing_data',
        title: `Missing Accounts filing for FY ${curr.financialYear}`,
        explanation: `No Accounts filing exists for FY ${curr.financialYear}. Financial metrics for this period and year-over-year comparisons relying on it remain null rather than zero.`,
        financialYears: [curr.financialYear],
        supportingValues: {
          revenueInr: null,
          profitInr: null,
        },
        issueCodes: curr.issueCodes,
      });
      continue;
    }

    if (curr.hasAnomaly) {
      const anomalyIssues = dataset.issues.filter(
        (issue) =>
          issue.kind === 'potential_anomaly' &&
          issue.financialYear === curr.financialYear,
      );
      for (const issue of anomalyIssues) {
        observations.push({
          id: `anomaly-${curr.financialYear}-${issue.code}`,
          category: 'data_quality',
          title: `Reporting anomaly flagged in FY ${curr.financialYear}`,
          explanation: `${issue.message} Metrics keep the declared normalized figures (${curr.revenueInr !== null ? `${buildPlainNumber(curr.revenueInr)} INR revenue` : 'null revenue'}) without substitution.`,
          financialYears: [curr.financialYear],
          supportingValues: {
            revenueInr: curr.revenueInr,
            profitInr: curr.profitInr,
          },
          issueCodes: [issue.code],
        });
      }
    }

    const pairCodes = prev
      ? uniqueCodes(
          prev.issueCodes.filter((c) => c === 'SUSPECTED_UNIT_MISMATCH'),
          curr.issueCodes.filter((c) => c === 'SUSPECTED_UNIT_MISMATCH'),
        )
      : [];
    const affectedByUnitAnomaly = pairCodes.includes('SUSPECTED_UNIT_MISMATCH');
    const anomalyCaveat = affectedByUnitAnomaly
      ? ' Caution: a suspected unit mismatch affects one of the compared years, so this change may reflect reporting scale rather than underlying performance.'
      : '';

    if (prev && curr.revenueGrowthPct !== null) {
      if (curr.revenueDirection === 'increase') {
        observations.push({
          id: `rev-growth-${curr.financialYear}`,
          category: 'revenue_trend',
          title: `Revenue increased in FY ${curr.financialYear}`,
          explanation: `Declared revenue rose by ${buildPlainNumber(curr.revenueGrowthPct)}% from FY ${prev.financialYear} to FY ${curr.financialYear}.${anomalyCaveat}`,
          financialYears: [prev.financialYear, curr.financialYear],
          supportingValues: {
            previousRevenueInr: prev.revenueInr,
            currentRevenueInr: curr.revenueInr,
            revenueGrowthPct: curr.revenueGrowthPct,
          },
          issueCodes: pairCodes,
        });
      } else if (curr.revenueDirection === 'decrease') {
        observations.push({
          id: `rev-growth-${curr.financialYear}`,
          category: 'revenue_trend',
          title: `Revenue declined in FY ${curr.financialYear}`,
          explanation: `Declared revenue fell by ${buildPlainNumber(Math.abs(curr.revenueGrowthPct))}% from FY ${prev.financialYear} to FY ${curr.financialYear}.${anomalyCaveat}`,
          financialYears: [prev.financialYear, curr.financialYear],
          supportingValues: {
            previousRevenueInr: prev.revenueInr,
            currentRevenueInr: curr.revenueInr,
            revenueGrowthPct: curr.revenueGrowthPct,
          },
          issueCodes: pairCodes,
        });
      }
    }

    if (prev && curr.profitTransition === 'loss_to_profit') {
      observations.push({
        id: `profit-transition-${curr.financialYear}`,
        category: 'profit_transition',
        title: `Moved from loss to profit in FY ${curr.financialYear}`,
        explanation: `The company moved from a loss of ${buildPlainNumber(Math.abs(prev.profitInr ?? 0))} INR in FY ${prev.financialYear} to a profit of ${buildPlainNumber(curr.profitInr ?? 0)} INR in FY ${curr.financialYear} (change of +${buildPlainNumber(curr.profitChangeInr ?? 0)} INR). Conventional profit growth percentage is omitted across a sign change.${anomalyCaveat}`,
        financialYears: [prev.financialYear, curr.financialYear],
        supportingValues: {
          previousProfitInr: prev.profitInr,
          currentProfitInr: curr.profitInr,
          profitChangeInr: curr.profitChangeInr,
        },
        issueCodes: pairCodes,
      });
    } else if (prev && curr.profitTransition === 'profit_to_loss') {
      observations.push({
        id: `profit-transition-${curr.financialYear}`,
        category: 'profit_transition',
        title: `Moved from profit to loss in FY ${curr.financialYear}`,
        explanation: `The company moved from a profit of ${buildPlainNumber(prev.profitInr ?? 0)} INR in FY ${prev.financialYear} to a loss of ${buildPlainNumber(Math.abs(curr.profitInr ?? 0))} INR in FY ${curr.financialYear} (change of ${buildPlainNumber(curr.profitChangeInr ?? 0)} INR). Conventional profit growth percentage is omitted across a sign change.${anomalyCaveat}`,
        financialYears: [prev.financialYear, curr.financialYear],
        supportingValues: {
          previousProfitInr: prev.profitInr,
          currentProfitInr: curr.profitInr,
          profitChangeInr: curr.profitChangeInr,
        },
        issueCodes: pairCodes,
      });
    }

    if (prev && curr.marginChangePctPoints !== null && curr.marginChangePctPoints !== 0) {
      const improved = curr.marginChangePctPoints > 0;
      observations.push({
        id: `profit-margin-${curr.financialYear}`,
        category: 'profit_margin',
        title: `Profit margin ${improved ? 'improved' : 'deteriorated'} in FY ${curr.financialYear}`,
        explanation: `Net profit margin moved from ${buildPlainNumber(prev.netProfitMarginPct ?? 0)}% in FY ${prev.financialYear} to ${buildPlainNumber(curr.netProfitMarginPct ?? 0)}% in FY ${curr.financialYear} (${improved ? '+' : ''}${buildPlainNumber(curr.marginChangePctPoints)} percentage points).${anomalyCaveat}`,
        financialYears: [prev.financialYear, curr.financialYear],
        supportingValues: {
          previousMarginPct: prev.netProfitMarginPct,
          currentMarginPct: curr.netProfitMarginPct,
          marginChangePctPoints: curr.marginChangePctPoints,
        },
        issueCodes: pairCodes,
      });
    }
  }

  return observations;
}

/* -------------------------------------------------------------------------- */
/*                                Public API                                  */
/* -------------------------------------------------------------------------- */

/**
 * Computes deterministic YoY financial metrics, trend series, and rule-based
 * observations directly from a `NormalizedDataset`.
 */
export function computeFinancialMetrics(
  dataset: NormalizedDataset,
): FinancialMetricsResult {
  const anomalyCodes = getAnomalyIssueCodes(dataset.issues);
  const years: FinancialYearMetrics[] = [];

  for (let i = 0; i < dataset.accountsTimeline.length; i++) {
    const entry = dataset.accountsTimeline[i];
    const prevEntry = i > 0 ? dataset.accountsTimeline[i - 1] : null;
    const prevMetrics = i > 0 ? years[i - 1] : null;
    years.push(getEntryMetrics(entry, prevEntry, prevMetrics, anomalyCodes));
  }

  const revenueTrend: TrendSeriesPoint[] = years.map((year) => ({
    financialYear: year.financialYear,
    valueInr: year.revenueInr,
    status: year.status,
    isMissing: year.isMissing,
    activeFilingId: year.activeFilingId,
    issueCodes: year.issueCodes,
    hasAnomaly: year.hasAnomaly,
  }));

  const profitTrend: TrendSeriesPoint[] = years.map((year) => ({
    financialYear: year.financialYear,
    valueInr: year.profitInr,
    status: year.status,
    isMissing: year.isMissing,
    activeFilingId: year.activeFilingId,
    issueCodes: year.issueCodes,
    hasAnomaly: year.hasAnomaly,
  }));

  const observations = buildObservations(years, dataset);

  const missingYears = years
    .filter((year) => year.isMissing)
    .map((year) => year.financialYear);
  const ambiguousYears = years
    .filter((year) => year.status === 'ambiguous')
    .map((year) => year.financialYear);
  const flaggedYears = years
    .filter((year) => year.hasAnomaly)
    .map((year) => year.financialYear);

  return {
    company: dataset.company,
    sourceNote: dataset.sourceNote,
    years,
    revenueTrend,
    profitTrend,
    observations,
    summary: {
      totalYears: years.length,
      reportedYears: years.length - missingYears.length,
      missingYears,
      ambiguousYears,
      flaggedYears,
    },
  };
}
