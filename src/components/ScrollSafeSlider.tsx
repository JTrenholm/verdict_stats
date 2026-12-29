import React, { useRef, useState } from 'react';
import {
  decideTouchSliderGesture,
  snapSliderValue,
  valueFromRelativeDrag,
  valueFromTrackPosition,
  type SliderGestureMode,
} from '../utils/sliderGesture';
import { isCurrentlyScrolling } from '../utils/scrollGuard';

export interface ScrollSafeSliderProps {
  id?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  disabled?: boolean;
  variant?: 'standard' | 'bidir';
  ariaLabel?: string;
  ariaLabelledBy?: string;
  ariaValueText?: string;
  className?: string;
  onChange: (nextValue: number) => void;
}

interface ActiveGesture {
  pointerId: number;
  pointerType: string;
  startX: number;
  startY: number;
  startValue: number;
  startedOnThumb: boolean;
  wasScrollingAtDown: boolean;
  mode: SliderGestureMode;
  trackLeft: number;
  trackWidth: number;
}

const THUMB_HALF_PX = 12;
const THUMB_GRAB_RADIUS_PX = 30;

export default function ScrollSafeSlider({
  id,
  value,
  min,
  max,
  step = 1,
  disabled = false,
  variant = 'standard',
  ariaLabel,
  ariaLabelledBy,
  ariaValueText,
  className = '',
  onChange,
}: ScrollSafeSliderProps) {
  const sliderRef = useRef<HTMLDivElement | null>(null);
  const gestureRef = useRef<ActiveGesture | null>(null);
  const lastEmittedRef = useRef<number>(value);
  lastEmittedRef.current = value;

  const [isDragging, setIsDragging] = useState(false);

  const span = Math.max(1e-9, max - min);
  const pct = Math.max(0, Math.min(1, (value - min) / span));
  const pctStr = `${(pct * 100).toFixed(2)}%`;

  const bidirStartPct = Math.min(50, pct * 100);
  const bidirWidthPct = Math.abs(pct * 100 - 50);

  const emitIfChanged = (nextVal: number) => {
    if (nextVal !== lastEmittedRef.current) {
      lastEmittedRef.current = nextVal;
      onChange(nextVal);
    }
  };

  const getUsableTrackMetrics = () => {
    const el = sliderRef.current;
    if (!el) return { left: 0, width: 1 };
    const rect = el.getBoundingClientRect();
    const usableWidth = Math.max(1, rect.width - THUMB_HALF_PX * 2);
    return {
      left: rect.left + THUMB_HALF_PX,
      width: usableWidth,
    };
  };

  const handlePointerDown: React.PointerEventHandler<HTMLDivElement> = (e) => {
    if (disabled) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    const { left, width } = getUsableTrackMetrics();
    const thumbCenterX = left + pct * width;
    const startedOnThumb =
      Math.abs(e.clientX - thumbCenterX) <= THUMB_GRAB_RADIUS_PX;

    if (e.pointerType === 'mouse') {
      // Desktop mouse: immediate seek + drag
      e.preventDefault();
      sliderRef.current?.focus({ preventScroll: true });
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture errors in synthetic events
      }
      gestureRef.current = {
        pointerId: e.pointerId,
        pointerType: e.pointerType,
        startX: e.clientX,
        startY: e.clientY,
        startValue: value,
        startedOnThumb: true,
        wasScrollingAtDown: false,
        mode: 'drag',
        trackLeft: left,
        trackWidth: width,
      };
      setIsDragging(true);
      const nextVal = valueFromTrackPosition(
        e.clientX,
        left,
        width,
        min,
        max,
        step
      );
      emitIfChanged(nextVal);
      return;
    }

    // Touch / pen: NEVER change value on initial touch-down so vertical page scrolling
    // and momentum-scroll braking cannot accidentally mutate answers.
    gestureRef.current = {
      pointerId: e.pointerId,
      pointerType: e.pointerType,
      startX: e.clientX,
      startY: e.clientY,
      startValue: value,
      startedOnThumb,
      wasScrollingAtDown: isCurrentlyScrolling(),
      mode: 'pending',
      trackLeft: left,
      trackWidth: width,
    };
  };

  const handlePointerMove: React.PointerEventHandler<HTMLDivElement> = (e) => {
    const g = gestureRef.current;
    if (!g || g.pointerId !== e.pointerId || g.mode === 'scroll') return;

    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;

    if (g.mode === 'pending') {
      const decision = decideTouchSliderGesture({
        dx,
        dy,
        startedOnThumb: g.startedOnThumb,
        wasScrollingAtDown: g.wasScrollingAtDown,
      });

      if (decision === 'scroll') {
        g.mode = 'scroll';
        return;
      }

      if (decision === 'pending') {
        return;
      }

      // Confirmed deliberate horizontal drag
      g.mode = 'drag';
      setIsDragging(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture errors in synthetic events
      }
    }

    if (g.mode === 'drag') {
      const nextVal = g.startedOnThumb
        ? valueFromTrackPosition(
            e.clientX,
            g.trackLeft,
            g.trackWidth,
            min,
            max,
            step
          )
        : valueFromRelativeDrag(
            g.startValue,
            dx,
            g.trackWidth,
            min,
            max,
            step
          );
      emitIfChanged(nextVal);
    }
  };

  const endGesture = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (!g || g.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore release errors
      }
    }
    gestureRef.current = null;
    setIsDragging(false);
  };

  const handleKeyDown: React.KeyboardEventHandler<HTMLDivElement> = (e) => {
    if (disabled) return;
    const pageStep = span <= 12 ? step : step * 5;
    let next: number | null = null;

    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      next = snapSliderValue(value + step, min, max, step);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      next = snapSliderValue(value - step, min, max, step);
    } else if (e.key === 'PageUp') {
      next = snapSliderValue(value + pageStep, min, max, step);
    } else if (e.key === 'PageDown') {
      next = snapSliderValue(value - pageStep, min, max, step);
    } else if (e.key === 'Home') {
      next = min;
    } else if (e.key === 'End') {
      next = max;
    }

    if (next !== null) {
      e.preventDefault();
      emitIfChanged(next);
    }
  };

  return (
    <div
      ref={sliderRef}
      id={id}
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={ariaValueText}
      aria-disabled={disabled || undefined}
      data-value={value}
      data-dragging={isDragging ? 'true' : 'false'}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endGesture}
      onPointerCancel={endGesture}
      onLostPointerCapture={endGesture}
      onKeyDown={handleKeyDown}
      className={`relative w-full min-h-[44px] flex items-center select-none touch-pan-y focus:outline-none group ${
        disabled ? 'opacity-35 cursor-not-allowed' : 'cursor-pointer'
      } ${className}`}
    >
      {/* Full-width 4px track inset by half-thumb so 0%..100% aligns pixel-perfectly with thumb center */}
      <div className="relative w-full mx-[12px] h-[4px] bg-[#262626] rounded-[1px] pointer-events-none">
        {variant === 'bidir' && (
          <span
            aria-hidden="true"
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[2px] h-3.5 bg-[#666666]"
          />
        )}
        {variant === 'bidir' ? (
          <div
            className="absolute top-0 bottom-0 bg-white rounded-[1px]"
            style={{
              left: `${bidirStartPct.toFixed(2)}%`,
              width: `${bidirWidthPct.toFixed(2)}%`,
            }}
          />
        ) : (
          <div
            className="absolute top-0 bottom-0 left-0 bg-white rounded-[1px]"
            style={{ width: pctStr }}
          />
        )}
      </div>

      {/* Tactile 24x24px monochrome thumb */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-6 h-6 bg-white border-2 border-black rounded-[2px] shadow-[0_0_0_1px_#ffffff] group-focus-visible:shadow-[0_0_0_2px_#000000,0_0_0_4px_#ffffff] transition-transform duration-100 motion-reduce:transition-none ${
          isDragging ? 'scale-115 shadow-[0_0_0_2px_#000000,0_0_0_3px_#ffffff]' : ''
        }`}
        style={{
          left: `calc(${THUMB_HALF_PX}px + (100% - ${THUMB_HALF_PX * 2}px) * ${pct.toFixed(
            6
          )})`,
        }}
      />
    </div>
  );
}
