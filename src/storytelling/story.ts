/**
 * Deterministic Financial Storytelling Engine for FileStory.
 *
 * Converts a `FinancialMetricsResult` into plain-language, evidence-backed
 * narrative sections using transparent rules and templates.
 *
 * Guarantees:
 * - Zero external APIs, network calls, randomness, or silent corrections.
 * - Every factual claim carries explicit `ClaimEvidence` references.
 * - Missing years remain gaps (never interpolated or treated as zero).
 * - Flagged anomalies stay intact and attach cautions to adjacent comparisons.
 * - Never invents causes for revenue changes, losses, or unrecorded metrics.
 */

import type {
  FinancialMetricsResult,
  FinancialYearMetrics,
} from '../data/metrics.ts';
import type { DataIssueCode } from '../data/types.ts';
import type {
  ClaimEvidence,
  FinancialStory,
  StoryClaim,
  StorySection,
  StoryTone,
} from './types.ts';

const UNAVAILABLE_METRICS_NOTICE =
  'Only reported revenue and profit figures are available in this dataset. Expenses, EBITDA, cash flow, and debt ratios are not present and are not evaluated.';

const SCOPE_LIMITS_CLAIM_TEXT =
  'Story claims cover only reported revenue, profit, net profit margin, and data-quality flags. Underlying cost breakdowns, operational drivers, and other unrecorded financial items are not present in this dataset and are not inferred.';

/* -------------------------------------------------------------------------- */
/*                               Small Helpers                                */
/* -------------------------------------------------------------------------- */

function formatInr(value: number): string {
  return `${Math.round(value).toLocaleString('en-US')} INR`;
}

function formatPct(value: number): string {
  return `${value.toFixed(1)}%`;
}

function formatSignedPctPoints(value: number): string {
  const prefix = value > 0 ? '+' : '';
  return `${prefix}${value.toFixed(1)} percentage points`;
}

function formatSignedInr(value: number): string {
  const prefix = value > 0 ? '+' : '';
  return `${prefix}${Math.round(value).toLocaleString('en-US')} INR`;
}

function uniqueStrings(values: readonly string[]): string[] {
  return [...new Set(values)];
}

