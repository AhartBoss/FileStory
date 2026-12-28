import { describe, expect, it } from 'vitest';
import sampleFilings from '../../public/sample-filings.json';
import {
  calculateNetProfitMarginPct,
  calculateProfitChangeInr,
  calculateRevenueGrowthPct,
  computeFinancialMetrics,
} from './metrics.ts';
import { normalizeDataset } from './normalize.ts';

describe('financial calculation helpers', () => {
  it('calculates positive and negative YoY revenue growth percentages', () => {
    expect(calculateRevenueGrowthPct(150, 100)).toBeCloseTo(50);
    expect(calculateRevenueGrowthPct(80, 100)).toBeCloseTo(-20);
  });

  it('returns null for zero or missing previous-year revenue', () => {
    expect(calculateRevenueGrowthPct(100, 0)).toBeNull();
    expect(calculateRevenueGrowthPct(100, null)).toBeNull();
    expect(calculateRevenueGrowthPct(null, 100)).toBeNull();
  });

  it('calculates net profit margin including negative profit and zero revenue guard', () => {
    expect(calculateNetProfitMarginPct(20, 100)).toBeCloseTo(20);
    expect(calculateNetProfitMarginPct(-15, 100)).toBeCloseTo(-15);
    expect(calculateNetProfitMarginPct(10, 0)).toBeNull();
    expect(calculateNetProfitMarginPct(null, 100)).toBeNull();
  });

  it('calculates absolute profit/loss change without losing sign', () => {
    expect(calculateProfitChangeInr(410_000, -310_000)).toBe(720_000);
    expect(calculateProfitChangeInr(-2_260_000, 1_820_000)).toBe(-4_080_000);
    expect(calculateProfitChangeInr(null, 100)).toBeNull();
  });
});

