/**
 * Pure presentation view-model builders for the 4 dashboard KPI cards.
 * Keeps display decisions (such as withholding unreliable headline percentages)
 * separate from calculation engines and cleanly unit-testable without DOM mocks.
 */

import type { DashboardData } from '../../data/dashboardData.ts';
import type { FinancialYearMetrics } from '../../data/metrics.ts';
import {
  formatInrFull,
  formatInrLakhs,
  formatPercent,
  formatSignedPercent,
} from '../../utils/format.ts';
import type { BadgeVariant } from '../ui/Badge.tsx';

export type KpiIconId =
  | 'revenue'
  | 'profit'
  | 'loss'
  | 'margin'
  | 'growth'
  | 'warning';

export type KpiIconTone = 'blue' | 'emerald' | 'amber' | 'red' | 'slate';

export interface KpiViewModel {
  readonly id: 'latest-revenue' | 'net-profit' | 'net-profit-margin' | 'revenue-growth';
  readonly label: string;
  readonly value: string;
  readonly valueTone: 'default' | 'warning';
  readonly statusLabel: string;
  readonly statusVariant: BadgeVariant;
  readonly caption: string;
  readonly detail?: string;
  readonly tooltip?: string;
  readonly iconId: KpiIconId;
  readonly iconTone: KpiIconTone;
}

function hasSuspectedUnitMismatch(year: FinancialYearMetrics | null): boolean {
  return year !== null && year.issueCodes.includes('SUSPECTED_UNIT_MISMATCH');
}

function buildVerificationClause(
  current: FinancialYearMetrics,
  previous: FinancialYearMetrics | null,
  currentFlagged: boolean,
  previousFlagged: boolean,
): string {
  if (previousFlagged && currentFlagged && previous) {
    return `Both base year FY ${previous.financialYear} and FY ${current.financialYear} reported units/values require verification.`;
  }
  if (previousFlagged && previous) {
    return `Base-year FY ${previous.financialYear} reported unit/value requires verification.`;
  }
  return `FY ${current.financialYear} reported unit/value requires verification.`;
}

/** Builds the Revenue Growth KPI view model while preserving underlying `revenueGrowthPct`. */
export function buildRevenueGrowthKpi(
  latestGrowthYear: FinancialYearMetrics | null,
  latestGrowthPreviousYear: FinancialYearMetrics | null,
): KpiViewModel {
  const rawGrowth = latestGrowthYear?.revenueGrowthPct ?? null;

  if (!latestGrowthYear || rawGrowth === null) {
    return {
      id: 'revenue-growth',
      label: 'Revenue Growth',
      value: 'Unavailable',
      valueTone: 'default',
      statusLabel: 'Unavailable',
      statusVariant: 'neutral',
      caption: 'No comparable YoY pair',
      iconId: 'growth',
      iconTone: 'slate',
    };
  }

  const formattedGrowth = formatSignedPercent(rawGrowth);
  const comparisonCaption = latestGrowthPreviousYear
    ? `FY ${latestGrowthYear.financialYear} vs FY ${latestGrowthPreviousYear.financialYear}`
    : `FY ${latestGrowthYear.financialYear}`;

  const currentFlagged = hasSuspectedUnitMismatch(latestGrowthYear);
  const previousFlagged = hasSuspectedUnitMismatch(latestGrowthPreviousYear);

  if (currentFlagged || previousFlagged) {
    const verificationClause = buildVerificationClause(
      latestGrowthYear,
      latestGrowthPreviousYear,
      currentFlagged,
      previousFlagged,
    );
    const detailText = `${formattedGrowth} (calculated from declared figures). ${verificationClause}`;

    return {
      id: 'revenue-growth',
      label: 'Revenue Growth',
      value: 'Comparison unreliable',
      valueTone: 'warning',
      statusLabel: 'Unit Mismatch',
      statusVariant: 'warning',
      caption: comparisonCaption,
      detail: detailText,
      tooltip: `Calculated from declared figures: ${formattedGrowth}. ${verificationClause}`,
      iconId: 'warning',
      iconTone: 'amber',
    };
  }

  if (rawGrowth > 0) {
    return {
      id: 'revenue-growth',
      label: 'Revenue Growth',
      value: formattedGrowth,
      valueTone: 'default',
      statusLabel: 'Up YoY',
      statusVariant: 'positive',
      caption: comparisonCaption,
      iconId: 'growth',
      iconTone: 'emerald',
    };
  }

  if (rawGrowth < 0) {
    return {
      id: 'revenue-growth',
      label: 'Revenue Growth',
      value: formattedGrowth,
      valueTone: 'default',
      statusLabel: 'Down YoY',
      statusVariant: 'negative',
      caption: comparisonCaption,
      iconId: 'growth',
      iconTone: 'red',
    };
  }

  return {
    id: 'revenue-growth',
    label: 'Revenue Growth',
    value: formattedGrowth,
    valueTone: 'default',
    statusLabel: 'Flat',
    statusVariant: 'neutral',
    caption: comparisonCaption,
    iconId: 'growth',
    iconTone: 'slate',
  };
}

