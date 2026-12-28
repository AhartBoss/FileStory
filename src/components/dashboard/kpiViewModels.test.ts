import { describe, expect, it } from 'vitest';
import { loadSampleDashboardData } from '../../data/dashboardData.ts';
import type { FinancialYearMetrics } from '../../data/metrics.ts';
import { buildKpiViewModels, buildRevenueGrowthKpi } from './kpiViewModels.ts';

function makeYear(
  overrides: Partial<FinancialYearMetrics> & { readonly financialYear: string },
): FinancialYearMetrics {
  return {
    previousFinancialYear: null,
    status: 'present',
    isMissing: false,
    activeFilingId: 'S9999',
    revenueInr: 10_000_000,
    profitInr: 1_000_000,
    revenueGrowthPct: null,
    netProfitMarginPct: 10,
    profitChangeInr: null,
    marginChangePctPoints: null,
    profitTransition: 'continued_profit',
    revenueDirection: 'unavailable',
    issueCodes: [],
    hasAnomaly: false,
    ...overrides,
  };
}

describe('buildRevenueGrowthKpi', () => {
  it('withholds headline percentage when sample dataset base year FY 2023-24 has SUSPECTED_UNIT_MISMATCH', () => {
    const result = loadSampleDashboardData();
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const { latestGrowthYear, latestGrowthPreviousYear } = result.data;
    expect(latestGrowthYear?.financialYear).toBe('2024-25');
    expect(latestGrowthPreviousYear?.financialYear).toBe('2023-24');
    // Underlying calculated revenueGrowthPct stays preserved untouched.
    expect(latestGrowthYear?.revenueGrowthPct).toBeCloseTo(
      ((112_460_000 - 891_000) / 891_000) * 100,
      6,
    );

    const kpis = buildKpiViewModels(result.data);
    const growthKpi = kpis.find((kpi) => kpi.id === 'revenue-growth');
    expect(growthKpi).toBeDefined();
    expect(growthKpi?.value).toBe('Comparison unreliable');
    expect(growthKpi?.value).not.toContain('12,521.8%');
    expect(growthKpi?.valueTone).toBe('warning');
    expect(growthKpi?.statusVariant).toBe('warning');
    expect(growthKpi?.statusLabel).toBe('Unit Mismatch');
    expect(growthKpi?.caption).toBe('FY 2024-25 vs FY 2023-24');
    expect(growthKpi?.detail).toContain('+12,521.8%');
    expect(growthKpi?.detail).toMatch(/calculated from declared figures/i);
    expect(growthKpi?.detail).toMatch(/base-year.*2023-24.*unit\/value requires verification/i);
    expect(growthKpi?.tooltip).toContain('+12,521.8%');
    expect(growthKpi?.tooltip).toMatch(/calculated from declared figures/i);
  });

  it('withholds headline percentage when current year has SUSPECTED_UNIT_MISMATCH', () => {
    const prev = makeYear({ financialYear: '2022-23', revenueInr: 63_800_000 });
    const curr = makeYear({
      financialYear: '2023-24',
      previousFinancialYear: '2022-23',
      revenueInr: 891_000,
      revenueGrowthPct: ((891_000 - 63_800_000) / 63_800_000) * 100,
      revenueDirection: 'decrease',
      issueCodes: ['SUSPECTED_UNIT_MISMATCH'],
      hasAnomaly: true,
    });

    const kpi = buildRevenueGrowthKpi(curr, prev);
    expect(kpi.value).toBe('Comparison unreliable');
    expect(kpi.statusVariant).toBe('warning');
    expect(kpi.valueTone).toBe('warning');
    expect(kpi.detail).toContain('-98.6%');
    expect(kpi.detail).toMatch(/calculated from declared figures/i);
    expect(kpi.detail).toMatch(/FY 2023-24 reported unit\/value requires verification/i);
  });

  it('displays normal positive percentage when neither year has SUSPECTED_UNIT_MISMATCH', () => {
    const prev = makeYear({ financialYear: '2017-18', revenueInr: 9_640_000 });
    const curr = makeYear({
      financialYear: '2018-19',
      previousFinancialYear: '2017-18',
      revenueInr: 21_470_000,
      revenueGrowthPct: 122.7178,
      revenueDirection: 'increase',
      issueCodes: ['DUPLICATE_FILING_ID'],
    });

    const kpi = buildRevenueGrowthKpi(curr, prev);
    expect(kpi.value).toBe('+122.7%');
    expect(kpi.valueTone).toBe('default');
    expect(kpi.statusLabel).toBe('Up YoY');
    expect(kpi.statusVariant).toBe('positive');
    expect(kpi.detail).toBeUndefined();
    expect(kpi.caption).toBe('FY 2018-19 vs FY 2017-18');
  });

  it('displays normal negative percentage for unflagged decline', () => {
    const prev = makeYear({ financialYear: '2018-19', revenueInr: 21_470_000 });
    const curr = makeYear({
      financialYear: '2019-20',
      previousFinancialYear: '2018-19',
      revenueInr: 19_830_000,
      revenueGrowthPct: -7.6385,
      revenueDirection: 'decrease',
    });

    const kpi = buildRevenueGrowthKpi(curr, prev);
    expect(kpi.value).toBe('-7.6%');
    expect(kpi.valueTone).toBe('default');
    expect(kpi.statusLabel).toBe('Down YoY');
    expect(kpi.statusVariant).toBe('negative');
    expect(kpi.detail).toBeUndefined();
  });

  it('displays flat percentage when growth is exactly zero without warnings', () => {
    const prev = makeYear({ financialYear: '2021-22', revenueInr: 41_290_000 });
    const curr = makeYear({
      financialYear: '2022-23',
      previousFinancialYear: '2021-22',
      revenueInr: 41_290_000,
      revenueGrowthPct: 0,
      revenueDirection: 'flat',
    });

    const kpi = buildRevenueGrowthKpi(curr, prev);
    expect(kpi.value).toBe('0.0%');
    expect(kpi.statusLabel).toBe('Flat');
    expect(kpi.statusVariant).toBe('neutral');
    expect(kpi.detail).toBeUndefined();
  });

  it('displays Unavailable when no comparable revenue growth exists', () => {
    const kpi = buildRevenueGrowthKpi(null, null);
    expect(kpi.value).toBe('Unavailable');
    expect(kpi.statusLabel).toBe('Unavailable');
    expect(kpi.statusVariant).toBe('neutral');
    expect(kpi.detail).toBeUndefined();
  });
});