function uniqueIssueCodes(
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

function makeEvidence(partial: Partial<ClaimEvidence>): ClaimEvidence {
  return {
    financialYears: partial.financialYears ?? [],
    metricIds: partial.metricIds ?? [],
    observationIds: partial.observationIds ?? [],
    filingIds: partial.filingIds ?? [],
    supportingValues: partial.supportingValues ?? {},
    issueCodes: partial.issueCodes ?? [],
  };
}

function isReportedYear(year: FinancialYearMetrics): boolean {
  return !year.isMissing && year.status !== 'ambiguous' && year.revenueInr !== null;
}

function hasUnitMismatch(year: FinancialYearMetrics | null): boolean {
  return year !== null && year.issueCodes.includes('SUSPECTED_UNIT_MISMATCH');
}

function getObservationId(
  metrics: FinancialMetricsResult,
  targetId: string,
): string[] {
  return metrics.observations.some((obs) => obs.id === targetId) ? [targetId] : [];
}

function deriveOverallTone(
  reported: readonly FinancialYearMetrics[],
  metrics: FinancialMetricsResult,
): StoryTone {
  if (reported.length === 0) {
    return 'insufficient_data';
  }
  if (reported.length === 1) {
    const only = reported[0];
    if (only.hasAnomaly || metrics.summary.ambiguousYears.length > 0) {
      return 'cautious';
    }
    if (only.profitInr !== null && only.profitInr < 0) return 'negative';
    if (only.profitInr !== null && only.profitInr > 0) return 'positive';
    return 'mixed';
  }

  const first = reported[0];
  const last = reported[reported.length - 1];
  const revenueUp =
    first.revenueInr !== null &&
    last.revenueInr !== null &&
    last.revenueInr > first.revenueInr;
  const latestProfitable = last.profitInr !== null && last.profitInr > 0;
  const hadLossOrDecline = reported.some(
    (y) =>
      (y.profitInr !== null && y.profitInr < 0) ||
      (!y.hasAnomaly && y.revenueDirection === 'decrease'),
  );
  const hasQualityFlags =
    metrics.summary.flaggedYears.length > 0 ||
    metrics.summary.missingYears.length > 0 ||
    metrics.summary.ambiguousYears.length > 0;

  if (revenueUp && latestProfitable && !hadLossOrDecline && !hasQualityFlags) {
    return 'positive';
  }
  if (!revenueUp && !latestProfitable) {
    return 'negative';
  }
  if (hasQualityFlags && !latestProfitable) {
    return 'cautious';
  }
  return 'mixed';
}

/* -------------------------------------------------------------------------- */
/*                         Section Builder Functions                          */
/* -------------------------------------------------------------------------- */

function buildExecutiveSummary(
  metrics: FinancialMetricsResult,
  reported: readonly FinancialYearMetrics[],
  tone: StoryTone,
): StorySection {
  const claims: StoryClaim[] = [];
  const { totalYears, reportedYears, missingYears, ambiguousYears, flaggedYears } =
    metrics.summary;

  if (metrics.years.length === 0 || reported.length === 0) {
    claims.push({
      id: 'exec-no-data',
      kind: 'caveat',
      headline: 'No usable Accounts data available',
      text: 'The metrics input contains no resolved financial years, so no business trend can be summarized yet.',
      evidence: makeEvidence({
        financialYears: missingYears,
        supportingValues: {
          totalYears,
          reportedYears,
        },
        issueCodes: missingYears.length > 0 ? ['MISSING_FINANCIAL_YEAR'] : [],
      }),
    });

    return {
      id: 'executive-summary',
      title: 'Executive Summary',
      summary: 'Insufficient financial-year data to produce a business summary.',
      claims,
    };
  }

  const first = reported[0];
  const last = reported[reported.length - 1];
  const firstFy = metrics.years[0].financialYear;
  const lastFy = metrics.years[metrics.years.length - 1].financialYear;

  claims.push({
    id: 'exec-coverage',
    kind: 'fact',
    headline: 'Period coverage',
    text: `This summary covers ${totalYears} financial year${totalYears === 1 ? '' : 's'} from FY ${firstFy} to FY ${lastFy}: ${reportedYears} reported${missingYears.length > 0 ? `, ${missingYears.length} missing (${missingYears.join(', ')})` : ''}${ambiguousYears.length > 0 ? `, and ${ambiguousYears.length} unresolved (${ambiguousYears.join(', ')})` : ''}.`,
    evidence: makeEvidence({
      financialYears: metrics.years.map((y) => y.financialYear),
      metricIds: ['summary.totalYears', 'summary.reportedYears'],
      filingIds: uniqueStrings(
        reported.flatMap((y) => (y.activeFilingId ? [y.activeFilingId] : [])),
      ),
      supportingValues: {
        totalYears,
        reportedYears,
        missingYearCount: missingYears.length,
        ambiguousYearCount: ambiguousYears.length,
      },
      issueCodes: uniqueIssueCodes(
        missingYears.length > 0 ? ['MISSING_FINANCIAL_YEAR'] : [],
        ambiguousYears.length > 0 ? ['MULTIPLE_ACCOUNTS_FOR_FY'] : [],
      ),
    }),
  });

  if (reported.length >= 2 && first.revenueInr !== null && last.revenueInr !== null) {
    const revDelta = last.revenueInr - first.revenueInr;
    const revVerb = revDelta > 0 ? 'higher' : revDelta < 0 ? 'lower' : 'unchanged';
    const declinedYears = reported
      .filter((y) => !y.hasAnomaly && y.revenueDirection === 'decrease')
      .map((y) => y.financialYear);

    claims.push({
      id: 'exec-revenue-trajectory',
      kind: 'fact',
      headline: 'Revenue trajectory',
      text: `Declared revenue was ${revVerb} in FY ${last.financialYear} (${formatInr(last.revenueInr)}) compared with FY ${first.financialYear} (${formatInr(first.revenueInr)})${declinedYears.length > 0 ? `, with a recorded dip in FY ${declinedYears.join(', ')}` : ''}.`,
      evidence: makeEvidence({
        financialYears: uniqueStrings([
          first.financialYear,
          ...declinedYears,
          last.financialYear,
        ]),
        metricIds: [
          `${first.financialYear}.revenueInr`,
          `${last.financialYear}.revenueInr`,
        ],
        filingIds: uniqueStrings(
          [first.activeFilingId, last.activeFilingId].filter(
            (id): id is string => id !== null,
          ),
        ),
        supportingValues: {
          startRevenueInr: first.revenueInr,
          endRevenueInr: last.revenueInr,
          netChangeInr: revDelta,
        },
        issueCodes: uniqueIssueCodes(first.issueCodes, last.issueCodes),
      }),
    });
  } else if (first.revenueInr !== null) {
    claims.push({
      id: 'exec-revenue-single',
      kind: 'fact',
      headline: 'Single-year revenue snapshot',
      text: `Only FY ${first.financialYear} has reported revenue (${formatInr(first.revenueInr)}), so no multi-year revenue direction can be established.`,
      evidence: makeEvidence({
        financialYears: [first.financialYear],
        metricIds: [`${first.financialYear}.revenueInr`],
        filingIds: first.activeFilingId ? [first.activeFilingId] : [],
        supportingValues: { revenueInr: first.revenueInr },
        issueCodes: first.issueCodes,
      }),
    });
  }

  const profitYears = reported.filter((y) => y.profitInr !== null);
  if (profitYears.length >= 2) {
    const startP = profitYears[0];
    const endP = profitYears[profitYears.length - 1];
    const lossYears = profitYears
      .filter((y) => (y.profitInr ?? 0) < 0)
      .map((y) => y.financialYear);

    const startLabel =
      (startP.profitInr ?? 0) < 0
        ? `a loss of ${formatInr(Math.abs(startP.profitInr ?? 0))}`
        : `a profit of ${formatInr(startP.profitInr ?? 0)}`;
    const endLabel =
      (endP.profitInr ?? 0) < 0
        ? `a loss of ${formatInr(Math.abs(endP.profitInr ?? 0))}`
        : `a profit of ${formatInr(endP.profitInr ?? 0)}`;

    claims.push({
      id: 'exec-profitability-trajectory',
      kind: 'fact',
      headline: 'Profitability trajectory',
      text: `Reported profit/loss moved from ${startLabel} in FY ${startP.financialYear} to ${endLabel} in FY ${endP.financialYear}${lossYears.length > 0 ? `. Loss periods were recorded in ${lossYears.map((fy) => `FY ${fy}`).join(' and ')}` : '. Every reported year was profitable'}.`,
      evidence: makeEvidence({
        financialYears: uniqueStrings([
          startP.financialYear,
          ...lossYears,
          endP.financialYear,
        ]),
        metricIds: [
          `${startP.financialYear}.profitInr`,
          `${endP.financialYear}.profitInr`,
        ],
        filingIds: uniqueStrings(
          [startP.activeFilingId, endP.activeFilingId].filter(
            (id): id is string => id !== null,
          ),
        ),
        supportingValues: {
          startProfitInr: startP.profitInr,
          endProfitInr: endP.profitInr,
          lossYearCount: lossYears.length,
        },
        issueCodes: uniqueIssueCodes(startP.issueCodes, endP.issueCodes),
      }),
    });
  } else if (profitYears.length === 1) {
    const only = profitYears[0];
    const profitInr = only.profitInr;
    if (profitInr !== null) {
      const label =
        profitInr < 0
          ? `a loss of ${formatInr(Math.abs(profitInr))}`
          : `a profit of ${formatInr(profitInr)}`;
      claims.push({
        id: 'exec-profitability-single',
        kind: 'fact',
        headline: 'Single-year profitability snapshot',
        text: `In FY ${only.financialYear}, the company reported ${label}.`,
        evidence: makeEvidence({
          financialYears: [only.financialYear],
          metricIds: [`${only.financialYear}.profitInr`],
          filingIds: only.activeFilingId ? [only.activeFilingId] : [],
          supportingValues: { profitInr },
          issueCodes: only.issueCodes,
        }),
      });
    }
  }

  const revisedYears = reported.filter((y) => y.status === 'revised');
  const directionText =
    tone === 'positive'
      ? 'Overall reported direction is positive across the available years.'
      : tone === 'negative'
        ? 'Overall reported direction is weak, with no net expansion and non-positive latest profit.'
        : 'Overall reported direction is mixed across periods, so year-by-year context matters more than a single headline number.';

  claims.push({
    id: 'exec-direction',
    kind: 'interpretation',
    headline: 'Overall reading',
    text: directionText,
    evidence: makeEvidence({
      financialYears: uniqueStrings([
        first.financialYear,
        last.financialYear,
        ...flaggedYears,
        ...missingYears,
      ]),
      metricIds: ['summary.reportedYears', 'summary.flaggedYears'],
      supportingValues: {
        reportedYears,
        missingYearCount: missingYears.length,
        flaggedYearCount: flaggedYears.length,
      },
      issueCodes: uniqueIssueCodes(
        flaggedYears.length > 0 ? ['SUSPECTED_UNIT_MISMATCH'] : [],
        missingYears.length > 0 ? ['MISSING_FINANCIAL_YEAR'] : [],
      ),
    }),
  });

  if (flaggedYears.length > 0 || missingYears.length > 0 || revisedYears.length > 0) {
    const parts: string[] = [];
    if (missingYears.length > 0) {
      parts.push(`missing data in ${missingYears.map((fy) => `FY ${fy}`).join(', ')}`);
    }
    if (revisedYears.length > 0) {
      parts.push(
        `revised filing usage in ${revisedYears
          .map((y) => `FY ${y.financialYear} (${y.activeFilingId ?? 'revised'})`)
          .join(', ')}`,
      );
    }
    if (flaggedYears.length > 0) {
      parts.push(
        `a flagged reporting anomaly in ${flaggedYears.map((fy) => `FY ${fy}`).join(', ')}`,
      );
    }

    claims.push({
      id: 'exec-caveats',
      kind: 'caveat',
      headline: 'Key caveats before drawing conclusions',
      text: `Interpret these figures cautiously because of ${parts.join('; ')}. Reported figures are shown as filed and have not been altered or interpolated.`,
      evidence: makeEvidence({
        financialYears: uniqueStrings([
          ...missingYears,
          ...revisedYears.map((y) => y.financialYear),
          ...flaggedYears,
        ]),
        filingIds: uniqueStrings([
          ...revisedYears.flatMap((y) => (y.activeFilingId ? [y.activeFilingId] : [])),
          ...reported
            .filter((y) => y.hasAnomaly && y.activeFilingId !== null)
            .map((y) => y.activeFilingId as string),
        ]),
        observationIds: uniqueStrings([
          ...missingYears.flatMap((fy) => getObservationId(metrics, `missing-fy-${fy}`)),
          ...flaggedYears.flatMap((fy) =>
            getObservationId(metrics, `anomaly-${fy}-SUSPECTED_UNIT_MISMATCH`),
          ),
        ]),
        supportingValues: {
          missingYearCount: missingYears.length,
          revisedYearCount: revisedYears.length,
          flaggedYearCount: flaggedYears.length,
        },
        issueCodes: uniqueIssueCodes(
          missingYears.length > 0 ? ['MISSING_FINANCIAL_YEAR'] : [],
          revisedYears.length > 0 ? ['MULTIPLE_ACCOUNTS_FOR_FY'] : [],
          flaggedYears.length > 0 ? ['SUSPECTED_UNIT_MISMATCH'] : [],
        ),
      }),
    });
  }

  return {
    id: 'executive-summary',
    title: 'Executive Summary',
    summary:
      reported.length >= 2
        ? `High-level summary of ${metrics.company} from FY ${firstFy} to FY ${lastFy}, noting key caveats.`
        : `Snapshot summary of ${metrics.company} for FY ${first.financialYear}.`,
    claims,
  };
}

function buildRevenueStory(
  metrics: FinancialMetricsResult,
  reported: readonly FinancialYearMetrics[],
): StorySection {
  const claims: StoryClaim[] = [];

  if (reported.length === 0) {
    claims.push({
      id: 'rev-no-data',
      kind: 'caveat',
      headline: 'No reported revenue available',
      text: 'No resolved Accounts filings contain revenue data to describe.',
      evidence: makeEvidence({
        financialYears: metrics.summary.missingYears,
        issueCodes:
          metrics.summary.missingYears.length > 0 ? ['MISSING_FINANCIAL_YEAR'] : [],
      }),
    });
    return {
      id: 'revenue-story',
      title: 'Revenue Story',
      summary: 'No revenue figures are available to narrate.',
      claims,
    };
  }

  for (let i = 0; i < metrics.years.length; i++) {
    const curr = metrics.years[i];
    const prev = i > 0 ? metrics.years[i - 1] : null;

    if (curr.isMissing) {
      claims.push({
        id: `rev-missing-${curr.financialYear}`,
        kind: 'caveat',
        headline: `Missing revenue for FY ${curr.financialYear}`,
        text: `No Accounts filing exists for FY ${curr.financialYear}. Revenue is left missing (not interpolated or set to zero), so year-over-year comparison into the following year is unavailable.`,
        evidence: makeEvidence({
          financialYears: [curr.financialYear],
          metricIds: [`${curr.financialYear}.revenueInr`],
          observationIds: getObservationId(metrics, `missing-fy-${curr.financialYear}`),
          supportingValues: { revenueInr: null },
          issueCodes: curr.issueCodes,
        }),
      });
      continue;
    }

    if (curr.status === 'revised' && curr.revenueInr !== null) {
      claims.push({
        id: `rev-revised-${curr.financialYear}`,
        kind: 'fact',
        headline: `Revised revenue used for FY ${curr.financialYear}`,
        text: `FY ${curr.financialYear} uses revised filing ${curr.activeFilingId ?? 'N/A'} with declared revenue of ${formatInr(curr.revenueInr)}. Because FY ${prev?.financialYear ?? 'prior year'} is ${prev?.isMissing ? 'missing' : 'unavailable'}, year-over-year revenue growth is not calculated.`,
        evidence: makeEvidence({
          financialYears: prev
            ? [prev.financialYear, curr.financialYear]
            : [curr.financialYear],
          metricIds: [`${curr.financialYear}.revenueInr`, `${curr.financialYear}.revenueGrowthPct`],
          filingIds: curr.activeFilingId ? [curr.activeFilingId] : [],
          supportingValues: {
            revenueInr: curr.revenueInr,
            revenueGrowthPct: curr.revenueGrowthPct,
          },
          issueCodes: uniqueIssueCodes(curr.issueCodes, prev?.issueCodes ?? []),
        }),
      });
      if (curr.revenueGrowthPct === null) {
        continue;
      }
    }

    if (!prev || curr.revenueGrowthPct === null || curr.revenueInr === null || prev.revenueInr === null) {
      continue;
    }

    const involvesUnitAnomaly = hasUnitMismatch(prev) || hasUnitMismatch(curr);
    const directionWord =
      curr.revenueDirection === 'increase'
        ? 'increased'
        : curr.revenueDirection === 'decrease'
          ? 'declined'
          : 'stayed flat';
    const pctMagnitude = formatPct(Math.abs(curr.revenueGrowthPct));
    const changePhrase =
      curr.revenueDirection === 'flat'
        ? 'remained unchanged'
        : `${directionWord} by ${pctMagnitude}`;

    const text = involvesUnitAnomaly
      ? `Using declared figures, revenue ${changePhrase} from ${formatInr(prev.revenueInr)} in FY ${prev.financialYear} to ${formatInr(curr.revenueInr)} in FY ${curr.financialYear}. Treat this comparison cautiously: a suspected unit mismatch affects ${hasUnitMismatch(curr) ? `FY ${curr.financialYear}` : `FY ${prev.financialYear}`}, so the apparent swing may reflect a reporting unit error rather than an actual business change.`
      : `Declared revenue ${changePhrase} from ${formatInr(prev.revenueInr)} in FY ${prev.financialYear} to ${formatInr(curr.revenueInr)} in FY ${curr.financialYear}. The filings do not specify what caused this change.`;

    claims.push({
      id: `rev-yoy-${curr.financialYear}`,
      kind: involvesUnitAnomaly ? 'caveat' : 'fact',
      headline: involvesUnitAnomaly
        ? `Cautious revenue comparison for FY ${curr.financialYear}`
        : `Revenue ${directionWord} in FY ${curr.financialYear}`,
      text,
      evidence: makeEvidence({
        financialYears: [prev.financialYear, curr.financialYear],
        metricIds: [
          `${prev.financialYear}.revenueInr`,
          `${curr.financialYear}.revenueInr`,
          `${curr.financialYear}.revenueGrowthPct`,
        ],
        observationIds: getObservationId(metrics, `rev-growth-${curr.financialYear}`),
        filingIds: uniqueStrings(
          [prev.activeFilingId, curr.activeFilingId].filter(
            (id): id is string => id !== null,
          ),
        ),
        supportingValues: {
          previousRevenueInr: prev.revenueInr,
          currentRevenueInr: curr.revenueInr,
          revenueGrowthPct: curr.revenueGrowthPct,
        },
        issueCodes: uniqueIssueCodes(
          prev.issueCodes.filter((c) => c === 'SUSPECTED_UNIT_MISMATCH'),
          curr.issueCodes.filter((c) => c === 'SUSPECTED_UNIT_MISMATCH'),
        ),
      }),
    });
  }

  return {
    id: 'revenue-story',
    title: 'Revenue Story',
    summary:
      'Year-over-year revenue movements based strictly on declared figures, with gaps and unit-mismatch cautions highlighted.',
    claims,
  };
}

function buildProfitabilityStory(
  metrics: FinancialMetricsResult,
  reported: readonly FinancialYearMetrics[],
): StorySection {
  const claims: StoryClaim[] = [];

  if (reported.length === 0) {
    claims.push({
      id: 'profit-no-data',
      kind: 'caveat',
      headline: 'No reported profit data available',
      text: 'No resolved Accounts filings contain profit or margin data to evaluate.',
      evidence: makeEvidence({
        financialYears: metrics.summary.missingYears,
        issueCodes:
          metrics.summary.missingYears.length > 0 ? ['MISSING_FINANCIAL_YEAR'] : [],
      }),
    });
    return {
      id: 'profitability-story',
      title: 'Profitability Story',
      summary: 'No profitability figures are available to narrate.',
      claims,
    };
  }

  const profitYears = reported.filter((y) => y.profitInr !== null);
  const profitableCount = profitYears.filter((y) => (y.profitInr ?? 0) > 0).length;
  const lossCount = profitYears.filter((y) => (y.profitInr ?? 0) < 0).length;

  claims.push({
    id: 'profit-overview',
    kind: 'fact',
    headline: 'Profit and loss overview',
    text: `Across ${profitYears.length} reported year${profitYears.length === 1 ? '' : 's'}, the company reported a profit in ${profitableCount} year${profitableCount === 1 ? '' : 's'} and a loss in ${lossCount} year${lossCount === 1 ? '' : 's'}. Profitability is evaluated strictly from reported revenue and profit figures.`,
    evidence: makeEvidence({
      financialYears: profitYears.map((y) => y.financialYear),
      metricIds: profitYears.map((y) => `${y.financialYear}.profitInr`),
      filingIds: uniqueStrings(
        profitYears.flatMap((y) => (y.activeFilingId ? [y.activeFilingId] : [])),
      ),
      supportingValues: {
        reportedProfitYears: profitYears.length,
        profitableYears: profitableCount,
        lossYears: lossCount,
      },
    }),
  });

  // Transitions (loss -> profit and profit -> loss)
  for (let i = 1; i < metrics.years.length; i++) {
    const prev = metrics.years[i - 1];
    const curr = metrics.years[i];

    if (
      curr.profitTransition !== 'loss_to_profit' &&
      curr.profitTransition !== 'profit_to_loss'
    ) {
      continue;
    }

    const involvesUnitAnomaly = hasUnitMismatch(prev) || hasUnitMismatch(curr);
    const isRecovery = curr.profitTransition === 'loss_to_profit';
    const text = isRecovery
      ? `In FY ${curr.financialYear}, the company moved from a loss of ${formatInr(Math.abs(prev.profitInr ?? 0))} (FY ${prev.financialYear}) to a profit of ${formatInr(curr.profitInr ?? 0)}, an absolute change of ${formatSignedInr(curr.profitChangeInr ?? 0)}. Conventional profit growth percentage is omitted across a sign change, and the filings do not explain what drove the turnaround.`
      : `In FY ${curr.financialYear}, the company moved from a profit of ${formatInr(prev.profitInr ?? 0)} (FY ${prev.financialYear}) to a loss of ${formatInr(Math.abs(curr.profitInr ?? 0))}, an absolute change of ${formatSignedInr(curr.profitChangeInr ?? 0)}. Conventional profit growth percentage is omitted across a sign change, and the filings do not specify what caused the loss.`;

    claims.push({
      id: `profit-transition-${curr.financialYear}`,
      kind: involvesUnitAnomaly ? 'caveat' : 'fact',
      headline: isRecovery
        ? `Moved from loss to profit in FY ${curr.financialYear}`
        : `Moved from profit to loss in FY ${curr.financialYear}`,
      text,
      evidence: makeEvidence({
        financialYears: [prev.financialYear, curr.financialYear],
        metricIds: [
          `${prev.financialYear}.profitInr`,
          `${curr.financialYear}.profitInr`,
          `${curr.financialYear}.profitChangeInr`,
        ],
        observationIds: getObservationId(
          metrics,
          `profit-transition-${curr.financialYear}`,
        ),
        filingIds: uniqueStrings(
          [prev.activeFilingId, curr.activeFilingId].filter(
            (id): id is string => id !== null,
          ),
        ),
        supportingValues: {
          previousProfitInr: prev.profitInr,
          currentProfitInr: curr.profitInr,
          profitChangeInr: curr.profitChangeInr,
        },
        issueCodes: involvesUnitAnomaly ? ['SUSPECTED_UNIT_MISMATCH'] : [],
      }),
    });
  }

  // Concise net profit margin trend across reliable (non-anomalous) reported years
  const marginYears = reported.filter(
    (y) => y.netProfitMarginPct !== null && !y.hasAnomaly,
  );
  if (marginYears.length >= 2) {
    const firstM = marginYears[0];
    const lastM = marginYears[marginYears.length - 1];
    const marginDelta =
      (lastM.netProfitMarginPct ?? 0) - (firstM.netProfitMarginPct ?? 0);
    const trendWord =
      marginDelta > 0
        ? 'improved'
        : marginDelta < 0
          ? 'declined'
          : 'remained steady';

    claims.push({
      id: 'profit-margin-trend',
      kind: 'interpretation',
      headline: 'Net profit margin trend',
      text: `Across non-flagged reported years, net profit margin ${trendWord} from ${formatPct(firstM.netProfitMarginPct ?? 0)} in FY ${firstM.financialYear} to ${formatPct(lastM.netProfitMarginPct ?? 0)} in FY ${lastM.financialYear} (${formatSignedPctPoints(marginDelta)}). Margin changes show how much of reported revenue stayed as profit, without identifying underlying cost drivers.`,
      evidence: makeEvidence({
        financialYears: [firstM.financialYear, lastM.financialYear],
        metricIds: [
          `${firstM.financialYear}.netProfitMarginPct`,
          `${lastM.financialYear}.netProfitMarginPct`,
        ],
        filingIds: uniqueStrings(
          [firstM.activeFilingId, lastM.activeFilingId].filter(
            (id): id is string => id !== null,
          ),
        ),
        supportingValues: {
          startMarginPct: firstM.netProfitMarginPct,
          endMarginPct: lastM.netProfitMarginPct,
          marginChangePctPoints: marginDelta,
        },
      }),
    });
  } else if (marginYears.length === 1) {
    const only = marginYears[0];
    const netProfitMarginPct = only.netProfitMarginPct;
    if (netProfitMarginPct !== null) {
      claims.push({
        id: 'profit-margin-single',
        kind: 'fact',
        headline: `Net profit margin in FY ${only.financialYear}`,
        text: `Net profit margin was ${formatPct(netProfitMarginPct)} in FY ${only.financialYear}.`,
        evidence: makeEvidence({
          financialYears: [only.financialYear],
          metricIds: [`${only.financialYear}.netProfitMarginPct`],
          filingIds: only.activeFilingId ? [only.activeFilingId] : [],
          supportingValues: { netProfitMarginPct },
        }),
      });
    }
  }

  for (const year of metrics.years) {
    if (year.isMissing) {
      claims.push({
        id: `profit-missing-${year.financialYear}`,
        kind: 'caveat',
        headline: `Missing profitability data for FY ${year.financialYear}`,
        text: `Profit and net profit margin are unavailable for FY ${year.financialYear} because no Accounts filing was recorded.`,
        evidence: makeEvidence({
          financialYears: [year.financialYear],
          metricIds: [
            `${year.financialYear}.profitInr`,
            `${year.financialYear}.netProfitMarginPct`,
          ],
          observationIds: getObservationId(metrics, `missing-fy-${year.financialYear}`),
          supportingValues: { profitInr: null, netProfitMarginPct: null },
          issueCodes: year.issueCodes,
        }),
      });
    } else if (year.hasAnomaly) {
      claims.push({
        id: `profit-anomaly-${year.financialYear}`,
        kind: 'caveat',
        headline: `Margin caveat for flagged FY ${year.financialYear}`,
        text: `FY ${year.financialYear} (${year.activeFilingId ?? 'flagged filing'}) reports profit of ${year.profitInr !== null ? formatInr(year.profitInr) : 'null'}${year.netProfitMarginPct !== null ? ` and a net profit margin of ${formatPct(year.netProfitMarginPct)}` : ''}. Because this year carries a suspected unit mismatch, verify the original filing before treating these figures as confirmed.`,
        evidence: makeEvidence({
          financialYears: [year.financialYear],
          metricIds: [
            `${year.financialYear}.profitInr`,
            `${year.financialYear}.netProfitMarginPct`,
          ],
          observationIds: getObservationId(
            metrics,
            `anomaly-${year.financialYear}-SUSPECTED_UNIT_MISMATCH`,
          ),
          filingIds: year.activeFilingId ? [year.activeFilingId] : [],
          supportingValues: {
            profitInr: year.profitInr,
            netProfitMarginPct: year.netProfitMarginPct,
          },
          issueCodes: year.issueCodes.filter((c) => c === 'SUSPECTED_UNIT_MISMATCH'),
        }),
      });
    }
  }

  return {
    id: 'profitability-story',
    title: 'Profitability Story',
    summary:
      'Tracks profit-and-loss transitions and net profit margin trends strictly from reported figures.',
    claims,
  };
}

function buildTurningPoints(
  metrics: FinancialMetricsResult,
  reported: readonly FinancialYearMetrics[],
): StorySection {
  const claims: StoryClaim[] = [];

  for (let i = 0; i < metrics.years.length; i++) {
    const curr = metrics.years[i];
    const prev = i > 0 ? metrics.years[i - 1] : null;

    if (curr.profitTransition === 'loss_to_profit' && prev) {
      claims.push({
        id: `tp-recovery-${curr.financialYear}`,
        kind: 'fact',
        headline: `FY ${curr.financialYear}: First move from loss to profit`,
        text: `Shifted from a loss (${formatInr(Math.abs(prev.profitInr ?? 0))}) in FY ${prev.financialYear} to a profit (${formatInr(curr.profitInr ?? 0)}) in FY ${curr.financialYear}.`,
        evidence: makeEvidence({
          financialYears: [prev.financialYear, curr.financialYear],
          metricIds: [
            `${curr.financialYear}.profitInr`,
            `${curr.financialYear}.profitChangeInr`,
          ],
          observationIds: getObservationId(
            metrics,
            `profit-transition-${curr.financialYear}`,
          ),
          filingIds: uniqueStrings(
            [prev.activeFilingId, curr.activeFilingId].filter(
              (id): id is string => id !== null,
            ),
          ),
          supportingValues: {
            previousProfitInr: prev.profitInr,
            currentProfitInr: curr.profitInr,
            profitChangeInr: curr.profitChangeInr,
          },
        }),
      });
    } else if (curr.profitTransition === 'profit_to_loss' && prev) {
      claims.push({
        id: `tp-reversal-${curr.financialYear}`,
        kind: 'fact',
        headline: `FY ${curr.financialYear}: Swing from profit to loss`,
        text: `Reversed from a profit (${formatInr(prev.profitInr ?? 0)}) in FY ${prev.financialYear} to a loss (${formatInr(Math.abs(curr.profitInr ?? 0))}) in FY ${curr.financialYear}${curr.revenueGrowthPct !== null ? `, while declared revenue changed by ${formatPct(curr.revenueGrowthPct)}` : ''}.`,
        evidence: makeEvidence({
          financialYears: [prev.financialYear, curr.financialYear],
          metricIds: [
            `${curr.financialYear}.profitInr`,
            `${curr.financialYear}.profitChangeInr`,
            `${curr.financialYear}.revenueGrowthPct`,
          ],
          observationIds: uniqueStrings([
            ...getObservationId(metrics, `profit-transition-${curr.financialYear}`),
            ...getObservationId(metrics, `rev-growth-${curr.financialYear}`),
          ]),
          filingIds: uniqueStrings(
            [prev.activeFilingId, curr.activeFilingId].filter(
              (id): id is string => id !== null,
            ),
          ),
          supportingValues: {
            previousProfitInr: prev.profitInr,
            currentProfitInr: curr.profitInr,
            profitChangeInr: curr.profitChangeInr,
            revenueGrowthPct: curr.revenueGrowthPct,
          },
        }),
      });
    } else if (curr.isMissing) {
      claims.push({
        id: `tp-missing-${curr.financialYear}`,
        kind: 'caveat',
        headline: `FY ${curr.financialYear}: Break in the filing record`,
        text: `Missing Accounts filing interrupts the continuous year-over-year timeline between adjacent periods.`,
        evidence: makeEvidence({
          financialYears: [curr.financialYear],
          observationIds: getObservationId(metrics, `missing-fy-${curr.financialYear}`),
          supportingValues: { revenueInr: null, profitInr: null },
          issueCodes: curr.issueCodes,
        }),
      });
    } else if (curr.status === 'revised') {
      claims.push({
        id: `tp-revised-${curr.financialYear}`,
        kind: 'fact',
        headline: `FY ${curr.financialYear}: Revised Accounts filing adopted`,
        text: `Analysis uses explicit revision ${curr.activeFilingId ?? 'N/A'} (revenue ${curr.revenueInr !== null ? formatInr(curr.revenueInr) : 'null'}, profit ${curr.profitInr !== null ? formatInr(curr.profitInr) : 'null'}).`,
        evidence: makeEvidence({
          financialYears: [curr.financialYear],
          metricIds: [
            `${curr.financialYear}.revenueInr`,
            `${curr.financialYear}.profitInr`,
          ],
          filingIds: curr.activeFilingId ? [curr.activeFilingId] : [],
          supportingValues: {
            revenueInr: curr.revenueInr,
            profitInr: curr.profitInr,
          },
          issueCodes: curr.issueCodes.filter((c) => c === 'MULTIPLE_ACCOUNTS_FOR_FY'),
        }),
      });
    } else if (curr.hasAnomaly) {
      claims.push({
        id: `tp-anomaly-${curr.financialYear}`,
        kind: 'caveat',
        headline: `FY ${curr.financialYear}: Possible reporting inconsistency (not a confirmed business shift)`,
        text: `Declared revenue drops to ${curr.revenueInr !== null ? formatInr(curr.revenueInr) : 'null'} on ${curr.activeFilingId ?? 'this filing'}, which triggers a suspected unit mismatch flag. Treat this as a data verification point rather than a confirmed turning point.`,
        evidence: makeEvidence({
          financialYears: [curr.financialYear],
          metricIds: [
            `${curr.financialYear}.revenueInr`,
            `${curr.financialYear}.profitInr`,
          ],
          observationIds: getObservationId(
            metrics,
            `anomaly-${curr.financialYear}-SUSPECTED_UNIT_MISMATCH`,
          ),
          filingIds: curr.activeFilingId ? [curr.activeFilingId] : [],
          supportingValues: {
            revenueInr: curr.revenueInr,
            profitInr: curr.profitInr,
          },
          issueCodes: curr.issueCodes.filter((c) => c === 'SUSPECTED_UNIT_MISMATCH'),
        }),
      });
    }
  }

  // Add latest reported year as a clear anchor when at least 2 years exist
  if (reported.length >= 2) {
    const latest = reported[reported.length - 1];
    claims.push({
      id: `tp-latest-${latest.financialYear}`,
      kind: latest.hasAnomaly ? 'caveat' : 'fact',
      headline: `FY ${latest.financialYear}: Latest reported position`,
      text: `Latest available Accounts filing (${latest.activeFilingId ?? 'N/A'}) reports revenue of ${latest.revenueInr !== null ? formatInr(latest.revenueInr) : 'null'} and profit of ${latest.profitInr !== null ? formatInr(latest.profitInr) : 'null'}.`,
      evidence: makeEvidence({
        financialYears: [latest.financialYear],
        metricIds: [
          `${latest.financialYear}.revenueInr`,
          `${latest.financialYear}.profitInr`,
          `${latest.financialYear}.netProfitMarginPct`,
        ],
        filingIds: latest.activeFilingId ? [latest.activeFilingId] : [],
        supportingValues: {
          revenueInr: latest.revenueInr,
          profitInr: latest.profitInr,
          netProfitMarginPct: latest.netProfitMarginPct,
        },
        issueCodes: latest.issueCodes,
      }),
    });
  }

  return {
    id: 'turning-points',
    title: 'Important Turning Points',
    summary:
      claims.length > 0
        ? 'Key shifts, missing-year breaks, revisions, and flagged verification points across the timeline.'
        : 'No major turning points were detected in the available records.',
    claims,
  };
}

function buildDataQualitySection(metrics: FinancialMetricsResult): StorySection {
  const claims: StoryClaim[] = [];

  // Suspected unit mismatch anomalies
  for (const year of metrics.years.filter((y) => hasUnitMismatch(y))) {
    const adjacent = metrics.years
      .filter((other) => {
        const idx = metrics.years.indexOf(other);
        const currIdx = metrics.years.indexOf(year);
        return Math.abs(idx - currIdx) === 1;
      })
      .map((other) => other.financialYear);

    claims.push({
      id: `dq-unit-mismatch-${year.financialYear}`,
      kind: 'caveat',
      headline: `Suspected unit mismatch in FY ${year.financialYear}`,
      text: `Filing ${year.activeFilingId ?? 'N/A'} reports declared revenue of ${year.revenueInr !== null ? formatInr(year.revenueInr) : 'null'} and profit of ${year.profitInr !== null ? formatInr(year.profitInr) : 'null'}. These figures are preserved unchanged, but the sudden scale drop suggests a possible unit-label error rather than a verified business collapse. Comparisons with adjacent years (${adjacent.map((fy) => `FY ${fy}`).join(' and ')}) carry caution.`,
      evidence: makeEvidence({
        financialYears: uniqueStrings([year.financialYear, ...adjacent]),
        metricIds: [
          `${year.financialYear}.revenueInr`,
          `${year.financialYear}.profitInr`,
        ],
        observationIds: getObservationId(
          metrics,
          `anomaly-${year.financialYear}-SUSPECTED_UNIT_MISMATCH`,
        ),
        filingIds: year.activeFilingId ? [year.activeFilingId] : [],
        supportingValues: {
          revenueInr: year.revenueInr,
          profitInr: year.profitInr,
        },
        issueCodes: ['SUSPECTED_UNIT_MISMATCH'],
      }),
    });
  }

  // Missing years
  for (const fy of metrics.summary.missingYears) {
    claims.push({
      id: `dq-missing-${fy}`,
      kind: 'caveat',
      headline: `Missing Accounts filing for FY ${fy}`,
      text: `No Accounts filing exists for FY ${fy}. Missing values remain null (never converted to zero or interpolated), which makes year-over-year comparisons crossing this gap unavailable.`,
      evidence: makeEvidence({
        financialYears: [fy],
        observationIds: getObservationId(metrics, `missing-fy-${fy}`),
        supportingValues: { revenueInr: null, profitInr: null },
        issueCodes: ['MISSING_FINANCIAL_YEAR'],
      }),
    });
  }

  // Revised filings
  for (const year of metrics.years.filter((y) => y.status === 'revised')) {
    claims.push({
      id: `dq-revised-${year.financialYear}`,
      kind: 'fact',
      headline: `Revised filing used for FY ${year.financialYear}`,
      text: `Multiple Accounts filings exist for FY ${year.financialYear}. Explicit revision ${year.activeFilingId ?? 'N/A'} is used for all metrics here while the earlier original remains preserved in normalized history.`,
      evidence: makeEvidence({
        financialYears: [year.financialYear],
        filingIds: year.activeFilingId ? [year.activeFilingId] : [],
        supportingValues: {
          revenueInr: year.revenueInr,
          profitInr: year.profitInr,
        },
        issueCodes: ['MULTIPLE_ACCOUNTS_FOR_FY'],
      }),
    });
  }

  // Duplicate filing IDs visible in timeline years
  const duplicateYears = metrics.years.filter((y) =>
    y.issueCodes.includes('DUPLICATE_FILING_ID'),
  );
  for (const year of duplicateYears) {
    claims.push({
      id: `dq-duplicate-${year.financialYear}`,
      kind: 'fact',
      headline: `Duplicate filing ID handled in FY ${year.financialYear}`,
      text: `Duplicate filing record ${year.activeFilingId ?? 'N/A'} appeared more than once in the raw dataset. Metrics count it only once using the canonical entry while raw duplicates remain preserved upstream.`,
      evidence: makeEvidence({
        financialYears: [year.financialYear],
        filingIds: year.activeFilingId ? [year.activeFilingId] : [],
        supportingValues: {
          revenueInr: year.revenueInr,
          profitInr: year.profitInr,
        },
        issueCodes: ['DUPLICATE_FILING_ID'],
      }),
    });
  }

  // Ambiguous same-FY conflicts
  for (const fy of metrics.summary.ambiguousYears) {
    claims.push({
      id: `dq-ambiguous-${fy}`,
      kind: 'caveat',
      headline: `Unresolved conflicting filings for FY ${fy}`,
      text: `Conflicting Accounts filings exist for FY ${fy} with no unambiguous revision marker. Figures are left null until reviewed.`,
      evidence: makeEvidence({
        financialYears: [fy],
        supportingValues: { revenueInr: null, profitInr: null },
        issueCodes: ['MULTIPLE_ACCOUNTS_FOR_FY'],
      }),
    });
  }

  // Mixed reporting units
  const mixedUnitYears = metrics.years.filter((y) =>
    y.issueCodes.includes('MIXED_UNIT_REPORTING'),
  );
  if (mixedUnitYears.length > 0) {
    claims.push({
      id: 'dq-mixed-units',
      kind: 'caveat',
      headline: 'Mixed reporting units normalized to INR',
      text: `Source Accounts filings switch between multiple units across years. Figures in this story use INR values converted from each filing's declared unit without altering the original raw records.`,
      evidence: makeEvidence({
        financialYears: mixedUnitYears.map((y) => y.financialYear),
        filingIds: uniqueStrings(
          mixedUnitYears.flatMap((y) => (y.activeFilingId ? [y.activeFilingId] : [])),
        ),
        supportingValues: { affectedYears: mixedUnitYears.length },
        issueCodes: ['MIXED_UNIT_REPORTING'],
      }),
    });
  }

  // Scope boundary claim (facts vs reporting limits)
  claims.push({
    id: 'dq-scope-limits',
    kind: 'fact',
    headline: 'Scope of financial evidence',
    text: SCOPE_LIMITS_CLAIM_TEXT,
    evidence: makeEvidence({
      financialYears: metrics.years.map((y) => y.financialYear),
      metricIds: ['summary.totalYears'],
      supportingValues: {
        totalYears: metrics.summary.totalYears,
        reportedYears: metrics.summary.reportedYears,
      },
    }),
  });

  return {
    id: 'data-quality',
    title: 'Data Quality and Cautions',
    summary:
      'Separates confirmed financial developments from missing data, revisions, duplicate entries, and possible reporting inconsistencies.',
    claims,
  };
}

/* -------------------------------------------------------------------------- */
/*                                Public API                                  */
/* -------------------------------------------------------------------------- */

/**
 * Generates a deterministic, evidence-backed `FinancialStory` strictly from
 * a `FinancialMetricsResult`.
 */
export function generateFinancialStory(
  metrics: FinancialMetricsResult,
): FinancialStory {
  const reported = metrics.years.filter(isReportedYear);
  const overallTone = deriveOverallTone(reported, metrics);
  const periodRange =
    metrics.years.length > 0
      ? `FY ${metrics.years[0].financialYear} to FY ${metrics.years[metrics.years.length - 1].financialYear}`
      : null;

  const executiveSummary = buildExecutiveSummary(metrics, reported, overallTone);
  const revenueStory = buildRevenueStory(metrics, reported);
  const profitabilityStory = buildProfitabilityStory(metrics, reported);
  const turningPoints = buildTurningPoints(metrics, reported);
  const dataQualityAndCautions = buildDataQualitySection(metrics);

  return {
    company: metrics.company,
    sourceNote: metrics.sourceNote,
    periodRange,
    overallTone,
    executiveSummary,
    revenueStory,
    profitabilityStory,
    turningPoints,
    dataQualityAndCautions,
    sections: [
      executiveSummary,
      revenueStory,
      profitabilityStory,
      turningPoints,
      dataQualityAndCautions,
    ],
    unavailableMetricsNotice: UNAVAILABLE_METRICS_NOTICE,
  };
}
