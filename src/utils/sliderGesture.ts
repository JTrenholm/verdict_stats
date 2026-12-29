export type SliderGestureMode = 'pending' | 'drag' | 'scroll';

export interface SliderGestureDecisionInput {
  dx: number;
  dy: number;
  startedOnThumb: boolean;
  wasScrollingAtDown: boolean;
}

/**
 * Pure intent classifier for touch/pen gestures on horizontal sliders.
 * Prevents accidental value changes when the user is scrolling vertically
 * or catching a momentum scroll.
 */
export function decideTouchSliderGesture({
  dx,
  dy,
  startedOnThumb,
  wasScrollingAtDown,
}: SliderGestureDecisionInput): SliderGestureMode {
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);

  // If the page was actively scrolling when the finger landed, treat the touch as
  // braking/continuing scroll unless the user makes a very deliberate horizontal drag.
  if (wasScrollingAtDown) {
    if (absY >= 6 && absY >= absX * 0.8) return 'scroll';
    if (absX >= 22 && absX > absY * 2.0) return 'drag';
    return 'pending';
  }

  // Vertical intent wins early so page scrolling feels immediate and never triggers slider edits.
  if (absY >= 7 && absY >= absX) {
    return 'scroll';
  }

  // Horizontal intent requires clearly dominant X movement (tighter when grabbing the thumb directly).
  const minHorizontalPx = startedOnThumb ? 6 : 12;
  const horizontalDominanceRatio = startedOnThumb ? 1.25 : 1.5;

  if (absX >= minHorizontalPx && absX > absY * horizontalDominanceRatio) {
    return 'drag';
  }

  return 'pending';
}

/**
 * Snaps a raw numeric value onto [min, max] at `step` increments without floating-point drift.
 */
export function snapSliderValue(
  raw: number,
  min: number,
  max: number,
  step: number
): number {
  if (!Number.isFinite(raw)) return min;
  const safeStep = step > 0 && Number.isFinite(step) ? step : 1;
  const clamped = Math.max(min, Math.min(max, raw));
  const stepsFromMin = Math.round((clamped - min) / safeStep);
  const snapped = min + stepsFromMin * safeStep;
  const bounded = Math.max(min, Math.min(max, snapped));

  // Avoid floating-point tails like 0.30000000000000004
  const decimals = (String(safeStep).split('.')[1] ?? '').length;
  return decimals > 0 ? Number(bounded.toFixed(decimals)) : Math.round(bounded);
}

/**
 * Computes the slider value from an absolute horizontal coordinate within a track rect.
 */
export function valueFromTrackPosition(
  clientX: number,
  trackLeft: number,
  trackWidth: number,
  min: number,
  max: number,
  step: number
): number {
  const width = Math.max(1, trackWidth);
  const ratio = Math.max(0, Math.min(1, (clientX - trackLeft) / width));
  return snapSliderValue(min + ratio * (max - min), min, max, step);
}

/**
 * Computes the slider value using a relative horizontal drag delta from `startValue`.
 * Used when starting a horizontal touch drag away from the thumb so the value nudges
 * smoothly without ever jumping across the track.
 */
export function valueFromRelativeDrag(
  startValue: number,
  dx: number,
  trackWidth: number,
  min: number,
  max: number,
  step: number
): number {
  const width = Math.max(1, trackWidth);
  const deltaValue = (dx / width) * (max - min);
  return snapSliderValue(startValue + deltaValue, min, max, step);
}
