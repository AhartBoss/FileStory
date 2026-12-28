import { describe, expect, it, vi } from 'vitest';
import { loadSampleDashboardData } from './dashboardData.ts';
import type { ReadableUploadFile } from './uploadParser.ts';
import {
  applyUploadResult,
  beginFileUpload,
  clearUploadError,
  createInitialDashboardState,
  dismissSuccessBanner,
  MAX_UPLOAD_FILE_BYTES,
  parseUploadedDatasetText,
  processUploadedFile,
  resetToSampleDataset,
} from './uploadParser.ts';

function makeValidDatasetJson(company = 'Megha Foods Private Limited'): string {
  return JSON.stringify({
    note: 'Synthetic test company.',
    company,
    filings: [
      {
        id: 'F101',
        form: 'Accounts',
        filed: '2023-10-15',
        financial_year: '2022-23',
        unit: 'lakhs',
        revenue: 100,
        profit: 10,
      },
      {
        id: 'F102',
        form: 'Accounts',
        filed: '2024-10-15',
        financial_year: '2023-24',
        unit: 'lakhs',
        revenue: 150,
        profit: 18,
      },
    ],
  });
}

function makeFakeFile(
  content: string,
  name = 'custom-filings.json',
  options?: { readonly size?: number; readonly type?: string },
): ReadableUploadFile {
  return {
    name,
    size: options?.size ?? new TextEncoder().encode(content).byteLength,
    type: options?.type ?? 'application/json',
    text: async () => content,
  };
}

