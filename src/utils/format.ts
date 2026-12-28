/**
 * Pure presentation formatting helpers for INR values and percentages.
 * Financial calculations stay in `src/data/metrics.ts`; this module only formats values for display.
 */

const indianIntegerFormatter = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 0,
});

const indianLakhsFormatter = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const percentFormatter = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** Converts an INR rupee figure to lakhs for chart plotting; preserves null gaps. */
export function inrToLakhs(valueInr: number | null): number | null {
  if (valueInr === null || !Number.isFinite(valueInr)) {
    return null;
  }
  return valueInr / 100_000;
}

/** Formats an INR amount with Indian number grouping, e.g. "₹11,24,60,000". */
export function formatInrFull(valueInr: number | null): string {
  if (valueInr === null || !Number.isFinite(valueInr)) {
    return 'Unavailable';
  }
  const sign = valueInr < 0 ? '-' : '';
  return `${sign}₹${indianIntegerFormatter.format(Math.abs(valueInr))}`;
}

/** Formats an INR amount in lakhs with Indian grouping, e.g. "₹1,124.60 lakhs". */
export function formatInrLakhs(valueInr: number | null): string {
  if (valueInr === null || !Number.isFinite(valueInr)) {
    return 'Unavailable';
  }
  const lakhs = valueInr / 100_000;
  const sign = lakhs < 0 ? '-' : '';
  return `${sign}₹${indianLakhsFormatter.format(Math.abs(lakhs))} lakhs`;
}

/** Formats a chart axis tick in lakhs, e.g. "₹200L" or "-₹25L". */
export function formatLakhsAxisTick(valueLakhs: number): string {
  const sign = valueLakhs < 0 ? '-' : '';
  return `${sign}₹${indianIntegerFormatter.format(Math.abs(valueLakhs))}L`;
}

/** Formats a percentage to 1 decimal place, e.g. "9.1%". */
export function formatPercent(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return 'Unavailable';
  }
  return `${percentFormatter.format(value)}%`;
}

/** Formats a signed percentage to 1 decimal place, e.g. "+54.5%" or "-7.6%". */
export function formatSignedPercent(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return 'Unavailable';
  }
  const prefix = value > 0 ? '+' : '';
  return `${prefix}${percentFormatter.format(value)}%`;
}
