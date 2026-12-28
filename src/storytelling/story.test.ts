import { describe, expect, it } from 'vitest';
import sampleFilings from '../../public/sample-filings.json';
import type { FinancialMetricsResult } from '../data/metrics.ts';
import { computeFinancialMetrics } from '../data/metrics.ts';
import { normalizeDataset } from '../data/normalize.ts';
import { generateFinancialStory } from './story.ts';

describe('generateFinancialStory (sample dataset)', () => {
  const normalized = normalizeDataset(sampleFilings);
  const metrics = computeFinancialMetrics(normalized);
  const story = generateFinancialStory(metrics);

  const allClaims = story.sections.flatMap((section) => section.claims);

  it('produces all five required story sections with stable IDs', () => {
    expect(story.company).toBe('Tarangini Packaging Private Limited');
    expect(story.periodRange).toBe('FY 2016-17 to FY 2024-25');
    expect(story.sections.map((section) => section.id)).toEqual([
      'executive-summary',
      'revenue-story',
      'profitability-story',
      'turning-points',
      'data-quality',
    ]);

    const claimIds = allClaims.map((claim) => claim.id);
    expect(new Set(claimIds).size).toBe(claimIds.length);
  });

  it('builds a complete executive summary covering direction, trajectory, and caveats', () => {
    const execIds = story.executiveSummary.claims.map((claim) => claim.id);
    expect(execIds).toContain('exec-coverage');
    expect(execIds).toContain('exec-revenue-trajectory');
    expect(execIds).toContain('exec-profitability-trajectory');
    expect(execIds).toContain('exec-direction');
    expect(execIds).toContain('exec-caveats');

    const caveat = story.executiveSummary.claims.find(
      (claim) => claim.id === 'exec-caveats',
    );
    expect(caveat?.kind).toBe('caveat');
    expect(caveat?.text).toContain('2020-21');
    expect(caveat?.text).toContain('S1171');
    expect(caveat?.text).toContain('2023-24');
  });

  it('explains revenue increases and declines without inventing causes', () => {
    const rev1718 = story.revenueStory.claims.find(
      (claim) => claim.id === 'rev-yoy-2017-18',
    );
    const rev1920 = story.revenueStory.claims.find(
      (claim) => claim.id === 'rev-yoy-2019-20',
    );

    expect(rev1718?.kind).toBe('fact');
    expect(rev1718?.text).toContain('increased');
    expect(rev1718?.text.toLowerCase()).toContain('do not specify');

    expect(rev1920?.kind).toBe('fact');
    expect(rev1920?.text).toContain('declined');
    expect(rev1920?.text.toLowerCase()).toContain('do not specify');
  });

  it('explains loss-to-profit and profit-to-loss transitions accurately', () => {
    const recovery = story.profitabilityStory.claims.find(
      (claim) => claim.id === 'profit-transition-2017-18',
    );
    const reversal = story.profitabilityStory.claims.find(
      (claim) => claim.id === 'profit-transition-2019-20',
    );

    expect(recovery?.text).toContain('loss');
    expect(recovery?.text).toContain('profit');
    expect(recovery?.text.toLowerCase()).toContain('omitted');

    expect(reversal?.text).toContain('profit');
    expect(reversal?.text).toContain('loss');
    expect(reversal?.text.toLowerCase()).toContain('omitted');
  });

  it('handles missing FY 2020-21 explicitly without interpolation', () => {
    const revMissing = story.revenueStory.claims.find(
      (claim) => claim.id === 'rev-missing-2020-21',
    );
    const dqMissing = story.dataQualityAndCautions.claims.find(
      (claim) => claim.id === 'dq-missing-2020-21',
    );

    expect(revMissing?.kind).toBe('caveat');
    expect(revMissing?.evidence.supportingValues.revenueInr).toBeNull();
    expect(revMissing?.text.toLowerCase()).toContain('not interpolated');
    expect(dqMissing?.evidence.issueCodes).toContain('MISSING_FINANCIAL_YEAR');
  });

  it('uses revised filing S1171 for FY 2021-22 and records duplicate handling', () => {
    const revRevised = story.revenueStory.claims.find(
      (claim) => claim.id === 'rev-revised-2021-22',
    );
    const dqRevised = story.dataQualityAndCautions.claims.find(
      (claim) => claim.id === 'dq-revised-2021-22',
    );
    const dqDuplicate = story.dataQualityAndCautions.claims.find(
      (claim) => claim.id === 'dq-duplicate-2018-19',
    );

    expect(revRevised?.evidence.filingIds).toContain('S1171');
    expect(revRevised?.evidence.supportingValues.revenueInr).toBe(41_290_000);
    expect(dqRevised?.evidence.issueCodes).toContain('MULTIPLE_ACCOUNTS_FOR_FY');
    expect(dqDuplicate?.evidence.issueCodes).toContain('DUPLICATE_FILING_ID');
  });

  it('preserves S1239 figures and attaches caveats to FY 2023-24 and adjacent comparisons', () => {
    const dqAnomaly = story.dataQualityAndCautions.claims.find(
      (claim) => claim.id === 'dq-unit-mismatch-2023-24',
    );
    const rev2324 = story.revenueStory.claims.find(
      (claim) => claim.id === 'rev-yoy-2023-24',
    );
    const rev2425 = story.revenueStory.claims.find(
      (claim) => claim.id === 'rev-yoy-2024-25',
    );
    const tp2324 = story.turningPoints.claims.find(
      (claim) => claim.id === 'tp-anomaly-2023-24',
    );

    expect(dqAnomaly?.kind).toBe('caveat');
    expect(dqAnomaly?.evidence.filingIds).toContain('S1239');
    expect(dqAnomaly?.evidence.supportingValues.revenueInr).toBe(891_000);
    expect(dqAnomaly?.text.toLowerCase()).toContain('preserved unchanged');

    expect(rev2324?.kind).toBe('caveat');
    expect(rev2324?.evidence.issueCodes).toContain('SUSPECTED_UNIT_MISMATCH');
    expect(rev2425?.kind).toBe('caveat');
    expect(rev2425?.evidence.issueCodes).toContain('SUSPECTED_UNIT_MISMATCH');

    expect(tp2324?.kind).toBe('caveat');
    expect(tp2324?.text.toLowerCase()).toContain('data verification');
  });

  it('attaches structured evidence references to every factual claim', () => {
    const factualClaims = allClaims.filter((claim) => claim.kind === 'fact');
    expect(factualClaims.length).toBeGreaterThan(0);

    for (const claim of factualClaims) {
      expect(claim.evidence.financialYears.length).toBeGreaterThan(0);
      const hasRef =
        claim.evidence.metricIds.length > 0 ||
        claim.evidence.observationIds.length > 0 ||
        claim.evidence.filingIds.length > 0;
      expect(hasRef).toBe(true);
    }
  });

  it('makes no unsupported expense, EBITDA, cash-flow, or debt-ratio claims', () => {
    const combinedText = allClaims
      .map((claim) => `${claim.headline} ${claim.text}`)
      .join(' ');
    const forbiddenPattern =
      /\b(ebitda|cash flow|cash-flow|debt ratio|debt-to-equity|outstanding debt|expenses increased|expenses decreased|operating expenses)\b/i;

    expect(forbiddenPattern.test(combinedText)).toBe(false);
  });

  it('produces deterministic output for identical input', () => {
    const secondStory = generateFinancialStory(metrics);
    expect(secondStory).toEqual(story);
  });

  it('handles empty metrics input safely without crashing', () => {
    const emptyMetrics: FinancialMetricsResult = {
      company: 'Empty Co',
      sourceNote: 'Synthetic test input',
      years: [],
      revenueTrend: [],
      profitTrend: [],
      observations: [],
      summary: {
        totalYears: 0,
        reportedYears: 0,
        missingYears: [],
        ambiguousYears: [],
        flaggedYears: [],
      },
    };

    const emptyStory = generateFinancialStory(emptyMetrics);
    expect(emptyStory.periodRange).toBeNull();
    expect(emptyStory.overallTone).toBe('insufficient_data');
    expect(emptyStory.sections).toHaveLength(5);
    expect(emptyStory.executiveSummary.claims[0].id).toBe('exec-no-data');
  });

  it('handles single-year metrics input safely without YoY claims', () => {
    const singleNormalized = normalizeDataset({
      note: 'minimal',
      company: 'One Year Co',
      filings: [
        {
          id: 'O1',
          form: 'Accounts',
          filed: '2024-10-30',
          financial_year: '2023-24',
          unit: 'lakhs',
          revenue: 50,
          profit: 5,
        },
      ],
    });
    const singleMetrics = computeFinancialMetrics(singleNormalized);
    const singleStory = generateFinancialStory(singleMetrics);

    expect(singleStory.periodRange).toBe('FY 2023-24 to FY 2023-24');
    expect(singleStory.overallTone).toBe('positive');
    expect(
      singleStory.revenueStory.claims.some((c) => c.id.startsWith('rev-yoy-')),
    ).toBe(false);
    expect(
      singleStory.executiveSummary.claims.some((c) => c.id === 'exec-revenue-single'),
    ).toBe(true);
  });
});
