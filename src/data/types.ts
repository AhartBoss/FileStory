/**
 * TypeScript data model for FileStory.
 *
 * Design principles:
 * - Pure types only (compatible with `erasableSyntaxOnly` and `verbatimModuleSyntax`).
 * - Clear boundary: untrusted JSON enters as `unknown` (`UntrustedDatasetInput`) and must
 *   pass runtime validation (`RawDatasetValidationResult`) before being treated as `RawDataset`.
 * - `RawFiling`, `FilingForm`, and `FinancialUnit` stay strict; unknown or malformed inputs
 *   are reported via `ValidationError` rather than silently coerced or weakening raw types.
 * - Raw source records are preserved untouched via `readonly` fields and `raw` references.
 * - Missing or invalid financial values are represented as `null`, never `0`.
 * - Confirmed data issues and potential anomalies are tracked explicitly, never silently fixed.
 */

/* -------------------------------------------------------------------------- */
/*                                Shared Unions                               */
/* -------------------------------------------------------------------------- */

/** All filing form types found in the company filings dataset. */
export type FilingForm =
  | 'Incorporation'
  | 'Accounts'
  | 'Annual return'
  | 'Share allotment'
  | 'Loan registered'
  | 'Loan repaid'
  | 'Director left'
  | 'Director joined';

/** Reporting units used in Accounts filings (and implied INR for `_inr` fields). */
export type FinancialUnit = 'rupees' | 'lakhs' | 'crores';

/** Detected format of a filing's raw `filed` date string. */
export type DateFormat = 'iso' | 'dmy_slash' | 'unknown';

/**
 * Revision lifecycle state for a filing:
 * - `active`: normal active filing.
 * - `revised`: explicitly revised filing currently used for analysis.
 * - `superseded`: earlier filing replaced by a revision.
 * - `ambiguous`: unresolved revision relationship.
 * - `none`: revision handling does not apply.
 */
export type RevisionStatus =
  | 'active'
  | 'revised'
  | 'superseded'
  | 'ambiguous'
  | 'none';

/**
 * Availability status for a single financial-year slot in the timeline:
 * - `present`: ordinary available filing.
 * - `revised`: an explicitly revised filing is active.
 * - `missing`: no Accounts filing exists.
 * - `ambiguous`: conflicting filings cannot be resolved safely.
 */
export type TimelineEntryStatus = 'present' | 'missing' | 'revised' | 'ambiguous';

/** Distinguishes provable data problems from suspicious records needing review. */
export type IssueKind = 'confirmed_issue' | 'potential_anomaly';

/** Severity level for data quality reporting and UI badges. */
export type IssueSeverity = 'info' | 'warning' | 'error';

/** Machine-readable codes for data issues and potential anomalies. */
export type DataIssueCode =
  | 'DUPLICATE_FILING_ID'
  | 'NON_ISO_DATE_FORMAT'
  | 'INVALID_DATE'
  | 'MIXED_UNIT_REPORTING'
  | 'INVALID_FINANCIAL_VALUE'
  | 'MULTIPLE_ACCOUNTS_FOR_FY'
  | 'MISSING_FINANCIAL_YEAR'
  | 'OUT_OF_ORDER_DATE'
  | 'SUSPECTED_UNIT_MISMATCH'
  | 'LOAN_REPAID_BEFORE_REGISTERED'
  | 'LATE_FILING_DATE';

/* -------------------------------------------------------------------------- */
/*                             Raw Source Schema                              */
/* -------------------------------------------------------------------------- */

interface RawFilingBase {
  readonly id: string;
  /** Exact date string as provided in JSON (e.g. "2019-10-29" or "29/10/2019"). */
  readonly filed: string;
  readonly financial_year: string | null;
}

export interface RawIncorporationFiling extends RawFilingBase {
  readonly form: 'Incorporation';
  readonly financial_year: null;
  readonly directors: readonly string[];
  readonly capital_inr: number | null;
}

export interface RawAccountsFiling extends RawFilingBase {
  readonly form: 'Accounts';
  readonly unit: FinancialUnit;
  readonly revenue: number | null;
  readonly profit: number | null;
  readonly note?: string;
}

export interface RawAnnualReturnFiling extends RawFilingBase {
  readonly form: 'Annual return';
  readonly shareholders: number | null;
}

