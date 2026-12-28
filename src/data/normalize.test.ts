import { describe, expect, it } from 'vitest';
import sampleFilings from '../../public/sample-filings.json';
import { DatasetValidationError, normalizeDataset } from './normalize.ts';

/** Recursively freezes an object so any accidental mutation throws in strict mode. */
function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object') {
    Object.freeze(value);
    for (const key of Object.keys(value as Record<string, unknown>)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
  }
  return value;
}

describe('normalizeDataset', () => {
  const frozenSample = deepFreeze(structuredClone(sampleFilings));
  const rawSnapshot = JSON.stringify(frozenSample);
  const normalized = normalizeDataset(frozenSample);

  it('normalizes the actual sample dataset structure completely', () => {
    expect(normalized.company).toBe('Tarangini Packaging Private Limited');
    expect(normalized.sourceNote).toBe(
      'This company and every figure are made up.',
    );
    expect(normalized.filings).toHaveLength(19);
    expect(normalized.uniqueFilings).toHaveLength(18);
    expect(normalized.accountsTimeline).toHaveLength(9);
    expect(normalized.issues).toHaveLength(8);
  });

  it('converts rupees, lakhs, crores, and _inr event values to INR', () => {
    const s1014 = normalized.filings.find((f) => f.id === 'S1014');
    const s1042 = normalized.filings.find((f) => f.id === 'S1042');
    const s1204 = normalized.filings.find((f) => f.id === 'S1204');
    const s1001 = normalized.filings.find((f) => f.id === 'S1001');
    const s1077 = normalized.filings.find((f) => f.id === 'S1077');
    const s1102 = normalized.filings.find((f) => f.id === 'S1102');

    expect(s1014?.revenue).toEqual({
      rawValue: 1_840_000,
      rawUnit: 'rupees',
      valueInr: 1_840_000,
    });
    expect(s1042?.revenue).toEqual({
      rawValue: 96.4,
      rawUnit: 'lakhs',
      valueInr: 9_640_000,
    });
    expect(s1204?.revenue).toEqual({
      rawValue: 6.38,
      rawUnit: 'crores',
      valueInr: 63_800_000,
    });
    expect(s1001?.monetaryAmount?.valueInr).toBe(100_000);
    expect(s1077?.monetaryAmount?.valueInr).toBe(4_500_000);
    expect(s1102?.monetaryAmount?.valueInr).toBe(12_000_000);

    const mixedUnitIssues = normalized.issues.filter(
      (issue) => issue.code === 'MIXED_UNIT_REPORTING',
    );
    expect(mixedUnitIssues).toHaveLength(1);
    expect(mixedUnitIssues[0].kind).toBe('confirmed_issue');
  });

  it('parses DD/MM/YYYY dates explicitly while preserving the original string', () => {
    const dmyFiling = normalized.filings[6];

    expect(dmyFiling.id).toBe('S1081');
    expect(dmyFiling.originalFiledDate).toBe('29/10/2019');
    expect(dmyFiling.parsedDateIso).toBe('2019-10-29');
    expect(dmyFiling.dateFormat).toBe('dmy_slash');
    expect(dmyFiling.issueCodes).toContain('NON_ISO_DATE_FORMAT');
  });

  it('preserves both duplicate S1081 filings and selects the ISO version as canonical', () => {
    const duplicates = normalized.filings.filter((f) => f.id === 'S1081');
    expect(duplicates).toHaveLength(2);

    const dmyEntry = normalized.filings[6];
    const isoEntry = normalized.filings[7];

    expect(dmyEntry.isDuplicate).toBe(true);
    expect(dmyEntry.duplicateOfSourceIndex).toBe(7);
    expect(dmyEntry.revisionStatus).toBe('none');

    expect(isoEntry.isDuplicate).toBe(false);
    expect(isoEntry.duplicateOfSourceIndex).toBeNull();
    expect(isoEntry.revisionStatus).toBe('active');

    const dupIssues = normalized.issues.filter(
      (issue) => issue.code === 'DUPLICATE_FILING_ID',
    );
    expect(dupIssues).toHaveLength(1);
    expect(dupIssues[0].affectedSourceIndices).toEqual([6, 7]);
  });

  it('selects revised S1171 as active for FY 2021-22 and keeps S1166 as superseded', () => {
    const s1166 = normalized.filings.find((f) => f.id === 'S1166');
    const s1171 = normalized.filings.find((f) => f.id === 'S1171');

    expect(s1166?.revisionStatus).toBe('superseded');
    expect(s1171?.revisionStatus).toBe('revised');
    expect(s1171?.supersedesSourceIndex).toBe(s1166?.sourceIndex);

    const fy2122 = normalized.accountsTimeline.find(
      (entry) => entry.financialYear === '2021-22',
    );
    expect(fy2122?.status).toBe('revised');
    expect(fy2122?.isMissing).toBe(false);
    expect(fy2122?.activeAccounts?.id).toBe('S1171');
    expect(fy2122?.accountsFilings.map((f) => f.id)).toEqual(['S1166', 'S1171']);
    expect(fy2122?.revenue?.valueInr).toBe(41_290_000);

    const multipleIssues = normalized.issues.filter(
      (issue) => issue.code === 'MULTIPLE_ACCOUNTS_FOR_FY',
    );
    expect(multipleIssues).toHaveLength(1);
    expect(multipleIssues[0].severity).toBe('info');
  });

  it('represents missing FY 2020-21 explicitly with null financial values', () => {
    expect(normalized.accountsTimeline.map((entry) => entry.financialYear)).toEqual([
      '2016-17',
      '2017-18',
      '2018-19',
      '2019-20',
      '2020-21',
      '2021-22',
      '2022-23',
      '2023-24',
      '2024-25',
    ]);

    const missingYear = normalized.accountsTimeline.find(
      (entry) => entry.financialYear === '2020-21',
    );
    expect(missingYear?.status).toBe('missing');
    expect(missingYear?.isMissing).toBe(true);
    expect(missingYear?.activeAccounts).toBeNull();
    expect(missingYear?.revenue).toBeNull();
    expect(missingYear?.profit).toBeNull();
    expect(missingYear?.issueCodes).toContain('MISSING_FINANCIAL_YEAR');

    const missingIssues = normalized.issues.filter(
      (issue) => issue.code === 'MISSING_FINANCIAL_YEAR',
    );
    expect(missingIssues).toHaveLength(1);
    expect(missingIssues[0].financialYear).toBe('2020-21');
  });

  it('flags suspected unit mismatch on S1239 without changing its declared value', () => {
    const s1239 = normalized.filings.find((f) => f.id === 'S1239');

    expect(s1239?.revenue).toEqual({
      rawValue: 8.91,
      rawUnit: 'lakhs',
      valueInr: 891_000,
    });
    expect(s1239?.profit).toEqual({
      rawValue: 0.77,
      rawUnit: 'lakhs',
      valueInr: 77_000,
    });
    expect(s1239?.issueCodes).toContain('SUSPECTED_UNIT_MISMATCH');

    const mismatchIssues = normalized.issues.filter(
      (issue) => issue.code === 'SUSPECTED_UNIT_MISMATCH',
    );
    expect(mismatchIssues).toHaveLength(1);
    expect(mismatchIssues[0].kind).toBe('potential_anomaly');
    expect(mismatchIssues[0].affectedFilingIds).toEqual(['S1239']);

    const fy2324 = normalized.accountsTimeline.find(
      (entry) => entry.financialYear === '2023-24',
    );
    expect(fy2324?.issueCodes).toContain('SUSPECTED_UNIT_MISMATCH');
  });

  it('flags loan repayment chronology anomaly between S1190 and S1102', () => {
    const loanIssues = normalized.issues.filter(
      (issue) => issue.code === 'LOAN_REPAID_BEFORE_REGISTERED',
    );

    expect(loanIssues).toHaveLength(1);
    expect(loanIssues[0].kind).toBe('potential_anomaly');
    expect(loanIssues[0].affectedFilingIds).toEqual(['S1190', 'S1102']);

    const s1190 = normalized.filings.find((f) => f.id === 'S1190');
    const s1102 = normalized.filings.find((f) => f.id === 'S1102');
    expect(s1190?.issueCodes).toContain('LOAN_REPAID_BEFORE_REGISTERED');
    expect(s1102?.issueCodes).toContain('LOAN_REPAID_BEFORE_REGISTERED');
  });

  it('detects out-of-order source dates as informational and sorts uniqueFilings', () => {
    const orderIssues = normalized.issues.filter(
      (issue) => issue.code === 'OUT_OF_ORDER_DATE',
    );

    expect(orderIssues).toHaveLength(1);
    expect(orderIssues[0].severity).toBe('info');
    expect(orderIssues[0].affectedFilingIds).toEqual(['S1130', 'S1131', 'S1190']);

    const dates = normalized.uniqueFilings.map((f) => f.parsedDateIso ?? '');
    expect(dates).toEqual([...dates].sort());
  });

  it('preserves negative profit figures without clamping to zero', () => {
    const s1014 = normalized.filings.find((f) => f.id === 'S1014');
    const s1129 = normalized.filings.find((f) => f.id === 'S1129');

    expect(s1014?.profit?.rawValue).toBe(-310_000);
    expect(s1014?.profit?.valueInr).toBe(-310_000);
    expect(s1129?.profit?.rawValue).toBe(-22.6);
    expect(s1129?.profit?.valueInr).toBe(-2_260_000);
  });

  it('does not mutate the raw input dataset and retains original references', () => {
    expect(normalized.raw).toBe(frozenSample);
    expect(JSON.stringify(frozenSample)).toBe(rawSnapshot);

    frozenSample.filings.forEach((rawFiling, index) => {
      expect(normalized.filings[index].raw).toBe(rawFiling);
      expect(normalized.filings[index].sourceIndex).toBe(index);
    });
  });

  it('produces deterministic output across repeated calls', () => {
    const secondRun = normalizeDataset(frozenSample);
    expect(secondRun).toEqual(normalized);
  });

  it('rejects invalid input via DatasetValidationError with structured errors', () => {
    let caught: unknown;
    try {
      normalizeDataset({
        note: 'bad',
        company: 'Bad Co',
        filings: [
          {
            id: 'BAD1',
            form: 'Accounts',
            filed: '2024-10-30',
            financial_year: '2023-24',
            unit: 'millions',
            revenue: '100',
            profit: 10,
          },
        ],
      });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(DatasetValidationError);
    if (caught instanceof DatasetValidationError) {
      expect(caught.errors.map((e) => e.path)).toEqual([
        'filings[0].unit',
        'filings[0].revenue',
      ]);
      expect(caught.errors.map((e) => e.code)).toEqual([
        'UNKNOWN_FINANCIAL_UNIT',
        'INVALID_FINANCIAL_VALUE',
      ]);
    }
  });

  it('flags impossible calendar dates as INVALID_DATE and keeps null amounts as null', () => {
    const result = normalizeDataset({
      note: 'edge case',
      company: 'Edge Co',
      filings: [
        {
          id: 'E1',
          form: 'Accounts',
          filed: '2023-02-30',
          financial_year: '2022-23',
          unit: 'lakhs',
          revenue: null,
          profit: null,
        },
      ],
    });

    const filing = result.filings[0];
    expect(filing.parsedDateIso).toBeNull();
    expect(filing.dateFormat).toBe('unknown');
    expect(filing.revenue?.valueInr).toBeNull();
    expect(filing.profit?.valueInr).toBeNull();
    expect(filing.issueCodes).toContain('INVALID_DATE');
    expect(result.issues.some((issue) => issue.code === 'INVALID_DATE')).toBe(
      true,
    );
  });

  it('marks conflicting same-FY Accounts filings without a revision note as ambiguous', () => {
    const result = normalizeDataset({
      note: 'edge case',
      company: 'Conflict Co',
      filings: [
        {
          id: 'C1',
          form: 'Accounts',
          filed: '2024-10-20',
          financial_year: '2023-24',
          unit: 'lakhs',
          revenue: 100,
          profit: 10,
        },
        {
          id: 'C2',
          form: 'Accounts',
          filed: '2024-11-20',
          financial_year: '2023-24',
          unit: 'lakhs',
          revenue: 105,
          profit: 12,
        },
      ],
    });

    const fy = result.accountsTimeline.find(
      (entry) => entry.financialYear === '2023-24',
    );
    expect(fy?.status).toBe('ambiguous');
    expect(fy?.activeAccounts).toBeNull();
    expect(fy?.revenue).toBeNull();
    expect(fy?.profit).toBeNull();
    expect(result.filings.map((f) => f.revisionStatus)).toEqual([
      'ambiguous',
      'ambiguous',
    ]);
    const issue = result.issues.find(
      (entry) => entry.code === 'MULTIPLE_ACCOUNTS_FOR_FY',
    );
    expect(issue?.severity).toBe('warning');
  });
});
