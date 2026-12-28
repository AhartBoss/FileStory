/**
 * Pure, dependency-free keyboard focus-trap and scroll helpers.
 */

export const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

/**
 * Computes the next focus index inside a trapped modal/drawer container.
 * Returns `null` when there are no focusable elements.
 */
export function getNextFocusIndex(
  currentIndex: number,
  totalFocusable: number,
  shiftKey: boolean,
): number | null {
  if (totalFocusable <= 0) {
    return null;
  }
  if (totalFocusable === 1) {
    return 0;
  }
  if (shiftKey) {
    return currentIndex <= 0 ? totalFocusable - 1 : currentIndex - 1;
  }
  return currentIndex < 0 || currentIndex >= totalFocusable - 1
    ? 0
    : currentIndex + 1;
}

/** Returns smooth or instant scroll behavior depending on user motion preference. */
export function getPreferredScrollBehavior(prefersReducedMotion: boolean): 'auto' | 'smooth' {
  return prefersReducedMotion ? 'auto' : 'smooth';
}

/** Returns all currently visible focusable elements inside a container element. */
export function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (element) =>
      !element.hasAttribute('disabled') &&
      element.getAttribute('aria-hidden') !== 'true' &&
      element.offsetParent !== null,
  );
}

/** Handles Tab / Shift+Tab focus cycling inside a dialog or drawer container. */
export function handleTrapFocusKeyDown(
  event: KeyboardEvent,
  container: HTMLElement,
): void {
  if (event.key !== 'Tab') {
    return;
  }

  const focusables = getFocusableElements(container);
  if (focusables.length === 0) {
    event.preventDefault();
    container.focus();
    return;
  }

  const activeElement = document.activeElement as HTMLElement | null;
  const currentIndex = activeElement ? focusables.indexOf(activeElement) : -1;
  const nextIndex = getNextFocusIndex(currentIndex, focusables.length, event.shiftKey);

  if (nextIndex === null) {
    return;
  }

  // Only intercept when wrapping, leaving the container, or a single focusable exists.
  const shouldWrapForward = !event.shiftKey && currentIndex === focusables.length - 1;
  const shouldWrapBackward = event.shiftKey && currentIndex <= 0;
  const isOutside = currentIndex === -1;

  if (focusables.length === 1 || shouldWrapForward || shouldWrapBackward || isOutside) {
    event.preventDefault();
    focusables[nextIndex].focus();
  }
}
