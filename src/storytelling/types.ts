/**
 * Type definitions for the deterministic FileStory storytelling layer.
 *
 * Pure types only (compatible with `erasableSyntaxOnly` and `verbatimModuleSyntax`).
 * Narrative generation is kept separate from UI formatting and presentation.
 */

import type { DataIssueCode } from '../data/types.ts';

/** Stable identifiers for each section of a generated financial story. */
export type StorySectionId =
  | 'executive-summary'
  | 'revenue-story'
  | 'profitability-story'
  | 'turning-points'
  | 'data-quality';

/**
 * Distinguishes verifiable statements from cautious assessments:
 * - `fact`: directly stated from available filings or computed metrics.
 * - `interpretation`: bounded takeaway derived strictly from reported trends.
 * - `caveat`: missing data, anomaly, or comparison warning limiting certainty.
 */
export type ClaimKind = 'fact' | 'interpretation' | 'caveat';

/** High-level directional summary of the story based on available figures. */
export type StoryTone =
  | 'positive'
  | 'mixed'
  | 'negative'
  | 'cautious'
  | 'insufficient_data';

/** Structured audit trail linking a claim back to underlying data. */
export interface ClaimEvidence {
  readonly financialYears: readonly string[];
  readonly metricIds: readonly string[];
  readonly observationIds: readonly string[];
  readonly filingIds: readonly string[];
  readonly supportingValues: Readonly<Record<string, number | null>>;
  readonly issueCodes: readonly DataIssueCode[];
}

/** A single plain-language, evidence-backed statement inside a story section. */
export interface StoryClaim {
  readonly id: string;
  readonly kind: ClaimKind;
  readonly headline: string;
  readonly text: string;
  readonly evidence: ClaimEvidence;
}

/** One structured chapter of the generated financial story. */
export interface StorySection {
  readonly id: StorySectionId;
  readonly title: string;
  readonly summary: string;
  readonly claims: readonly StoryClaim[];
}

/** Complete deterministic output produced by `generateFinancialStory`. */
export interface FinancialStory {
  readonly company: string;
  readonly sourceNote: string;
  readonly periodRange: string | null;
  readonly overallTone: StoryTone;
  readonly executiveSummary: StorySection;
  readonly revenueStory: StorySection;
  readonly profitabilityStory: StorySection;
  readonly turningPoints: StorySection;
  readonly dataQualityAndCautions: StorySection;
  /** Ordered convenience list containing all five story sections. */
  readonly sections: readonly StorySection[];
  /** Explicit statement noting which financial concepts are absent from the source data. */
  readonly unavailableMetricsNotice: string;
}