describe('uploadParser', () => {
  it('successfully parses and processes a valid JSON filings file', async () => {
    const file = makeFakeFile(makeValidDatasetJson(), 'megha-foods.json');
    const result = await processUploadedFile(file);

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.fileName).toBe('megha-foods.json');
    expect(result.data.normalized.company).toBe('Megha Foods Private Limited');
    expect(result.data.story.periodRange).toBe('FY 2022-23 to FY 2023-24');
    expect(result.data.latestReportedYear?.financialYear).toBe('2023-24');
    expect(result.data.latestReportedYear?.revenueInr).toBe(15_000_000);
    expect(result.data.latestGrowthYear?.revenueGrowthPct).toBeCloseTo(50, 6);
  });

  it('handles UTF-8 BOM cleanly on valid JSON files', () => {
    const result = parseUploadedDatasetText(`\uFEFF${makeValidDatasetJson()}`, 'bom.json');
    expect(result.ok).toBe(true);
  });

  it('rejects invalid JSON syntax with a friendly error', async () => {
    const file = makeFakeFile('{ "company": "Broken", "filings": [ }', 'broken.json');
    const result = await processUploadedFile(file);

    expect(result.ok).toBe(false);
    if (result.ok) return;

    expect(result.error.kind).toBe('invalid_json');
    expect(result.error.message).toMatch(/valid JSON/i);
    expect(result.error.validationErrors).toEqual([]);
  });

  it('rejects empty files and whitespace-only files', async () => {
    const emptyFile = makeFakeFile('', 'empty.json', { size: 0 });
    const emptyResult = await processUploadedFile(emptyFile);
    expect(emptyResult.ok).toBe(false);
    if (!emptyResult.ok) {
      expect(emptyResult.error.kind).toBe('empty_file');
    }

    const whitespaceResult = parseUploadedDatasetText('   \n\t  ', 'blank.json');
    expect(whitespaceResult.ok).toBe(false);
    if (!whitespaceResult.ok) {
      expect(whitespaceResult.error.kind).toBe('empty_file');
    }
  });

  it('rejects oversized files before reading file contents', async () => {
    const textSpy = vi.fn(async () => makeValidDatasetJson());
    const oversizedFile: ReadableUploadFile = {
      name: 'huge.json',
      size: MAX_UPLOAD_FILE_BYTES + 1,
      type: 'application/json',
      text: textSpy,
    };

    const result = await processUploadedFile(oversizedFile);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.kind).toBe('file_too_large');
      expect(result.error.message).toMatch(/5\.00 MB/);
    }
    expect(textSpy).not.toHaveBeenCalled();
  });

  it('rejects non-JSON file types', async () => {
    const csvFile = makeFakeFile('a,b,c', 'filings.csv', { type: 'text/csv' });
    const result = await processUploadedFile(csvFile);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.kind).toBe('invalid_file_type');
    }
  });

  it('rejects invalid dataset structure missing company or filings', () => {
    const missingFields = JSON.stringify({ note: 'Missing required keys' });
    const result = parseUploadedDatasetText(missingFields, 'invalid-shape.json');

    expect(result.ok).toBe(false);
    if (result.ok) return;

    expect(result.error.kind).toBe('validation_error');
    const paths = result.error.validationErrors.map((err) => err.path);
    expect(paths).toContain('company');
    expect(paths).toContain('filings');
  });

  it('rejects incorrect field types inside filings', () => {
    const wrongTypes = JSON.stringify({
      note: 'Test',
      company: 'Type Test Ltd',
      filings: [
        {
          id: 'T1',
          form: 'Accounts',
          filed: '2024-10-01',
          financial_year: '2023-24',
          unit: 'lakhs',
          revenue: '1234',
          profit: 10,
        },
      ],
    });
    const result = parseUploadedDatasetText(wrongTypes, 'bad-types.json');

    expect(result.ok).toBe(false);
    if (result.ok) return;

    expect(result.error.kind).toBe('validation_error');
    expect(result.error.validationErrors.some((err) => err.path === 'filings[0].revenue')).toBe(
      true,
    );
  });

  it('rejects unknown filing forms without coercing values', () => {
    const unknownForm = JSON.stringify({
      note: 'Test',
      company: 'Form Test Ltd',
      filings: [
        {
          id: 'X1',
          form: 'Mystery Form',
          filed: '2024-10-01',
          financial_year: '2023-24',
        },
      ],
    });
    const result = parseUploadedDatasetText(unknownForm, 'unknown-form.json');

    expect(result.ok).toBe(false);
    if (result.ok) return;

    expect(result.error.kind).toBe('validation_error');
    expect(
      result.error.validationErrors.some(
        (err) => err.code === 'UNKNOWN_FILING_FORM' && err.receivedValue === 'Mystery Form',
      ),
    ).toBe(true);
  });

  it('rejects unknown financial units without coercing values', () => {
    const unknownUnit = JSON.stringify({
      note: 'Test',
      company: 'Unit Test Ltd',
      filings: [
        {
          id: 'U1',
          form: 'Accounts',
          filed: '2024-10-01',
          financial_year: '2023-24',
          unit: 'millions',
          revenue: 5.5,
          profit: 1.2,
        },
      ],
    });
    const result = parseUploadedDatasetText(unknownUnit, 'unknown-unit.json');

    expect(result.ok).toBe(false);
    if (result.ok) return;

    expect(result.error.kind).toBe('validation_error');
    expect(
      result.error.validationErrors.some(
        (err) => err.code === 'UNKNOWN_FINANCIAL_UNIT' && err.receivedValue === 'millions',
      ),
    ).toBe(true);
  });

  it('rejects empty and whitespace-only company names with a clear validation message', () => {
    for (const badName of ['', '   \t ']) {
      const result = parseUploadedDatasetText(
        makeValidDatasetJson(badName),
        'empty-company.json',
      );
      expect(result.ok).toBe(false);
      if (result.ok) continue;

      expect(result.error.kind).toBe('validation_error');
      const companyError = result.error.validationErrors.find(
        (err) => err.path === 'company',
      );
      expect(companyError).toBeDefined();
      expect(companyError?.message).toMatch(/company name cannot be empty/i);
    }
  });

  it('accepts a valid dataset with zero filings and degrades gracefully', () => {
    const emptyFilings = JSON.stringify({
      note: 'No filings yet.',
      company: 'Quiet Holdings',
      filings: [],
    });
    const result = parseUploadedDatasetText(emptyFilings, 'quiet.json');

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.data.normalized.company).toBe('Quiet Holdings');
    expect(result.data.story.periodRange).toBeNull();
    expect(result.data.story.overallTone).toBe('insufficient_data');
    expect(result.data.latestReportedYear).toBeNull();
  });
});

