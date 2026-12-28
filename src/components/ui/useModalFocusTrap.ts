import type { RefObject } from 'react';
import { useEffect, useRef } from 'react';
import { getFocusableElements, handleTrapFocusKeyDown } from '../../utils/focusTrap.ts';

export interface UseModalFocusTrapOptions {
  readonly open: boolean;
  readonly containerRef: RefObject<HTMLElement | null>;
  readonly initialFocusRef?: RefObject<HTMLElement | null>;
  readonly onEscape?: () => void;
  readonly disableEscape?: boolean;
}

/**
 * Traps keyboard focus inside an open modal/drawer, handles Escape to close,
 * and restores focus to the triggering element on unmount/close.
 */
export function useModalFocusTrap({
  open,
  containerRef,
  initialFocusRef,
  onEscape,
  disableEscape = false,
}: UseModalFocusTrapOptions): void {
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onEscapeRef = useRef(onEscape);
  const disableEscapeRef = useRef(disableEscape);

  useEffect(() => {
    onEscapeRef.current = onEscape;
    disableEscapeRef.current = disableEscape;
  }, [onEscape, disableEscape]);

  useEffect(() => {
    if (!open) {
      return;
    }

    previousFocusRef.current = document.activeElement as HTMLElement | null;

    const focusTimer = window.setTimeout(() => {
      const target = initialFocusRef?.current;
      if (target && !target.hasAttribute('disabled')) {
        target.focus();
        return;
      }

      const container = containerRef.current;
      if (!container) {
        return;
      }

      const focusables = getFocusableElements(container);
      if (focusables.length > 0) {
        focusables[0].focus();
      } else {
        container.focus();
      }
    }, 0);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !disableEscapeRef.current && onEscapeRef.current) {
        event.preventDefault();
        onEscapeRef.current();
        return;
      }

      const container = containerRef.current;
      if (container) {
        handleTrapFocusKeyDown(event, container);
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown);

      const previous = previousFocusRef.current;
      previousFocusRef.current = null;
      if (previous && typeof previous.focus === 'function' && previous.isConnected) {
        previous.focus();
      }
    };
  }, [open, containerRef, initialFocusRef]);
}