export interface RawShareAllotmentFiling extends RawFilingBase {
  readonly form: 'Share allotment';
  readonly financial_year: null;
  readonly shares: number | null;
  readonly raised_inr: number | null;
}

export interface RawLoanFiling extends RawFilingBase {
  readonly form: 'Loan registered' | 'Loan repaid';
  readonly financial_year: null;
  readonly lender: string;
  readonly amount_inr: number | null;
}

export interface RawDirectorChangeFiling extends RawFilingBase {
  readonly form: 'Director left' | 'Director joined';
  readonly financial_year: null;
  readonly name: string;
}

/** Discriminated union of every raw filing record type. */
export type RawFiling =
  | RawIncorporationFiling
  | RawAccountsFiling
  | RawAnnualReturnFiling
  | RawShareAllotmentFiling
  | RawLoanFiling
  | RawDirectorChangeFiling;

/** Exact top-level shape of a validated `public/sample-filings.json` dataset. */
export interface RawDataset {
  readonly note: string;
  readonly company: string;
  readonly filings: readonly RawFiling[];
}

/* -------------------------------------------------------------------------- */
/*                      Untrusted Input & Validation Boundary                 */
/* -------------------------------------------------------------------------- */

/** Untrusted parsed JSON input accepted by the runtime validation boundary. */
export type UntrustedDatasetInput = unknown;

/** Codes for schema-level errors found before untrusted input becomes a `RawDataset`. */
export type ValidationErrorCode =
  | 'INVALID_DATASET_SHAPE'
  | 'MISSING_REQUIRED_FIELD'
  | 'UNKNOWN_FILING_FORM'
  | 'UNKNOWN_FINANCIAL_UNIT'
  | 'INVALID_FIELD_TYPE'
  | 'INVALID_FINANCIAL_VALUE';

/**
 * Reports malformed input (such as unknown filing forms or units) without
 * silently coercing values or weakening the validated `RawFiling` union.
 */
export interface ValidationError {
  /** Path to the invalid value in the input JSON (e.g. "filings[6].unit"). */
  readonly path: string;
  readonly code: ValidationErrorCode;
  readonly message: string;
  /** Original uncoerced value that failed validation. */
  readonly receivedValue: unknown;
}

/** Discriminated result returned by runtime validation of untrusted input. */
export type RawDatasetValidationResult =
  | {
      readonly ok: true;
      readonly dataset: RawDataset;
      readonly errors: readonly [];
    }
  | {
      readonly ok: false;
      readonly dataset: null;
      readonly errors: readonly ValidationError[];
    };

/* -------------------------------------------------------------------------- */
/*                             Normalized Schema                              */
/* -------------------------------------------------------------------------- */

/** A single monetary figure keeping both its original form and INR-normalized value. */
export interface NormalizedFinancialValue {
  /** Original number from the source filing, or null if missing/invalid. */
  readonly rawValue: number | null;
  /** Original reporting unit from the source filing, or null if unknown. */
  readonly rawUnit: FinancialUnit | null;
  /**
   * Value converted to Indian Rupees (INR) without intentional rounding
   * (subject to standard JavaScript IEEE-754 floating-point precision),
   * or null if unavailable/invalid. Original value and unit remain retained.
   */
  readonly valueInr: number | null;
}

/**
 * Normalized wrapper around a single filing record.
 * Always keeps its original `sourceIndex` and unmodified `raw` record.
 */
