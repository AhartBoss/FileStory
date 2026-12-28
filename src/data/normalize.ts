/**
 * Deterministic normalization engine for FileStory.
 *
 * Pipeline stages:
 *  1. Validate untrusted input via `validateDataset` (throws `DatasetValidationError` if invalid).
 *  2. Parse ISO (`YYYY-MM-DD`) and `DD/MM/YYYY` dates explicitly without mutating raw strings.
 *  3. Convert monetary values to INR using fixed unit multipliers (no intentional rounding).
 *  4. Detect duplicate filings non-destructively (preferring ISO-date records as canonical).
 *  5. Resolve explicit Accounts revisions while retaining superseded originals as history.
 *  6. Detect source-order vs chronological-order differences and sort `uniqueFilings`.
 *  7. Build a contiguous financial-year Accounts timeline with explicit `null` missing years.
 *  8. Flag suspected unit mismatches and loan repayment chronology anomalies without altering values.
 */

import type {
  AccountsTimelineEntry,
  DataIssue,
  DataIssueCode,
  DateFormat,
  FinancialUnit,
  NormalizedAccountsFiling,
  NormalizedDataset,
  NormalizedFiling,
  NormalizedFinancialValue,
  RawAnnualReturnFiling,
  RawDataset,
  RawFiling,
  RevisionStatus,
  TimelineEntryStatus,
  ValidationError,
} from './types.ts';
import { validateDataset } from './validate.ts';

const UNIT_MULTIPLIERS: Record<FinancialUnit, number> = {
  rupees: 1,
  lakhs: 100_000,
  crores: 10_000_000,
};

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const DMY_SLASH_PATTERN = /^(\d{2})\/(\d{2})\/(\d{4})$/;
const FY_PATTERN = /^(\d{4})-(\d{2})$/;

/** Error thrown when `normalizeDataset` receives input that fails runtime validation. */
export class DatasetValidationError extends Error {
  readonly errors: readonly ValidationError[];

  constructor(errors: readonly ValidationError[]) {
    const summary = errors
      .slice(0, 3)
      .map((err) => `${err.path}: ${err.message}`)
      .join('; ');
    const remaining = errors.length > 3 ? ` (+${errors.length - 3} more)` : '';
    super(`Dataset validation failed with ${errors.length} error(s): ${summary}${remaining}`);
    this.name = 'DatasetValidationError';
    this.errors = errors;
  }
}

interface ParsedDate {
  readonly iso: string | null;
  readonly format: DateFormat;
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const candidate = new Date(Date.UTC(year, month - 1, day));
  return (
    candidate.getUTCFullYear() === year &&
    candidate.getUTCMonth() === month - 1 &&
    candidate.getUTCDate() === day
  );
}

function parseFilingDate(rawDate: string): ParsedDate {
  const isoMatch = ISO_DATE_PATTERN.exec(rawDate);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (isValidCalendarDate(year, month, day)) {
      return { iso: rawDate, format: 'iso' };
    }
    return { iso: null, format: 'unknown' };
  }

  const dmyMatch = DMY_SLASH_PATTERN.exec(rawDate);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);
    if (isValidCalendarDate(year, month, day)) {
      return {
        iso: `${dmyMatch[3]}-${dmyMatch[2]}-${dmyMatch[1]}`,
        format: 'dmy_slash',
      };
    }
    return { iso: null, format: 'unknown' };
  }

  return { iso: null, format: 'unknown' };
}

function toNormalizedFinancialValue(
  rawValue: number | null,
  rawUnit: FinancialUnit | null,
): NormalizedFinancialValue {
  if (rawValue === null || !Number.isFinite(rawValue)) {
    return { rawValue: null, rawUnit, valueInr: null };
  }
  if (rawUnit === null) {
    return { rawValue, rawUnit: null, valueInr: null };
  }
  const converted = rawValue * UNIT_MULTIPLIERS[rawUnit];
  return {
    rawValue,
    rawUnit,
    valueInr: Number.isFinite(converted) ? converted : null,
  };
}

