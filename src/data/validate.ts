/**
 * Runtime validation boundary for FileStory.
 *
 * Accepts untrusted `unknown` input (such as parsed JSON), checks the top-level
 * dataset and every filing against the strict schema in `types.ts`, and collects
 * all validation errors without coercing values or mutating the input object.
 *
 * Date string *parsing* (e.g. converting DD/MM/YYYY to ISO) intentionally lives
 * in the next module (normalization); here `filed` is validated only as a string.
 */

import type {
  FinancialUnit,
  RawDataset,
  RawDatasetValidationResult,
  UntrustedDatasetInput,
  ValidationError,
} from './types.ts';

const VALID_FINANCIAL_UNITS: readonly FinancialUnit[] = [
  'rupees',
  'lakhs',
  'crores',
];

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasOwn(obj: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isFinancialUnit(value: unknown): value is FinancialUnit {
  return (
    typeof value === 'string' &&
    (VALID_FINANCIAL_UNITS as readonly string[]).includes(value)
  );
}

function formatType(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value;
}

function pushMissingFieldError(
  errors: ValidationError[],
  path: string,
  fieldName: string,
  receivedValue: unknown,
): void {
  errors.push({
    path,
    code: 'MISSING_REQUIRED_FIELD',
    message: `Missing required field "${fieldName}".`,
    receivedValue,
  });
}

function validateRequiredString(
  obj: Record<string, unknown>,
  key: string,
  path: string,
  errors: ValidationError[],
): void {
  if (!hasOwn(obj, key) || obj[key] === undefined) {
    pushMissingFieldError(errors, path, key, undefined);
    return;
  }

  const value = obj[key];
  if (typeof value !== 'string') {
    errors.push({
      path,
      code: 'INVALID_FIELD_TYPE',
      message: `Expected "${key}" to be a string, received ${formatType(value)}.`,
      receivedValue: value,
    });
  }
}

function validateNullableFinancialNumber(
  obj: Record<string, unknown>,
  key: string,
  path: string,
  errors: ValidationError[],
): void {
  if (!hasOwn(obj, key) || obj[key] === undefined) {
    pushMissingFieldError(errors, path, key, undefined);
    return;
  }

  const value = obj[key];
  if (value === null || isFiniteNumber(value)) {
    return;
  }

  errors.push({
    path,
    code: 'INVALID_FINANCIAL_VALUE',
    message: `Expected "${key}" to be a finite number or null, received ${
      typeof value === 'number' ? String(value) : formatType(value)
    }.`,
    receivedValue: value,
  });
}

function validateFinancialYear(
  obj: Record<string, unknown>,
  basePath: string,
  mustBeNull: boolean,
  errors: ValidationError[],
): void {
  const path = `${basePath}.financial_year`;

  if (!hasOwn(obj, 'financial_year') || obj.financial_year === undefined) {
    pushMissingFieldError(errors, path, 'financial_year', undefined);
    return;
  }

  const value = obj.financial_year;
  if (mustBeNull) {
    if (value !== null) {
      errors.push({
        path,
        code: 'INVALID_FIELD_TYPE',
        message: `Expected "financial_year" to be null for this filing form, received ${formatType(value)}.`,
        receivedValue: value,
      });
    }
    return;
  }

  if (value !== null && typeof value !== 'string') {
    errors.push({
      path,
      code: 'INVALID_FIELD_TYPE',
      message: `Expected "financial_year" to be a string or null, received ${formatType(value)}.`,
      receivedValue: value,
    });
  }
}

function validateFinancialUnit(
  obj: Record<string, unknown>,
  basePath: string,
  errors: ValidationError[],
): void {
  const path = `${basePath}.unit`;

  if (!hasOwn(obj, 'unit') || obj.unit === undefined) {
    pushMissingFieldError(errors, path, 'unit', undefined);
    return;
  }

  const value = obj.unit;
  if (typeof value !== 'string') {
    errors.push({
      path,
      code: 'INVALID_FIELD_TYPE',
      message: `Expected "unit" to be a string, received ${formatType(value)}.`,
      receivedValue: value,
    });
    return;
  }

  if (!isFinancialUnit(value)) {
    errors.push({
      path,
      code: 'UNKNOWN_FINANCIAL_UNIT',
      message: `Unknown unit "${value}". Expected one of: ${VALID_FINANCIAL_UNITS.join(', ')}.`,
      receivedValue: value,
    });
  }
}

function validateStringArray(
  obj: Record<string, unknown>,
  key: string,
  path: string,
  errors: ValidationError[],
): void {
  if (!hasOwn(obj, key) || obj[key] === undefined) {
    pushMissingFieldError(errors, path, key, undefined);
    return;
  }

  const value = obj[key];
  if (!Array.isArray(value)) {
    errors.push({
      path,
      code: 'INVALID_FIELD_TYPE',
      message: `Expected "${key}" to be an array of strings, received ${formatType(value)}.`,
      receivedValue: value,
    });
    return;
  }

  for (let i = 0; i < value.length; i++) {
    if (typeof value[i] !== 'string') {
      errors.push({
        path: `${path}[${i}]`,
        code: 'INVALID_FIELD_TYPE',
        message: `Expected "${key}[${i}]" to be a string, received ${formatType(value[i])}.`,
        receivedValue: value[i],
      });
    }
  }
}

function validateOptionalString(
  obj: Record<string, unknown>,
  key: string,
  path: string,
  errors: ValidationError[],
): void {
  if (!hasOwn(obj, key) || obj[key] === undefined) {
    return;
  }

  const value = obj[key];
  if (typeof value !== 'string') {
    errors.push({
      path,
      code: 'INVALID_FIELD_TYPE',
      message: `Expected optional "${key}" to be a string, received ${formatType(value)}.`,
      receivedValue: value,
    });
  }
}

function validateFiling(
  item: unknown,
  index: number,
  errors: ValidationError[],
): void {
  const basePath = `filings[${index}]`;

  if (!isPlainObject(item)) {
    errors.push({
      path: basePath,
      code: 'INVALID_DATASET_SHAPE',
      message: `Expected filing at index ${index} to be an object, received ${formatType(item)}.`,
      receivedValue: item,
    });
    return;
  }

  // Validate shared base fields (dates stay untouched strings here).
  validateRequiredString(item, 'id', `${basePath}.id`, errors);
  validateRequiredString(item, 'filed', `${basePath}.filed`, errors);

  // Validate discriminator `form`.
  const formPath = `${basePath}.form`;
  if (!hasOwn(item, 'form') || item.form === undefined) {
    pushMissingFieldError(errors, formPath, 'form', undefined);
    validateFinancialYear(item, basePath, false, errors);
    return;
  }

  const form = item.form;
  if (typeof form !== 'string') {
    errors.push({
      path: formPath,
      code: 'INVALID_FIELD_TYPE',
      message: `Expected "form" to be a string, received ${formatType(form)}.`,
      receivedValue: form,
    });
    validateFinancialYear(item, basePath, false, errors);
    return;
  }

  switch (form) {
    case 'Incorporation':
      validateFinancialYear(item, basePath, true, errors);
      validateStringArray(item, 'directors', `${basePath}.directors`, errors);
      validateNullableFinancialNumber(
        item,
        'capital_inr',
        `${basePath}.capital_inr`,
        errors,
      );
      break;

    case 'Accounts':
      validateFinancialYear(item, basePath, false, errors);
      validateFinancialUnit(item, basePath, errors);
      validateNullableFinancialNumber(
        item,
        'revenue',
        `${basePath}.revenue`,
        errors,
      );
      validateNullableFinancialNumber(
        item,
        'profit',
        `${basePath}.profit`,
        errors,
      );
      validateOptionalString(item, 'note', `${basePath}.note`, errors);
      break;

    case 'Annual return':
      validateFinancialYear(item, basePath, false, errors);
      validateNullableFinancialNumber(
        item,
        'shareholders',
        `${basePath}.shareholders`,
        errors,
      );
      break;

    case 'Share allotment':
      validateFinancialYear(item, basePath, true, errors);
      validateNullableFinancialNumber(
        item,
        'shares',
        `${basePath}.shares`,
        errors,
      );
      validateNullableFinancialNumber(
        item,
        'raised_inr',
        `${basePath}.raised_inr`,
        errors,
      );
      break;

    case 'Loan registered':
    case 'Loan repaid':
      validateFinancialYear(item, basePath, true, errors);
      validateRequiredString(item, 'lender', `${basePath}.lender`, errors);
      validateNullableFinancialNumber(
        item,
        'amount_inr',
        `${basePath}.amount_inr`,
        errors,
      );
      break;

    case 'Director left':
    case 'Director joined':
      validateFinancialYear(item, basePath, true, errors);
      validateRequiredString(item, 'name', `${basePath}.name`, errors);
      break;

    default:
      errors.push({
        path: formPath,
        code: 'UNKNOWN_FILING_FORM',
        message: `Unknown filing form "${form}".`,
        receivedValue: form,
      });
      validateFinancialYear(item, basePath, false, errors);
      break;
  }
}

/**
 * Validates untrusted dataset input without mutating or coercing values.
 * Collects all schema errors before returning.
 */
export function validateDataset(
  input: UntrustedDatasetInput,
): RawDatasetValidationResult {
  const errors: ValidationError[] = [];

  if (!isPlainObject(input)) {
    errors.push({
      path: '$',
      code: 'INVALID_DATASET_SHAPE',
      message: `Expected dataset root to be an object, received ${formatType(input)}.`,
      receivedValue: input,
    });
    return { ok: false, dataset: null, errors };
  }

  validateRequiredString(input, 'note', 'note', errors);
  validateRequiredString(input, 'company', 'company', errors);
  if (typeof input.company === 'string' && input.company.trim().length === 0) {
    errors.push({
      path: 'company',
      code: 'MISSING_REQUIRED_FIELD',
      message: 'Company name cannot be empty. Provide a non-empty "company" string.',
      receivedValue: input.company,
    });
  }

  if (!hasOwn(input, 'filings') || input.filings === undefined) {
    pushMissingFieldError(errors, 'filings', 'filings', undefined);
  } else if (!Array.isArray(input.filings)) {
    errors.push({
      path: 'filings',
      code: 'INVALID_FIELD_TYPE',
      message: `Expected "filings" to be an array, received ${formatType(input.filings)}.`,
      receivedValue: input.filings,
    });
  } else {
    for (let i = 0; i < input.filings.length; i++) {
      validateFiling(input.filings[i], i, errors);
    }
  }

  if (errors.length > 0) {
    return { ok: false, dataset: null, errors };
  }

  // Return the original object unchanged now that every field passed runtime checks.
  return {
    ok: true,
    dataset: input as unknown as RawDataset,
    errors: [],
  };
}
