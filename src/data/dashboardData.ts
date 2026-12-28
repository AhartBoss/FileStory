/**
 * Dashboard data orchestration layer.
 *
 * Chains the existing pure engines in order without duplicating calculations:
 *   raw JSON -> validateDataset -> normalizeDataset -> computeFinancialMetrics -> generateFinancialStory
 */

import sampleFilings from '../../public/sample-filings.json';
import type { FinancialMetricsResult, FinancialYearMetrics } from './metrics.ts';
import { computeFinancialMetrics } from './metrics.ts';
import { DatasetValidationError, normalizeDataset } from './normalize.ts';
import type { DataIssue, NormalizedDataset, ValidationError } from './types.ts';
import { validateDataset } from './validate.ts';
import { generateFinancialStory } from '../storytelling/story.ts';
import type { FinancialStory } from '../storytelling/types.ts';

/** Explicit error structure returned when loading or validating dashboard input fails. */
export interface DashboardLoadError {
  readonly kind: 'validation_error' | 'unexpected_error';
  readonly message: string;
  readonly validationErrors: readonly ValidationError[];
}

/** Complete validated pipeline output exposed to dashboard UI components. */
export interface DashboardData {
  readonly normalized: NormalizedDataset;
  readonly metrics: FinancialMetricsResult;
  readonly story: FinancialStory;
  readonly latestReportedYear: FinancialYearMetrics | null;
  readonly latestGrowthYear: FinancialYearMetrics | null;
  /** Previous FY directly preceding `latestGrowthYear`, used for anomaly caution checks. */
  readonly latestGrowthPreviousYear: FinancialYearMetrics | null;
  /**
   * Filing-level issues from `NormalizedDataset` that are not already covered as
   * FY-level Accounts story claims (e.g. non-ISO date format, out-of-order dates,
   * and loan repayment chronology anomalies).
   */
  readonly filingLevelIssues: readonly DataIssue[];
}

export type DashboardDataResult =
  | { readonly ok: true; readonly data: DashboardData }
  | { readonly ok: false; readonly error: DashboardLoadError };

function findLatestReportedYear(
  years: readonly FinancialYearMetrics[],
): FinancialYearMetrics | null {
  for (let i = years.length - 1; i >= 0; i--) {
    const year = years[i];
    if (!year.isMissing && year.status !== 'ambiguous' && year.revenueInr !== null) {
      return year;
    }
  }
  return null;
}

function findLatestGrowthPair(years: readonly FinancialYearMetrics[]): {
  readonly current: FinancialYearMetrics | null;
  readonly previous: FinancialYearMetrics | null;
} {
  for (let i = years.length - 1; i >= 0; i--) {
    if (years[i].revenueGrowthPct !== null) {
      return {
        current: years[i],
        previous: i > 0 ? years[i - 1] : null,
      };
    }
  }
  return { current: null, previous: null };
}

function selectFilingLevelIssues(issues: readonly DataIssue[]): DataIssue[] {
  return issues.filter(
    (issue) =>
      issue.code === 'NON_ISO_DATE_FORMAT' ||
      issue.code === 'INVALID_DATE' ||
      issue.code === 'OUT_OF_ORDER_DATE' ||
      issue.code === 'LOAN_REPAID_BEFORE_REGISTERED' ||
      (issue.financialYear === null && issue.code !== 'MIXED_UNIT_REPORTING'),
  );
}

/**
 * Runs the full FileStory pipeline on untrusted JSON input and returns an explicit
 * discriminated result instead of throwing or silently suppressing failures.
 */
export function loadDashboardData(input: unknown): DashboardDataResult {
  const validation = validateDataset(input);
  if (!validation.ok) {
    return {
      ok: false,
      error: {
        kind: 'validation_error',
        message: `Dataset validation failed with ${validation.errors.length} error(s).`,
        validationErrors: validation.errors,
      },
    };
  }

  try {
    const normalized = normalizeDataset(validation.dataset);
    const metrics = computeFinancialMetrics(normalized);
    const story = generateFinancialStory(metrics);
    const latestReportedYear = findLatestReportedYear(metrics.years);
    const { current: latestGrowthYear, previous: latestGrowthPreviousYear } =
      findLatestGrowthPair(metrics.years);
    const filingLevelIssues = selectFilingLevelIssues(normalized.issues);

    return {
      ok: true,
      data: {
        normalized,
        metrics,
        story,
        latestReportedYear,
        latestGrowthYear,
        latestGrowthPreviousYear,
        filingLevelIssues,
      },
    };
  } catch (error) {
    if (error instanceof DatasetValidationError) {
      return {
        ok: false,
        error: {
          kind: 'validation_error',
          message: error.message,
          validationErrors: error.errors,
        },
      };
    }

    return {
      ok: false,
      error: {
        kind: 'unexpected_error',
        message:
          error instanceof Error
            ? error.message
            : 'An unexpected error occurred while processing the dataset.',
        validationErrors: [],
      },
    };
  }
}

/** Loads and processes the bundled sample dataset via static Vite import. */
export function loadSampleDashboardData(): DashboardDataResult {
  return loadDashboardData(sampleFilings);
}
