import React, { useEffect, useState } from 'react';
import ScrollSafeSlider from './ScrollSafeSlider';

interface NumericSliderProps {
  id: string;
  label: string;
  caption?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  disabled?: boolean;
  allowDecimal?: boolean;
  inputAriaLabel?: string;
  /** When true, focusing the number box clears the default value so the user starts typing fresh */
  clearOnFocusIfUntouched?: boolean;
  onChange: (nextValue: number) => void;
}

function formatDraftNumber(val: number, allowDecimal: boolean): string {
  if (!Number.isFinite(val)) return '0';
  if (!allowDecimal) return String(Math.round(val));
  const rounded = Math.round(val * 100) / 100;
  return String(rounded);
}

export default function NumericSlider({
  id,
  label,
  caption,
  value,
  min,
  max,
  step = 1,
  unit,
  disabled = false,
  allowDecimal = false,
  inputAriaLabel,
  clearOnFocusIfUntouched = false,
  onChange,
}: NumericSliderProps) {
  const [draft, setDraft] = useState(() => formatDraftNumber(value, allowDecimal));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(formatDraftNumber(value, allowDecimal));
    }
  }, [value, focused, allowDecimal]);

  const commitDraft = (rawText: string) => {
    const cleaned = rawText.replace(/,/g, '').trim();
    const parsed = Number(cleaned);
    if (cleaned === '' || !Number.isFinite(parsed)) {
      setDraft(formatDraftNumber(value, allowDecimal));
      return;
    }
    const clamped = Math.max(min, Math.min(max, parsed));
    const finalVal = allowDecimal
      ? Math.round(clamped * 100) / 100
      : Math.round(clamped);
    setDraft(formatDraftNumber(finalVal, allowDecimal));
    if (finalVal !== value) {
      onChange(finalVal);
    }
  };

  return (
    <div className="min-w-0">
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0 pt-0.5">
          <span
            id={`${id}-label`}
            className="block text-xs font-medium text-white leading-snug"
          >
            {label}
          </span>
          {caption && (
            <p className="text-[11px] text-[#A3A3A3] mt-0.5 leading-snug">
              {caption}
            </p>
          )}
        </div>

        <div className="flex items-center shrink-0 border border-[#262626] focus-within:border-white bg-black transition-colors">
          <input
            id={`${id}-number`}
            type="text"
            inputMode="decimal"
            disabled={disabled}
            value={draft}
            placeholder={formatDraftNumber(value, allowDecimal)}
            aria-label={inputAriaLabel ?? `${label} exact value`}
            onFocus={(e) => {
              setFocused(true);
              if (clearOnFocusIfUntouched) {
                setDraft('');
              } else {
                const el = e.currentTarget;
                el.select();
              }
            }}
            onChange={(e) => {
              setDraft(e.target.value);
            }}
            onBlur={(e) => {
              setFocused(false);
              commitDraft(e.currentTarget.value);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                commitDraft(e.currentTarget.value);
                e.currentTarget.blur();
              } else if (e.key === 'Escape') {
                setDraft(formatDraftNumber(value, allowDecimal));
                e.currentTarget.blur();
              }
            }}
            className="w-14 min-h-[40px] bg-transparent px-2 py-1 text-base font-mono font-bold tabular-nums text-white placeholder:text-[#666666] text-right focus:outline-none disabled:opacity-40 disabled:cursor-not-allowed"
          />
          {unit && (
            <span
              aria-hidden="true"
              className="pr-2 text-xs font-mono font-semibold text-[#A3A3A3] select-none"
            >
              {unit}
            </span>
          )}
        </div>
      </div>

      <ScrollSafeSlider
        id={id}
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        ariaLabelledBy={`${id}-label`}
        ariaValueText={unit ? `${value}${unit}` : String(value)}
        onChange={onChange}
        className="mt-0.5"
      />
    </div>
  );
}