function compareStrings(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function compareByDateThenId(a: NormalizedFiling, b: NormalizedFiling): number {
  if (a.parsedDateIso !== b.parsedDateIso) {
    if (a.parsedDateIso === null) return 1;
    if (b.parsedDateIso === null) return -1;
    return compareStrings(a.parsedDateIso, b.parsedDateIso);
  }
  const idDiff = compareStrings(a.id, b.id);
  if (idDiff !== 0) return idDiff;
  return a.sourceIndex - b.sourceIndex;
}

function parseFinancialYearStart(fy: string | null): number | null {
  if (fy === null) return null;
  const match = FY_PATTERN.exec(fy);
  if (!match) return null;
  const startYear = Number(match[1]);
  const endShort = Number(match[2]);
  if (endShort !== (startYear + 1) % 100) {
    return null;
  }
  return startYear;
}

function formatFinancialYear(startYear: number): string {
  const endShort = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}-${endShort}`;
}

function getPayloadSignature(filing: NormalizedFiling): string {
  const dateKey = filing.parsedDateIso ?? filing.originalFiledDate;
  const raw = filing.raw;

  switch (raw.form) {
    case 'Accounts':
      return JSON.stringify([
        raw.form,
        dateKey,
        raw.financial_year,
        raw.unit,
        raw.revenue,
        raw.profit,
        raw.note ?? null,
      ]);
    case 'Annual return':
      return JSON.stringify([raw.form, dateKey, raw.financial_year, raw.shareholders]);
    case 'Incorporation':
      return JSON.stringify([
        raw.form,
        dateKey,
        raw.financial_year,
        raw.directors,
        raw.capital_inr,
      ]);
    case 'Share allotment':
      return JSON.stringify([
        raw.form,
        dateKey,
        raw.financial_year,
        raw.shares,
        raw.raised_inr,
      ]);
    case 'Loan registered':
    case 'Loan repaid':
      return JSON.stringify([
        raw.form,
        dateKey,
        raw.financial_year,
        raw.lender,
        raw.amount_inr,
      ]);
    case 'Director left':
    case 'Director joined':
      return JSON.stringify([raw.form, dateKey, raw.financial_year, raw.name]);
  }
}

function addIssueCode(
  bucket: Map<number, Set<DataIssueCode>>,
  sourceIndex: number,
  code: DataIssueCode,
): void {
  let codes = bucket.get(sourceIndex);
  if (!codes) {
    codes = new Set<DataIssueCode>();
    bucket.set(sourceIndex, codes);
  }
  codes.add(code);
}

function addFyIssueCode(
  bucket: Map<string, Set<DataIssueCode>>,
  fy: string,
  code: DataIssueCode,
): void {
  let codes = bucket.get(fy);
  if (!codes) {
    codes = new Set<DataIssueCode>();
    bucket.set(fy, codes);
  }
  codes.add(code);
}

function isAccountsFiling(
  filing: NormalizedFiling,
): filing is NormalizedAccountsFiling {
  return filing.form === 'Accounts';
}

function isAnnualReturnFiling(
  filing: NormalizedFiling,
): filing is NormalizedFiling<RawAnnualReturnFiling> {
  return filing.form === 'Annual return';
}

function isExplicitRevision(filing: NormalizedAccountsFiling): boolean {
  return filing.note !== null && /\brevised\b/i.test(filing.note);
}

function buildInitialFiling(
  raw: RawFiling,
  sourceIndex: number,
  issues: DataIssue[],
  filingIssueCodes: Map<number, Set<DataIssueCode>>,
): NormalizedFiling {
  const parsedDate = parseFilingDate(raw.filed);

  if (parsedDate.format === 'dmy_slash' && parsedDate.iso !== null) {
    addIssueCode(filingIssueCodes, sourceIndex, 'NON_ISO_DATE_FORMAT');
    issues.push({
      code: 'NON_ISO_DATE_FORMAT',
      kind: 'confirmed_issue',
      severity: 'warning',
      message: `Filing ${raw.id} uses DD/MM/YYYY date format ("${raw.filed}") instead of ISO YYYY-MM-DD (parsed as "${parsedDate.iso}").`,
      affectedSourceIndices: [sourceIndex],
      affectedFilingIds: [raw.id],
      financialYear: raw.financial_year,
    });
  } else if (parsedDate.format === 'unknown') {
    addIssueCode(filingIssueCodes, sourceIndex, 'INVALID_DATE');
    issues.push({
      code: 'INVALID_DATE',
      kind: 'confirmed_issue',
      severity: 'error',
      message: `Filing ${raw.id} has an invalid or unrecognized date string ("${raw.filed}").`,
      affectedSourceIndices: [sourceIndex],
      affectedFilingIds: [raw.id],
      financialYear: raw.financial_year,
    });
  }

  const base = {
    sourceIndex,
    id: raw.id,
    form: raw.form,
    originalFiledDate: raw.filed,
    parsedDateIso: parsedDate.iso,
    dateFormat: parsedDate.format,
    financialYear: raw.financial_year,
    isDuplicate: false,
    duplicateOfSourceIndex: null,
    revisionStatus: 'none' as RevisionStatus,
    supersedesSourceIndex: null,
    note: raw.form === 'Accounts' ? (raw.note ?? null) : null,
    issueCodes: [] as readonly DataIssueCode[],
    raw,
  };

  switch (raw.form) {
    case 'Accounts':
      return {
        ...base,
        revenue: toNormalizedFinancialValue(raw.revenue, raw.unit),
        profit: toNormalizedFinancialValue(raw.profit, raw.unit),
      };
    case 'Incorporation':
      return {
        ...base,
        monetaryAmount: toNormalizedFinancialValue(raw.capital_inr, 'rupees'),
      };
    case 'Share allotment':
      return {
        ...base,
        monetaryAmount: toNormalizedFinancialValue(raw.raised_inr, 'rupees'),
      };
    case 'Loan registered':
    case 'Loan repaid':
      return {
        ...base,
        monetaryAmount: toNormalizedFinancialValue(raw.amount_inr, 'rupees'),
      };
    case 'Annual return':
    case 'Director left':
    case 'Director joined':
      return base;
  }
}

interface DuplicateResolution {
  readonly isDuplicate: boolean;
  readonly duplicateOfSourceIndex: number | null;
}

function detectDuplicates(
  filings: readonly NormalizedFiling[],
  issues: DataIssue[],
  filingIssueCodes: Map<number, Set<DataIssueCode>>,
): Map<number, DuplicateResolution> {
  const resolutions = new Map<number, DuplicateResolution>();
  const byId = new Map<string, NormalizedFiling[]>();

  for (const filing of filings) {
    const group = byId.get(filing.id);
    if (group) {
      group.push(filing);
    } else {
      byId.set(filing.id, [filing]);
    }
  }

  for (const [id, group] of byId.entries()) {
    if (group.length < 2) continue;

    // Group matching payloads under the same ID.
    const bySignature = new Map<string, NormalizedFiling[]>();
    for (const filing of group) {
      const signature = getPayloadSignature(filing);
      const bucket = bySignature.get(signature);
      if (bucket) {
        bucket.push(filing);
      } else {
        bySignature.set(signature, [filing]);
      }
    }

    if (bySignature.size === 1) {
      // Exact duplicates: prefer an ISO-date record as canonical even if it occurs later.
      const ordered = [...group].sort((a, b) => {
        const aIso = a.dateFormat === 'iso' ? 0 : 1;
        const bIso = b.dateFormat === 'iso' ? 0 : 1;
        if (aIso !== bIso) return aIso - bIso;
        return a.sourceIndex - b.sourceIndex;
      });
      const canonical = ordered[0];

      for (const duplicate of ordered.slice(1)) {
        resolutions.set(duplicate.sourceIndex, {
          isDuplicate: true,
          duplicateOfSourceIndex: canonical.sourceIndex,
        });
      }

      const indices = group.map((f) => f.sourceIndex);
      for (const idx of indices) {
        addIssueCode(filingIssueCodes, idx, 'DUPLICATE_FILING_ID');
      }

      issues.push({
        code: 'DUPLICATE_FILING_ID',
        kind: 'confirmed_issue',
        severity: 'warning',
        message: `Duplicate filing ID "${id}" appears ${group.length} times with equivalent payload; sourceIndex ${canonical.sourceIndex} (${canonical.dateFormat}) was selected as canonical while all raw entries are preserved.`,
        affectedSourceIndices: indices,
        affectedFilingIds: [id],
        financialYear: canonical.financialYear,
      });
    } else {
      // Conflicting records share the same ID — do not discard or mark either as duplicate.
      const indices = group.map((f) => f.sourceIndex);
      for (const idx of indices) {
        addIssueCode(filingIssueCodes, idx, 'DUPLICATE_FILING_ID');
      }

      issues.push({
        code: 'DUPLICATE_FILING_ID',
        kind: 'confirmed_issue',
        severity: 'error',
        message: `Filing ID "${id}" appears ${group.length} times with conflicting payloads; none were discarded or deduplicated.`,
        affectedSourceIndices: indices,
        affectedFilingIds: [id],
        financialYear: group[0].financialYear,
      });
    }
  }

  return resolutions;
}

interface RevisionResolution {
  readonly status: RevisionStatus;
  readonly supersedesSourceIndex: number | null;
}

function detectRevisions(
  uniqueAccounts: readonly NormalizedAccountsFiling[],
  issues: DataIssue[],
  filingIssueCodes: Map<number, Set<DataIssueCode>>,
  fyIssueCodes: Map<string, Set<DataIssueCode>>,
): {
  readonly filingRevisions: Map<number, RevisionResolution>;
  readonly fyGroups: Map<string, NormalizedAccountsFiling[]>;
  readonly fyStatuses: Map<string, TimelineEntryStatus>;
  readonly fyActive: Map<string, NormalizedAccountsFiling | null>;
} {
  const filingRevisions = new Map<number, RevisionResolution>();
  const fyGroups = new Map<string, NormalizedAccountsFiling[]>();
  const fyStatuses = new Map<string, TimelineEntryStatus>();
  const fyActive = new Map<string, NormalizedAccountsFiling | null>();

  for (const filing of uniqueAccounts) {
    if (filing.financialYear === null) continue;
    const bucket = fyGroups.get(filing.financialYear);
    if (bucket) {
      bucket.push(filing);
    } else {
      fyGroups.set(filing.financialYear, [filing]);
    }
  }

  for (const [fy, group] of fyGroups.entries()) {
    if (group.length === 1) {
      const only = group[0];
      filingRevisions.set(only.sourceIndex, {
        status: 'active',
        supersedesSourceIndex: null,
      });
      fyStatuses.set(fy, 'present');
      fyActive.set(fy, only);
      continue;
    }

    const ordered = [...group].sort(compareByDateThenId);
    const revisedCandidates = ordered.filter(isExplicitRevision);
    const allDatesValid = ordered.every((f) => f.parsedDateIso !== null);
    const indices = ordered.map((f) => f.sourceIndex);
    const ids = ordered.map((f) => f.id);

    addFyIssueCode(fyIssueCodes, fy, 'MULTIPLE_ACCOUNTS_FOR_FY');
    for (const idx of indices) {
      addIssueCode(filingIssueCodes, idx, 'MULTIPLE_ACCOUNTS_FOR_FY');
    }

    const latest = ordered[ordered.length - 1];
    const earlier = ordered.slice(0, -1);
    const canResolveCleanly =
      allDatesValid &&
      revisedCandidates.length === 1 &&
      revisedCandidates[0].sourceIndex === latest.sourceIndex;

    if (canResolveCleanly) {
      for (const oldFiling of earlier) {
        filingRevisions.set(oldFiling.sourceIndex, {
          status: 'superseded',
          supersedesSourceIndex: null,
        });
      }
      filingRevisions.set(latest.sourceIndex, {
        status: 'revised',
        supersedesSourceIndex: earlier[earlier.length - 1].sourceIndex,
      });
      fyStatuses.set(fy, 'revised');
      fyActive.set(fy, latest);

      issues.push({
        code: 'MULTIPLE_ACCOUNTS_FOR_FY',
        kind: 'confirmed_issue',
        severity: 'info',
        message: `Financial year ${fy} has ${ordered.length} Accounts filings (${ids.join(', ')}). Explicit revision ${latest.id} is selected as active; earlier filing(s) remain preserved as superseded history.`,
        affectedSourceIndices: indices,
        affectedFilingIds: ids,
        financialYear: fy,
      });
    } else {
      for (const filing of ordered) {
        filingRevisions.set(filing.sourceIndex, {
          status: 'ambiguous',
          supersedesSourceIndex: null,
        });
      }
      fyStatuses.set(fy, 'ambiguous');
      fyActive.set(fy, null);

      issues.push({
        code: 'MULTIPLE_ACCOUNTS_FOR_FY',
        kind: 'confirmed_issue',
        severity: 'warning',
        message: `Financial year ${fy} has ${ordered.length} conflicting Accounts filings (${ids.join(', ')}) that cannot be safely resolved as a single revision.`,
        affectedSourceIndices: indices,
        affectedFilingIds: ids,
        financialYear: fy,
      });
    }
  }

  return { filingRevisions, fyGroups, fyStatuses, fyActive };
}

function detectMixedUnits(
  accountsFilings: readonly NormalizedAccountsFiling[],
  issues: DataIssue[],
  filingIssueCodes: Map<number, Set<DataIssueCode>>,
): void {
  const uniqueUnits = new Set<FinancialUnit>();
  for (const filing of accountsFilings) {
    uniqueUnits.add(filing.raw.unit);
  }

  if (uniqueUnits.size <= 1) return;

  const indices = accountsFilings.map((f) => f.sourceIndex);
  const ids = accountsFilings.map((f) => f.id);
  for (const idx of indices) {
    addIssueCode(filingIssueCodes, idx, 'MIXED_UNIT_REPORTING');
  }

  issues.push({
    code: 'MIXED_UNIT_REPORTING',
    kind: 'confirmed_issue',
    severity: 'warning',
    message: `Accounts filings use multiple reporting units (${[...uniqueUnits].join(', ')}). Normalized INR values were computed using each filing's declared unit without altering raw values.`,
    affectedSourceIndices: indices,
    affectedFilingIds: ids,
    financialYear: null,
  });
}

