/**
 * Shared navigation metadata for FileStory sidebar tabs and accessibility labels.
 */

export type NavItemId =
  | 'overview'
  | 'financial-performance'
  | 'company-timeline'
  | 'data-quality'
  | 'filing-explorer';

export interface NavItemConfig {
  readonly id: NavItemId;
  readonly label: string;
  readonly description: string;
}

export const NAV_ITEM_CONFIGS: readonly NavItemConfig[] = [
  {
    id: 'overview',
    label: 'Overview',
    description: 'Executive summary, KPIs, trends, turning points, and data quality.',
  },
  {
    id: 'financial-performance',
    label: 'Financial Performance',
    description: 'Revenue and profitability charts with detailed financial narratives.',
  },
  {
    id: 'company-timeline',
    label: 'Company Timeline',
    description: 'Chronological view of filings, milestones, revisions, and missing years.',
  },
  {
    id: 'data-quality',
    label: 'Data Quality',
    description: 'Confirmed validation issues, reporting anomalies, and filing warnings.',
  },
  {
    id: 'filing-explorer',
    label: 'Filing Explorer',
    description: 'Search, filter, and inspect every normalized and raw filing record.',
  },
];

export function isNavItemId(value: string): value is NavItemId {
  return NAV_ITEM_CONFIGS.some((item) => item.id === value);
}

export function getNavItemConfig(id: NavItemId): NavItemConfig {
  return NAV_ITEM_CONFIGS.find((item) => item.id === id) ?? NAV_ITEM_CONFIGS[0];
}
