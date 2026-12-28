import { describe, expect, it } from 'vitest';
import sampleFilings from '../../../public/sample-filings.json';
import { normalizeDataset } from '../../data/normalize.ts';
import { buildCompanyTimeline, filterCompanyTimeline } from './companyTimelineModel.ts';

describe('companyTimelineModel', () => {
  const normalized = normalizeDataset(sampleFilings);
  const items = buildCompanyTimeline(normalized);

  it('builds a chronologically ordered timeline including the missing FY 2020-21 gap', () => {
    expect(items.length).toBe(normalized.uniqueFilings.length + 1);
    for (let i = 1; i < items.length; i++) {
      expect(items[i - 1].sortDate <= items[i].sortDate).toBe(true);
    }

    const missing = items.find((item) => item.id === 'missing-fy-2020-21');
    expect(missing).toBeDefined();
    expect(missing?.kind).toBe('missing_fy');
    expect(missing?.category).toBe('gaps');
    expect(missing?.hasWarning).toBe(true);
  });

  it('filters timeline items cleanly by category', () => {
    const gapsOnly = filterCompanyTimeline(items, 'gaps');
    expect(gapsOnly).toHaveLength(1);
    expect(gapsOnly[0].financialYear).toBe('2020-21');

    const governance = filterCompanyTimeline(items, 'governance');
    expect(governance.some((item) => item.title.includes('Incorporation'))).toBe(true);
    expect(governance.some((item) => item.title.includes('Director joined'))).toBe(true);

    const capitalLoans = filterCompanyTimeline(items, 'capital_loans');
    expect(capitalLoans.some((item) => item.title.includes('Share allotment'))).toBe(true);
    expect(capitalLoans.some((item) => item.title.includes('Loan repaid'))).toBe(true);

    expect(filterCompanyTimeline(items, 'all')).toHaveLength(items.length);
  });
});
