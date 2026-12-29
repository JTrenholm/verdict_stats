/**
 * Tracks active scroll momentum across the document so a touch landing while
 * the page is still scrolling ("brake tap") never accidentally clicks buttons
 * or nudges sliders.
 */

const SCROLL_ACTIVE_WINDOW_MS = 90;
const CLICK_SUPPRESS_WINDOW_MS = 450;

let lastScrollTimestamp = -Infinity;
let suppressClickUntil = -Infinity;
let installed = false;

export function isScrollActive(now: number, lastScrollAt: number, windowMs = SCROLL_ACTIVE_WINDOW_MS): boolean {
  return now - lastScrollAt < windowMs;
}

export function isCurrentlyScrolling(): boolean {
  if (typeof performance === 'undefined') return false;
  return isScrollActive(performance.now(), lastScrollTimestamp);
}

/**
 * Installs a single lightweight document-level guard that catches touch-down
 * events occurring mid-scroll and cancels the synthetic click if the user was
 * simply braking a momentum scroll.
 */
export function installScrollStopGuard(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined' || installed) {
    return () => {};
  }
  installed = true;

  const onScroll = () => {
    lastScrollTimestamp = performance.now();
  };

  const onPointerDown = (event: PointerEvent) => {
    if (event.pointerType !== 'touch') return;
    const now = performance.now();
    if (isScrollActive(now, lastScrollTimestamp)) {
      suppressClickUntil = now + CLICK_SUPPRESS_WINDOW_MS;
    } else {
      suppressClickUntil = -Infinity;
    }
  };

  const onClickCapture = (event: MouseEvent) => {
    const now = performance.now();
    if (now <= suppressClickUntil) {
      suppressClickUntil = -Infinity;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
    }
  };

  window.addEventListener('scroll', onScroll, { passive: true, capture: true });
  document.addEventListener('pointerdown', onPointerDown, { passive: true, capture: true });
  document.addEventListener('click', onClickCapture, { capture: true });

  return () => {
    window.removeEventListener('scroll', onScroll, { capture: true });
    document.removeEventListener('pointerdown', onPointerDown, { capture: true });
    document.removeEventListener('click', onClickCapture, { capture: true });
    installed = false;
  };
}