function detectOutOfOrderDates(
  uniqueInSourceOrder: readonly NormalizedFiling[],
  issues: DataIssue[],
  filingIssueCodes: Map<number, Set<DataIssueCode>>,
): void {
  let maxIsoSeen: string | null = null;
  const outOfOrder: NormalizedFiling[] = [];

  for (const filing of uniqueInSourceOrder) {
    if (filing.parsedDateIso === null) continue;
    if (maxIsoSeen !== null && filing.parsedDateIso < maxIsoSeen) {
      outOfOrder.push(filing);
    } else {
      maxIsoSeen = filing.parsedDateIso;
    }
  }

  if (outOfOrder.length === 0) return;

  const indices = outOfOrder.map((f) => f.sourceIndex);
  const ids = outOfOrder.map((f) => f.id);
  for (const idx of indices) {
    addIssueCode(filingIssueCodes, idx, 'OUT_OF_ORDER_DATE');
  }

  issues.push({
    code: 'OUT_OF_ORDER_DATE',
    kind: 'confirmed_issue',
    severity: 'info',
    message: `Source filing order does not match chronological filing dates for ${ids.join(', ')}. Raw order is preserved in "filings"; "uniqueFilings" is sorted chronologically.`,
    affectedSourceIndices: indices,
    affectedFilingIds: ids,
    financialYear: null,
  });
}

