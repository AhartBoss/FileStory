import { describe, expect, it } from 'vitest';
import { getNextFocusIndex, getPreferredScrollBehavior } from './focusTrap.ts';

describe('focusTrap helpers', () => {
  it('returns null when there are no focusable elements', () => {
    expect(getNextFocusIndex(0, 0, false)).toBeNull();
    expect(getNextFocusIndex(-1, 0, true)).toBeNull();
  });

  it('keeps focus on the sole element when only one focusable element exists', () => {
    expect(getNextFocusIndex(0, 1, false)).toBe(0);
    expect(getNextFocusIndex(0, 1, true)).toBe(0);
  });

  it('wraps forward and backward cleanly across multiple focusable elements', () => {
    expect(getNextFocusIndex(0, 3, false)).toBe(1);
    expect(getNextFocusIndex(2, 3, false)).toBe(0);
    expect(getNextFocusIndex(-1, 3, false)).toBe(0);

    expect(getNextFocusIndex(0, 3, true)).toBe(2);
    expect(getNextFocusIndex(2, 3, true)).toBe(1);
    expect(getNextFocusIndex(-1, 3, true)).toBe(2);
  });

  it('honors prefers-reduced-motion when selecting scroll behavior', () => {
    expect(getPreferredScrollBehavior(true)).toBe('auto');
    expect(getPreferredScrollBehavior(false)).toBe('smooth');
  });
});
