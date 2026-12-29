import React, { forwardRef, useState } from 'react';
import { X } from 'lucide-react';

interface ClearableInputProps {
  id?: string;
  value: string;
  onChange: (nextValue: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  multiline?: boolean;
  rows?: number;
  maxLength?: number;
  className?: string;
  wrapperClassName?: string;
  onFocus?: React.FocusEventHandler<HTMLInputElement | HTMLTextAreaElement>;
  onBlur?: React.FocusEventHandler<HTMLInputElement | HTMLTextAreaElement>;
  onKeyDown?: React.KeyboardEventHandler<HTMLInputElement | HTMLTextAreaElement>;
  dataTestId?: string;
}

const ClearableInput = forwardRef<
  HTMLInputElement | HTMLTextAreaElement,
  ClearableInputProps
>(function ClearableInput(
  {
    id,
    value,
    onChange,
    placeholder,
    ariaLabel,
    multiline = false,
    rows = 2,
    maxLength,
    className = '',
    wrapperClassName = '',
    onFocus,
    onBlur,
    onKeyDown,
    dataTestId,
  },
  ref
) {
  const [focused, setFocused] = useState(false);

  const showClear = focused && value.length > 0;

  const baseInputClasses =
    'w-full bg-black border border-[#262626] focus:border-white focus:outline-none text-base text-white placeholder:text-[#666666] transition-colors';

  const handleFocus: React.FocusEventHandler<
    HTMLInputElement | HTMLTextAreaElement
  > = (e) => {
    setFocused(true);
    const el = e.currentTarget;
    if (el.value.length > 0) {
      el.select();
    }
    onFocus?.(e);
  };

  const handleBlur: React.FocusEventHandler<
    HTMLInputElement | HTMLTextAreaElement
  > = (e) => {
    setFocused(false);
    onBlur?.(e);
  };

  const handleClearMouseDown: React.MouseEventHandler<HTMLButtonElement> = (e) => {
    // Prevent input blur so the mobile keyboard stays open while clearing
    e.preventDefault();
  };

  const handleClearClick: React.MouseEventHandler<HTMLButtonElement> = () => {
    onChange('');
  };

  return (
    <div className={`relative w-full min-w-0 ${wrapperClassName}`}>
      {multiline ? (
        <textarea
          ref={ref as React.Ref<HTMLTextAreaElement>}
          id={id}
          rows={rows}
          value={value}
          maxLength={maxLength}
          placeholder={placeholder}
          aria-label={ariaLabel}
          data-testid={dataTestId}
          onChange={(e) => onChange(e.target.value)}
          onFocus={handleFocus}
          onBlur={handleBlur}
          onKeyDown={onKeyDown}
          className={`${baseInputClasses} px-3 py-2 ${
            showClear ? 'pr-10' : 'pr-3'
          } resize-none leading-snug ${className}`}
        />
      ) : (
        <input
          ref={ref as React.Ref<HTMLInputElement>}
          id={id}
          type="text"
          value={value}
          maxLength={maxLength}
          placeholder={placeholder}
          aria-label={ariaLabel}
          data-testid={dataTestId}
          onChange={(e) => onChange(e.target.value)}
          onFocus={handleFocus}
          onBlur={handleBlur}
          onKeyDown={onKeyDown}
          className={`${baseInputClasses} min-h-[44px] px-3 py-1.5 ${
            showClear ? 'pr-10' : 'pr-3'
          } ${className}`}
        />
      )}

      {showClear && (
        <button
          type="button"
          tabIndex={-1}
          onMouseDown={handleClearMouseDown}
          onClick={handleClearClick}
          aria-label={`Clear ${ariaLabel || placeholder || 'text'}`}
          className={`absolute right-1 ${
            multiline ? 'top-1.5' : 'top-1/2 -translate-y-1/2'
          } w-8 h-8 inline-flex items-center justify-center text-[#A3A3A3] hover:text-white active:text-white transition-colors`}
        >
          <X className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
        </button>
      )}
    </div>
  );
});

export default ClearableInput;