function detectSuspectedUnitMismatches(
  timeline: readonly AccountsTimelineEntry[],
  issues: DataIssue[],
  filingIssueCodes: Map<number, Set<DataIssueCode>>,
  fyIssueCodes: Map<string, Set<DataIssueCode>>,
): void {
  const resolved = timeline.filter(
    (entry): entry is AccountsTimelineEntry & { activeAccounts: NormalizedAccountsFiling } =>
      entry.activeAccounts !== null &&
      entry.revenue !== null &&
      entry.revenue.valueInr !== null &&
      entry.revenue.valueInr > 0 &&
      entry.revenue.rawValue !== null &&
      entry.revenue.rawUnit !== null,
  );

  for (let i = 1; i < resolved.length - 1; i++) {
    const prev = resolved[i - 1];
    const curr = resolved[i];
    const next = resolved[i + 1];

    const currVal = curr.revenue?.valueInr;
    const prevVal = prev.revenue?.valueInr;
    const nextVal = next.revenue?.valueInr;
    const rawValue = curr.revenue?.rawValue;
    const rawUnit = curr.revenue?.rawUnit;

    if (
      currVal === null ||
      currVal === undefined ||
      prevVal === null ||
      prevVal === undefined ||
      nextVal === null ||
      nextVal === undefined ||
      rawValue === null ||
      rawValue === undefined ||
      rawUnit !== 'lakhs'
    ) {
      continue;
    }

    const dropsSharplyBelowNeighbors =
      currVal < prevVal * 0.1 && currVal < nextVal * 0.1;
    const asCrores = rawValue * UNIT_MULTIPLIERS.crores;
    const fitsNeighborsAsCrores =
      asCrores >= prevVal * 0.2 &&
      asCrores <= prevVal * 5 &&
      asCrores >= nextVal * 0.2 &&
      asCrores <= nextVal * 5;

    if (dropsSharplyBelowNeighbors && fitsNeighborsAsCrores) {
      const filing = curr.activeAccounts;
      addIssueCode(filingIssueCodes, filing.sourceIndex, 'SUSPECTED_UNIT_MISMATCH');
      addFyIssueCode(fyIssueCodes, curr.financialYear, 'SUSPECTED_UNIT_MISMATCH');

      issues.push({
        code: 'SUSPECTED_UNIT_MISMATCH',
        kind: 'potential_anomaly',
        severity: 'warning',
        message: `Filing ${filing.id} (FY ${curr.financialYear}) declares unit "${rawUnit}" with revenue ${rawValue}, which falls sharply below both neighboring resolved years (${prev.financialYear} and ${next.financialYear}) and resembles a "crores" scale. Stored INR values were NOT altered; manual review is required.`,
        affectedSourceIndices: [filing.sourceIndex],
        affectedFilingIds: [filing.id],
        financialYear: curr.financialYear,
      });
    }
  }
}