/** Builds all four dashboard KPI card view models from pipeline output. */
export function buildKpiViewModels(data: DashboardData): readonly KpiViewModel[] {
  const { latestReportedYear, latestGrowthYear, latestGrowthPreviousYear } = data;

  const latestRevenue = latestReportedYear?.revenueInr ?? null;
  const latestProfit = latestReportedYear?.profitInr ?? null;
  const latestMargin = latestReportedYear?.netProfitMarginPct ?? null;

  let profitStatusLabel = 'Unavailable';
  let profitStatusVariant: BadgeVariant = 'neutral';
  let profitIconTone: KpiIconTone = 'slate';
  let profitIconId: KpiIconId = 'profit';
  if (latestProfit !== null) {
    if (latestProfit < 0) {
      profitStatusLabel = 'Loss';
      profitStatusVariant = 'negative';
      profitIconTone = 'red';
      profitIconId = 'loss';
    } else if (latestProfit > 0) {
      profitStatusLabel = 'Profit';
      profitStatusVariant = 'positive';
      profitIconTone = 'emerald';
    } else {
      profitStatusLabel = 'Breakeven';
      profitStatusVariant = 'neutral';
    }
  }

  const revenueKpi: KpiViewModel = {
    id: 'latest-revenue',
    label: 'Latest Revenue',
    value: formatInrLakhs(latestRevenue),
    valueTone: 'default',
    statusLabel: latestReportedYear?.hasAnomaly
      ? 'Unit Mismatch'
      : latestReportedYear?.status === 'revised'
        ? 'Revised'
        : latestReportedYear
          ? `FY ${latestReportedYear.financialYear}`
          : 'Unavailable',
    statusVariant: latestReportedYear?.hasAnomaly
      ? 'warning'
      : latestReportedYear?.status === 'revised'
        ? 'primary'
        : 'neutral',
    caption: latestReportedYear
      ? `FY ${latestReportedYear.financialYear} · ${formatInrFull(latestRevenue)}`
      : 'No reported FY available',
    iconId: 'revenue',
    iconTone: 'blue',
  };

  const profitKpi: KpiViewModel = {
    id: 'net-profit',
    label: 'Net Profit / Loss',
    value: formatInrLakhs(latestProfit),
    valueTone: 'default',
    statusLabel: profitStatusLabel,
    statusVariant: profitStatusVariant,
    caption: latestReportedYear
      ? `FY ${latestReportedYear.financialYear} · ${formatInrFull(latestProfit)}`
      : 'No reported FY available',
    iconId: profitIconId,
    iconTone: profitIconTone,
  };

  const marginKpi: KpiViewModel = {
    id: 'net-profit-margin',
    label: 'Net Profit Margin',
    value: formatPercent(latestMargin),
    valueTone: 'default',
    statusLabel: latestReportedYear?.hasAnomaly
      ? 'Flagged'
      : latestMargin !== null
        ? latestMargin >= 0
          ? 'Positive'
          : 'Negative'
        : 'Unavailable',
    statusVariant: latestReportedYear?.hasAnomaly
      ? 'warning'
      : latestMargin !== null
        ? latestMargin >= 0
          ? 'positive'
          : 'negative'
        : 'neutral',
    caption: latestReportedYear
      ? `FY ${latestReportedYear.financialYear} · Profit / Revenue`
      : 'No reported FY available',
    iconId: 'margin',
    iconTone: 'slate',
  };

  return [
    revenueKpi,
    profitKpi,
    marginKpi,
    buildRevenueGrowthKpi(latestGrowthYear, latestGrowthPreviousYear),
  ];
}