describe('dashboard session state transitions', () => {
  it('switches from sample to uploaded dataset and resets cleanly back to sample', async () => {
    const sampleResult = loadSampleDashboardData();
    expect(sampleResult.ok).toBe(true);

    let state = createInitialDashboardState(sampleResult);
    expect(state.activeSource.kind).toBe('sample');

    state = beginFileUpload(state, 'megha-foods.json');
    expect(state.uploadStatus).toBe('loading');
    expect(state.activeSource.kind).toBe('sample');

    const uploadResult = await processUploadedFile(
      makeFakeFile(makeValidDatasetJson(), 'megha-foods.json'),
    );
    state = applyUploadResult(state, uploadResult);

    expect(state.activeSource.kind).toBe('uploaded');
    if (state.activeSource.kind === 'uploaded') {
      expect(state.activeSource.fileName).toBe('megha-foods.json');
    }
    expect(state.activeResult.ok).toBe(true);
    if (state.activeResult.ok) {
      expect(state.activeResult.data.normalized.company).toBe('Megha Foods Private Limited');
    }
    expect(state.showSuccessBanner).toBe(true);
    expect(state.successMessage).toContain('megha-foods.json');

    // Dismissing success banner preserves uploaded dataset.
    state = dismissSuccessBanner(state);
    expect(state.showSuccessBanner).toBe(false);
    expect(state.activeSource.kind).toBe('uploaded');

    // Resetting restores the bundled sample dataset.
    state = resetToSampleDataset(sampleResult);
    expect(state.activeSource.kind).toBe('sample');
    expect(state.uploadStatus).toBe('idle');
    expect(state.activeResult.ok).toBe(true);
    if (state.activeResult.ok) {
      expect(state.activeResult.data.normalized.company).toBe(
        'Tarangini Packaging Private Limited',
      );
    }
  });

  it('keeps the currently displayed valid dataset unchanged when an upload fails', async () => {
    const sampleResult = loadSampleDashboardData();
    const initialSample = createInitialDashboardState(sampleResult);

    // First failure while sample dataset is displayed.
    const badJsonResult = parseUploadedDatasetText('{ bad', 'bad.json');
    const afterSampleFailure = applyUploadResult(initialSample, badJsonResult);
    expect(afterSampleFailure.uploadStatus).toBe('error');
    expect(afterSampleFailure.lastError?.kind).toBe('invalid_json');
    expect(afterSampleFailure.activeSource.kind).toBe('sample');
    expect(afterSampleFailure.activeResult).toBe(sampleResult);

    // Upload a valid dataset, then fail a second upload.
    const validResult = parseUploadedDatasetText(
      makeValidDatasetJson('Alpha Packaging Pvt Ltd'),
      'alpha.json',
    );
    const uploadedState = applyUploadResult(afterSampleFailure, validResult);
    expect(uploadedState.activeSource.kind).toBe('uploaded');
    expect(uploadedState.activeResult.ok).toBe(true);

    const invalidSchemaResult = parseUploadedDatasetText(
      JSON.stringify({ note: 'Bad', company: 'Broken Co', filings: 'not-an-array' }),
      'broken-schema.json',
    );
    const afterSecondFailure = applyUploadResult(uploadedState, invalidSchemaResult);
    expect(afterSecondFailure.uploadStatus).toBe('error');
    expect(afterSecondFailure.lastError?.kind).toBe('validation_error');
    expect(afterSecondFailure.activeSource).toEqual(uploadedState.activeSource);
    expect(afterSecondFailure.activeResult).toBe(uploadedState.activeResult);
    if (afterSecondFailure.activeResult.ok) {
      expect(afterSecondFailure.activeResult.data.normalized.company).toBe(
        'Alpha Packaging Pvt Ltd',
      );
    }

    // Clearing the modal error keeps the uploaded dataset active.
    const cleared = clearUploadError(afterSecondFailure);
    expect(cleared.lastError).toBeNull();
    expect(cleared.activeSource).toEqual(uploadedState.activeSource);
    expect(cleared.uploadStatus).toBe('success');
  });

  it('replaces one valid uploaded dataset with another and still resets cleanly to sample', () => {
    const sampleResult = loadSampleDashboardData();
    let state = createInitialDashboardState(sampleResult);

    state = applyUploadResult(
      state,
      parseUploadedDatasetText(makeValidDatasetJson('First Co Ltd'), 'first.json'),
    );
    expect(state.activeSource.kind).toBe('uploaded');
    if (state.activeResult.ok) {
      expect(state.activeResult.data.normalized.company).toBe('First Co Ltd');
    }

    state = applyUploadResult(
      state,
      parseUploadedDatasetText(makeValidDatasetJson('Second Co Ltd'), 'second.json'),
    );
    expect(state.activeSource.kind).toBe('uploaded');
    if (state.activeSource.kind === 'uploaded') {
      expect(state.activeSource.fileName).toBe('second.json');
    }
    if (state.activeResult.ok) {
      expect(state.activeResult.data.normalized.company).toBe('Second Co Ltd');
    }
    expect(state.successMessage).toContain('second.json');

    state = resetToSampleDataset(sampleResult);
    expect(state.activeSource.kind).toBe('sample');
    if (state.activeResult.ok) {
      expect(state.activeResult.data.normalized.company).toBe(
        'Tarangini Packaging Private Limited',
      );
    }
  });
});