function detectLoanChronologyAnomalies(
  uniqueFilings: readonly NormalizedFiling[],
  issues: DataIssue[],
  filingIssueCodes: Map<number, Set<DataIssueCode>>,
): void {
  const groups = new Map<
    string,
    { registered: NormalizedFiling[]; repaid: NormalizedFiling[]; lender: string; amount: number }
  >();

  for (const filing of uniqueFilings) {
    if (
      filing.raw.form !== 'Loan registered' &&
      filing.raw.form !== 'Loan repaid'
    ) {
      continue;
    }
    if (filing.raw.amount_inr === null) continue;

    // Match strictly by exact lender + amount (no loan ID exists in source data).
    const key = `${filing.raw.lender}\0${filing.raw.amount_inr}`;
    let group = groups.get(key);
    if (!group) {
      group = {
        registered: [],
        repaid: [],
        lender: filing.raw.lender,
        amount: filing.raw.amount_inr,
      };
      groups.set(key, group);
    }

    if (filing.raw.form === 'Loan registered') {
      group.registered.push(filing);
    } else {
      group.repaid.push(filing);
    }
  }

  for (const group of groups.values()) {
    const validRegistrations = group.registered
      .filter((f): f is NormalizedFiling & { parsedDateIso: string } => f.parsedDateIso !== null)
      .sort(compareByDateThenId);
    const validRepayments = group.repaid
      .filter((f): f is NormalizedFiling & { parsedDateIso: string } => f.parsedDateIso !== null)
      .sort(compareByDateThenId);

    if (validRegistrations.length === 0 || validRepayments.length === 0) {
      continue;
    }

    const earliestRegistration = validRegistrations[0];
    const earlierRepayments = validRepayments.filter(
      (rep) => rep.parsedDateIso < earliestRegistration.parsedDateIso,
    );

    if (earlierRepayments.length === 0) continue;

    for (const repayment of earlierRepayments) {
      const affected = [repayment, earliestRegistration];
      const indices = affected.map((f) => f.sourceIndex);
      const ids = affected.map((f) => f.id);
      for (const idx of indices) {
        addIssueCode(filingIssueCodes, idx, 'LOAN_REPAID_BEFORE_REGISTERED');
      }

      issues.push({
        code: 'LOAN_REPAID_BEFORE_REGISTERED',
        kind: 'potential_anomaly',
        severity: 'warning',
        message: `Loan repayment ${repayment.id} (${repayment.parsedDateIso}) is dated before loan registration ${earliestRegistration.id} (${earliestRegistration.parsedDateIso}) for lender "${group.lender}" and amount ${group.amount} INR. Matched by lender and amount only (no loan ID in source data).`,
        affectedSourceIndices: indices,
        affectedFilingIds: ids,
        financialYear: null,
      });
    }
  }
}