describe('computeFinancialMetrics (sample dataset)', () => {
  const normalized = normalizeDataset(sampleFilings);
  const metrics = computeFinancialMetrics(normalized);

  const byYear = (fy: string) =>
    metrics.years.find((entry) => entry.financialYear === fy);

  it('computes expected positive and negative YoY revenue growth', () => {
    expect(byYear('2016-17')?.revenueGrowthPct).toBeNull(); // no previous year
    expect(byYear('2017-18')?.revenueGrowthPct).toBeCloseTo(
      ((9_640_000 - 1_840_000) / 1_840_000) * 100,
    );
    expect(byYear('2019-20')?.revenueGrowthPct).toBeCloseTo(
      ((19_830_000 - 21_470_000) / 21_470_000) * 100,
    );
    expect(byYear('2019-20')?.revenueDirection).toBe('decrease');
  });

  it('preserves negative profit and calculates negative profit margin accurately', () => {
    const fy1617 = byYear('2016-17');
    const fy1920 = byYear('2019-20');

    expect(fy1617?.profitInr).toBe(-310_000);
    expect(fy1617?.netProfitMarginPct).toBeCloseTo((-310_000 / 1_840_000) * 100);
    expect(fy1920?.profitInr).toBe(-2_260_000);
    expect(fy1920?.netProfitMarginPct).toBeCloseTo((-2_260_000 / 19_830_000) * 100);
  });

  it('explains loss-to-profit and profit-to-loss transitions without misleading profit growth %', () => {
    expect(byYear('2017-18')?.profitTransition).toBe('loss_to_profit');
    expect(byYear('2017-18')?.profitChangeInr).toBe(720_000);
    expect(byYear('2019-20')?.profitTransition).toBe('profit_to_loss');
    expect(byYear('2019-20')?.profitChangeInr).toBe(-4_080_000);

    const obs1718 = metrics.observations.find(
      (obs) => obs.id === 'profit-transition-2017-18',
    );
    expect(obs1718?.category).toBe('profit_transition');
    expect(obs1718?.explanation).toContain('loss');
    expect(obs1718?.explanation).toContain('profit');
    expect(obs1718?.explanation.toLowerCase()).toContain('omitted');

    const obs1920 = metrics.observations.find(
      (obs) => obs.id === 'profit-transition-2019-20',
    );
    expect(obs1920?.category).toBe('profit_transition');
    expect(obs1920?.financialYears).toEqual(['2018-19', '2019-20']);
  });

  it('keeps FY 2020-21 as an explicit missing gap and leaves FY 2021-22 YoY growth null', () => {
    const fy2021 = byYear('2020-21');
    expect(fy2021?.isMissing).toBe(true);
    expect(fy2021?.status).toBe('missing');
    expect(fy2021?.revenueInr).toBeNull();
    expect(fy2021?.profitInr).toBeNull();
    expect(fy2021?.revenueGrowthPct).toBeNull();
    expect(fy2021?.netProfitMarginPct).toBeNull();
    expect(fy2021?.profitChangeInr).toBeNull();

    const fy2122 = byYear('2021-22');
    expect(fy2122?.revenueGrowthPct).toBeNull(); // missing previous year (2020-21)
    expect(fy2122?.profitChangeInr).toBeNull();

    const revPoint = metrics.revenueTrend.find(
      (point) => point.financialYear === '2020-21',
    );
    const profitPoint = metrics.profitTrend.find(
      (point) => point.financialYear === '2020-21',
    );
    expect(revPoint?.valueInr).toBeNull();
    expect(revPoint?.isMissing).toBe(true);
    expect(profitPoint?.valueInr).toBeNull();
    expect(profitPoint?.isMissing).toBe(true);

    expect(metrics.summary.missingYears).toEqual(['2020-21']);
  });

  it('uses revised filing S1171 for FY 2021-22 metrics', () => {
    const fy2122 = byYear('2021-22');

    expect(fy2122?.activeFilingId).toBe('S1171');
    expect(fy2122?.status).toBe('revised');
    expect(fy2122?.revenueInr).toBe(41_290_000);
    expect(fy2122?.profitInr).toBe(2_980_000);
    expect(fy2122?.netProfitMarginPct).toBeCloseTo((2_980_000 / 41_290_000) * 100);
    expect(fy2122?.issueCodes).toContain('MULTIPLE_ACCOUNTS_FOR_FY');
  });

  it('retains S1239 declared values and attaches its anomaly warning to affected observations', () => {
    const fy2324 = byYear('2023-24');

    expect(fy2324?.activeFilingId).toBe('S1239');
    expect(fy2324?.revenueInr).toBe(891_000);
    expect(fy2324?.profitInr).toBe(77_000);
    expect(fy2324?.hasAnomaly).toBe(true);
    expect(fy2324?.issueCodes).toContain('SUSPECTED_UNIT_MISMATCH');
    expect(metrics.summary.flaggedYears).toEqual(['2023-24']);

    const anomalyObs = metrics.observations.find(
      (obs) => obs.id === 'anomaly-2023-24-SUSPECTED_UNIT_MISMATCH',
    );
    expect(anomalyObs?.category).toBe('data_quality');
    expect(anomalyObs?.issueCodes).toContain('SUSPECTED_UNIT_MISMATCH');
    expect(anomalyObs?.supportingValues.revenueInr).toBe(891_000);

    // Adjacent YoY comparisons involving 2023-24 must also carry the anomaly caveat/code.
    const revObs2324 = metrics.observations.find(
      (obs) => obs.id === 'rev-growth-2023-24',
    );
    const revObs2425 = metrics.observations.find(
      (obs) => obs.id === 'rev-growth-2024-25',
    );
    expect(revObs2324?.issueCodes).toContain('SUSPECTED_UNIT_MISMATCH');
    expect(revObs2425?.issueCodes).toContain('SUSPECTED_UNIT_MISMATCH');
  });

  it('produces zero-previous-revenue null growth inside full pipeline computation', () => {
    const zeroPrevDataset = normalizeDataset({
      note: 'edge case',
      company: 'Zero Rev Co',
      filings: [
        {
          id: 'Z1',
          form: 'Accounts',
          filed: '2023-10-30',
          financial_year: '2022-23',
          unit: 'lakhs',
          revenue: 0,
          profit: -5,
        },
        {
          id: 'Z2',
          form: 'Accounts',
          filed: '2024-10-30',
          financial_year: '2023-24',
          unit: 'lakhs',
          revenue: 25,
          profit: 3,
        },
      ],
    });

    const result = computeFinancialMetrics(zeroPrevDataset);
    expect(result.years[0].netProfitMarginPct).toBeNull();
    expect(result.years[1].revenueGrowthPct).toBeNull();
    expect(result.years[1].profitTransition).toBe('loss_to_profit');
    expect(result.years[1].profitChangeInr).toBe(800_000);
  });

  it('generates deterministic observations across repeated runs', () => {
    const secondRun = computeFinancialMetrics(normalized);
    expect(secondRun).toEqual(metrics);
    expect(metrics.observations.length).toBeGreaterThan(0);

    // Every observation has a unique stable ID.
    const ids = metrics.observations.map((obs) => obs.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
