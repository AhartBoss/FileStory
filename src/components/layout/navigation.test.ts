import { describe, expect, it } from 'vitest';
import {
  getNavItemConfig,
  isNavItemId,
  NAV_ITEM_CONFIGS,
} from './navigation.ts';

describe('navigation configuration', () => {
  it('defines all five required FileStory sections with unique IDs and labels', () => {
    expect(NAV_ITEM_CONFIGS.map((item) => item.id)).toEqual([
      'overview',
      'financial-performance',
      'company-timeline',
      'data-quality',
      'filing-explorer',
    ]);

    const labels = NAV_ITEM_CONFIGS.map((item) => item.label);
    expect(new Set(labels).size).toBe(5);
    expect(labels).toContain('Filing Explorer');
    expect(labels).toContain('Company Timeline');
  });

  it('validates section IDs and returns accurate metadata', () => {
    expect(isNavItemId('overview')).toBe(true);
    expect(isNavItemId('filing-explorer')).toBe(true);
    expect(isNavItemId('settings')).toBe(false);

    expect(getNavItemConfig('company-timeline').label).toBe('Company Timeline');
    expect(getNavItemConfig('filing-explorer').label).toBe('Filing Explorer');
  });
});