function finalizeFiling(
  filing: NormalizedFiling,
  duplicateMap: Map<number, DuplicateResolution>,
  revisionMap: Map<number, RevisionResolution>,
  filingIssueCodes: Map<number, Set<DataIssueCode>>,
): NormalizedFiling {
  const dup = duplicateMap.get(filing.sourceIndex);
  const rev = revisionMap.get(filing.sourceIndex);
  const codes = filingIssueCodes.get(filing.sourceIndex);

  return {
    ...filing,
    isDuplicate: dup?.isDuplicate ?? false,
    duplicateOfSourceIndex: dup?.duplicateOfSourceIndex ?? null,
    revisionStatus: rev?.status ?? 'none',
    supersedesSourceIndex: rev?.supersedesSourceIndex ?? null,
    issueCodes: codes ? [...codes] : [],
  };
}

function buildAccountsTimeline(
  raw: RawDataset,
  finalUniqueFilings: readonly NormalizedFiling[],
  fyGroups: Map<string, NormalizedAccountsFiling[]>,
  fyStatuses: Map<string, TimelineEntryStatus>,
  fyActive: Map<string, NormalizedAccountsFiling | null>,
  issues: DataIssue[],
  fyIssueCodes: Map<string, Set<DataIssueCode>>,
): AccountsTimelineEntry[] {
  const startYears: number[] = [];
  for (const filing of raw.filings) {
    const startYear = parseFinancialYearStart(filing.financial_year);
    if (startYear !== null) {
      startYears.push(startYear);
    }
  }

  if (startYears.length === 0) {
    return [];
  }

  const minYear = Math.min(...startYears);
  const maxYear = Math.max(...startYears);

  const uniqueAccountsByFy = new Map<string, NormalizedAccountsFiling[]>();
  const annualReturnsByFy = new Map<string, NormalizedFiling<RawAnnualReturnFiling>>();

  for (const filing of finalUniqueFilings) {
    if (filing.financialYear === null) continue;
    if (isAccountsFiling(filing)) {
      const bucket = uniqueAccountsByFy.get(filing.financialYear);
      if (bucket) {
        bucket.push(filing);
      } else {
        uniqueAccountsByFy.set(filing.financialYear, [filing]);
      }
    } else if (isAnnualReturnFiling(filing) && !annualReturnsByFy.has(filing.financialYear)) {
      annualReturnsByFy.set(filing.financialYear, filing);
    }
  }

  // First pass: construct skeleton timeline entries so anomaly checks can inspect neighbors.
  const entries: AccountsTimelineEntry[] = [];
  for (let year = minYear; year <= maxYear; year++) {
    const fy = formatFinancialYear(year);
    const hasAccounts = fyGroups.has(fy);
    const accountsForFy = uniqueAccountsByFy.get(fy) ?? [];
    const orderedAccounts = [...accountsForFy].sort(compareByDateThenId);
    const rawActive = fyActive.get(fy) ?? null;
    const active =
      rawActive !== null
        ? (orderedAccounts.find((f) => f.sourceIndex === rawActive.sourceIndex) ?? null)
        : null;
    const status: TimelineEntryStatus = hasAccounts
      ? (fyStatuses.get(fy) ?? 'ambiguous')
      : 'missing';

    if (status === 'missing') {
      addFyIssueCode(fyIssueCodes, fy, 'MISSING_FINANCIAL_YEAR');
      issues.push({
        code: 'MISSING_FINANCIAL_YEAR',
        kind: 'confirmed_issue',
        severity: 'warning',
        message: `No Accounts filing found for financial year ${fy}. Values remain null (never defaulted to 0).`,
        affectedSourceIndices: [],
        affectedFilingIds: [],
        financialYear: fy,
      });
    }

    entries.push({
      financialYear: fy,
      status,
      isMissing: status === 'missing',
      activeAccounts: active,
      accountsFilings: orderedAccounts,
      annualReturn: annualReturnsByFy.get(fy) ?? null,
      revenue: active ? active.revenue : null,
      profit: active ? active.profit : null,
      issueCodes: [],
    });
  }

  // Run timeline assembly purely; anomaly checks happen in the caller once.
  return entries.map((entry) => {
    const combinedCodes = new Set<DataIssueCode>();
    for (const code of fyIssueCodes.get(entry.financialYear) ?? []) {
      combinedCodes.add(code);
    }
    for (const code of entry.activeAccounts?.issueCodes ?? []) {
      combinedCodes.add(code);
    }
    return {
      ...entry,
      issueCodes: [...combinedCodes],
    };
  });
}