export interface NormalizedFiling<TRaw extends RawFiling = RawFiling> {
  /** Zero-based position of this record inside `raw.filings`. */
  readonly sourceIndex: number;
  readonly id: string;
  readonly form: TRaw['form'];
  /** Exact `filed` string copied from the raw record. */
  readonly originalFiledDate: string;
  /** Parsed date in ISO format (YYYY-MM-DD), or null if invalid/unparseable. */
  readonly parsedDateIso: string | null;
  readonly dateFormat: DateFormat;
  /** Financial year label (e.g. "2023-24"), or null for event filings / missing FY. */
  readonly financialYear: string | null;
  /**
   * True when this record is a duplicate of a selected canonical filing with the same ID.
   * The canonical record is not necessarily the first record in source order
   * (for example, an ISO-date version may be preferred even if it occurs later).
   */
  readonly isDuplicate: boolean;
  /**
   * `sourceIndex` of the selected canonical filing this record duplicates,
   * or null if this record is unique or is itself the selected canonical record.
   */
  readonly duplicateOfSourceIndex: number | null;
  /**
   * Revision lifecycle state (`active`, `revised`, `superseded`, `ambiguous`, or `none`).
   * See `RevisionStatus` for exact semantics.
   */
  readonly revisionStatus: RevisionStatus;
  /** `sourceIndex` of the earlier filing replaced by this revision, if known. */
  readonly supersedesSourceIndex: number | null;
  /** Normalized revenue (populated on Accounts filings). */
  readonly revenue?: NormalizedFinancialValue;
  /** Normalized profit/loss (populated on Accounts filings; negative values allowed). */
  readonly profit?: NormalizedFinancialValue;
  /** Normalized monetary value for Incorporation, Share allotment, and Loan filings. */
  readonly monetaryAmount?: NormalizedFinancialValue;
  /** Optional free-text note from the source filing (e.g. "Revised"). */
  readonly note: string | null;
  /** Issue codes associated with this specific filing. */
  readonly issueCodes: readonly DataIssueCode[];
  /** Immutable reference to the original unmodified filing record. */
  readonly raw: TRaw;
}

/** Narrowed type for Accounts filings where `revenue` and `profit` are always present. */
export type NormalizedAccountsFiling = NormalizedFiling<RawAccountsFiling> & {
  readonly revenue: NormalizedFinancialValue;
  readonly profit: NormalizedFinancialValue;
};

/**
 * One financial year in the contiguous Accounts timeline.
 * Missing years (such as "2020-21") are represented explicitly with `null` values.
 */
export interface AccountsTimelineEntry {
  /** Indian financial year label (e.g. "2020-21"). */
  readonly financialYear: string;
  /** Timeline slot status (`present`, `revised`, `missing`, or `ambiguous`). See `TimelineEntryStatus`. */
  readonly status: TimelineEntryStatus;
  /** True when no Accounts filing exists for this financial year. */
  readonly isMissing: boolean;
  /** Active Accounts filing for this FY, or null when missing or unresolved/ambiguous. */
  readonly activeAccounts: NormalizedAccountsFiling | null;
  /** All non-duplicate Accounts filings for this FY (including superseded originals). */
  readonly accountsFilings: readonly NormalizedAccountsFiling[];
  /** Annual return filed for this FY, if present. */
  readonly annualReturn: NormalizedFiling<RawAnnualReturnFiling> | null;
  /** Mirrors `activeAccounts.revenue`, or null if missing/ambiguous. Never defaults to 0. */
  readonly revenue: NormalizedFinancialValue | null;
  /** Mirrors `activeAccounts.profit`, or null if missing/ambiguous. Never defaults to 0. */
  readonly profit: NormalizedFinancialValue | null;
  /** Issue codes affecting this financial-year slot (e.g. "MISSING_FINANCIAL_YEAR"). */
  readonly issueCodes: readonly DataIssueCode[];
}

/** Structured audit record for a confirmed data issue or potential anomaly. */
export interface DataIssue {
  readonly code: DataIssueCode;
  readonly kind: IssueKind;
  readonly severity: IssueSeverity;
  readonly message: string;
  /** Affected zero-based indices in `raw.filings` (empty for missing-FY gaps). */
  readonly affectedSourceIndices: readonly number[];
  /** Affected filing IDs, if applicable. */
  readonly affectedFilingIds: readonly string[];
  /** Related financial year, if applicable (e.g. "2020-21"). */
  readonly financialYear: string | null;
}

/** Complete output produced by the future normalization pipeline. */
export interface NormalizedDataset {
  readonly company: string;
  readonly sourceNote: string;
  /** Original unmodified dataset preserved for auditability. */
  readonly raw: RawDataset;
  /** 1:1 normalized records matching `raw.filings` (duplicates kept and flagged). */
  readonly filings: readonly NormalizedFiling[];
  /** Deduplicated filings sorted chronologically by `parsedDateIso`. */
  readonly uniqueFilings: readonly NormalizedFiling[];
  /** Contiguous FY timeline from earliest to latest financial year, including gaps. */
  readonly accountsTimeline: readonly AccountsTimelineEntry[];
  /** All confirmed data issues and potential anomalies detected across the dataset. */
  readonly issues: readonly DataIssue[];
}
