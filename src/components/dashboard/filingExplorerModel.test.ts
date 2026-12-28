import { describe, expect, it } from 'vitest';
import sampleFilings from '../../../public/sample-filings.json';
import { normalizeDataset } from '../../data/normalize.ts';
import {
  DEFAULT_FILING_FILTERS,
  filterFilings,
  formatRawFilingJson,
  getFilingDetailRows,
  getFilingFinancialSummary,
  getFilingStatusBadges,
  getFilingTypeOptions,
  getFinancialYearOptions,
  getRelatedIssues,
  hasActiveFilingFilters,
  hasNonFyFilings,
} from './filingExplorerModel.ts';

describe('filingExplorerModel', () => {
  const normalized = normalizeDataset(sampleFilings);

  it('extracts sorted unique filing types, financial years, and detects non-FY events', () => {
    const types = getFilingTypeOptions(normalized.filings);
    expect(types).toContain('Accounts');
    expect(types).toContain('Annual return');
    expect(types).toContain('Loan registered');
    expect(types).toContain('Director joined');
    expect(types).toEqual([...types].sort());

    const years = getFinancialYearOptions(normalized.filings);
    expect(years).toContain('2016-17');
    expect(years).toContain('2024-25');
    expect(years).not.toContain('2020-21');
    expect(hasNonFyFilings(normalized.filings)).toBe(true);
  });

  it('filters by filing type, financial year, non-FY events, filing ID, and keyword search', () => {
    const accountsOnly = filterFilings(normalized.filings, {
      ...DEFAULT_FILING_FILTERS,
      filingType: 'Accounts',
    });
    expect(accountsOnly.every((filing) => filing.form === 'Accounts')).toBe(true);
    // Preserves duplicate S1081 and superseded S1166 alongside active records.
    expect(accountsOnly.filter((filing) => filing.id === 'S1081')).toHaveLength(2);
    expect(accountsOnly.some((filing) => filing.id === 'S1166')).toBe(true);
    expect(accountsOnly.some((filing) => filing.id === 'S1171')).toBe(true);

    const fy2122 = filterFilings(normalized.filings, {
      ...DEFAULT_FILING_FILTERS,
      financialYear: '2021-22',
    });
    expect(fy2122.map((filing) => filing.id)).toEqual(['S1166', 'S1171']);

    const nonFy = filterFilings(normalized.filings, {
      ...DEFAULT_FILING_FILTERS,
      financialYear: 'none',
    });
    expect(nonFy.every((filing) => filing.financialYear === null)).toBe(true);
    expect(nonFy.some((filing) => filing.form === 'Incorporation')).toBe(true);

    const byId = filterFilings(normalized.filings, {
      ...DEFAULT_FILING_FILTERS,
      filingId: 's1239',
    });
    expect(byId).toHaveLength(1);
    expect(byId[0].id).toBe('S1239');

    const byKeyword = filterFilings(normalized.filings, {
      ...DEFAULT_FILING_FILTERS,
      search: 'sample bank',
    });
    expect(byKeyword.map((filing) => filing.id)).toEqual(['S1102', 'S1190']);

    const empty = filterFilings(normalized.filings, {
      ...DEFAULT_FILING_FILTERS,
      search: 'nonexistent-keyword-xyz',
    });
    expect(empty).toHaveLength(0);
    expect(hasActiveFilingFilters(DEFAULT_FILING_FILTERS)).toBe(false);
    expect(
      hasActiveFilingFilters({ ...DEFAULT_FILING_FILTERS, filingId: 'S1001' }),
    ).toBe(true);
  });

  it('preserves original declared values, units, and raw JSON in detail view models', () => {
    const s1239 = normalized.filings.find((filing) => filing.id === 'S1239');
    expect(s1239).toBeDefined();
    if (!s1239) return;

    const summary = getFilingFinancialSummary(s1239);
    expect(summary.primaryValue).toBe('Rev: 8.91');
    expect(summary.secondaryValue).toBe('Profit: 0.77');
    expect(summary.declaredUnit).toBe('lakhs');

    const detailRows = getFilingDetailRows(s1239);
    expect(detailRows[0]).toEqual({
      label: 'Revenue',
      declared: '8.91 lakhs',
      normalized: '₹8,91,000',
    });
    expect(detailRows[1]).toEqual({
      label: 'Profit / Loss',
      declared: '0.77 lakhs',
      normalized: '₹77,000',
    });

    const parsedRaw = JSON.parse(formatRawFilingJson(s1239));
    expect(parsedRaw).toEqual(s1239.raw);

    const issues = getRelatedIssues(s1239, normalized.issues);
    expect(issues.some((issue) => issue.code === 'SUSPECTED_UNIT_MISMATCH')).toBe(true);
  });

  it('surfaces duplicate, revised, superseded, and anomaly badges transparently', () => {
    const s1081Dup = normalized.filings.find(
      (filing) => filing.id === 'S1081' && filing.isDuplicate,
    );
    expect(s1081Dup).toBeDefined();
    if (s1081Dup) {
      const labels = getFilingStatusBadges(s1081Dup).map((badge) => badge.label);
      expect(labels).toContain('Duplicate');
    }

    const s1166 = normalized.filings.find((filing) => filing.id === 'S1166');
    const s1171 = normalized.filings.find((filing) => filing.id === 'S1171');
    expect(s1166 && getFilingStatusBadges(s1166).map((b) => b.label)).toContain('Superseded');
    expect(s1171 && getFilingStatusBadges(s1171).map((b) => b.label)).toContain('Revised');

    const s1239 = normalized.filings.find((filing) => filing.id === 'S1239');
    expect(s1239 && getFilingStatusBadges(s1239).map((b) => b.label)).toContain(
      'Unit Mismatch',
    );
  });
});