/**
 * Validates and normalizes an untrusted dataset without mutating raw source records.
 * Throws `DatasetValidationError` if runtime validation fails.
 */
export function normalizeDataset(input: unknown): NormalizedDataset {
  const validation = validateDataset(input);
  if (!validation.ok) {
    throw new DatasetValidationError(validation.errors);
  }

  const raw = validation.dataset;
  const issues: DataIssue[] = [];
  const filingIssueCodes = new Map<number, Set<DataIssueCode>>();
  const fyIssueCodes = new Map<string, Set<DataIssueCode>>();

  // Stage 1 & 2 & 3: build normalized wrappers with parsed dates and INR conversions.
  const initialFilings = raw.filings.map((filing, index) =>
    buildInitialFiling(filing, index, issues, filingIssueCodes),
  );

  // Stage 4: detect duplicates non-destructively (ISO date preferred as canonical).
  const duplicateMap = detectDuplicates(initialFilings, issues, filingIssueCodes);
  const uniqueInSourceOrder = initialFilings.filter(
    (filing) => !(duplicateMap.get(filing.sourceIndex)?.isDuplicate ?? false),
  );

  // Stage 5: detect mixed units across Accounts filings.
  const uniqueAccounts = uniqueInSourceOrder.filter(isAccountsFiling);
  detectMixedUnits(uniqueAccounts, issues, filingIssueCodes);

  // Stage 6: resolve explicit Accounts revisions vs superseded originals.
  const { filingRevisions, fyGroups, fyStatuses, fyActive } = detectRevisions(
    uniqueAccounts,
    issues,
    filingIssueCodes,
    fyIssueCodes,
  );

  // Stage 7: detect source-order vs chronological-order differences.
  detectOutOfOrderDates(uniqueInSourceOrder, issues, filingIssueCodes);

  // Stage 8: detect loan repayment chronology anomalies (lender + amount only).
  detectLoanChronologyAnomalies(uniqueInSourceOrder, issues, filingIssueCodes);

  // Stage 9: build a preliminary timeline and run suspected-unit-mismatch detection once
  // before finalizing filings so `issueCodes` are attached to both filings and timeline entries.
  const preliminaryTimeline = buildAccountsTimeline(
    raw,
    uniqueInSourceOrder,
    fyGroups,
    fyStatuses,
    fyActive,
    [],
    new Map(),
  );
  detectSuspectedUnitMismatches(
    preliminaryTimeline,
    issues,
    filingIssueCodes,
    fyIssueCodes,
  );

  // Finalize immutable-style filing objects with all attached issue codes.
  const filings = initialFilings.map((filing) =>
    finalizeFiling(filing, duplicateMap, filingRevisions, filingIssueCodes),
  );
  const uniqueFilings = filings
    .filter((filing) => !filing.isDuplicate)
    .sort(compareByDateThenId);

  // Build final contiguous timeline with missing-FY issues recorded once.
  const finalTimeline = buildAccountsTimeline(
    raw,
    uniqueFilings,
    fyGroups,
    fyStatuses,
    fyActive,
    issues,
    fyIssueCodes,
  );

  return {
    company: raw.company,
    sourceNote: raw.note,
    raw,
    filings,
    uniqueFilings,
    accountsTimeline: finalTimeline,
    issues,
  };
}
