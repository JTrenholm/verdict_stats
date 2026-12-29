import React from 'react';

interface VerdictBrandButtonProps {
  moduleLabel: string;
  onOpenFastCall: () => void;
}

export default function VerdictBrandButton({
  moduleLabel,
  onOpenFastCall,
}: VerdictBrandButtonProps) {
  return (
    <button
      type="button"
      onClick={onOpenFastCall}
      aria-label={`VERDICT ${moduleLabel} — Open 15-second Fast Call triage drawer`}
      className="min-h-[44px] -ml-1 px-1 inline-flex items-center gap-0.5 text-[11px] font-mono font-bold tracking-[0.05em] text-white hover:bg-[#141414] active:bg-[#1A1A1A] transition-colors whitespace-nowrap"
    >
      <span>VERDICT</span>
      <span className="text-[10px] text-[#A3A3A3] leading-none" aria-hidden="true">
        ▾
      </span>
      <span className="text-[#525252] px-0.5" aria-hidden="true">
        //
      </span>
      <span>{moduleLabel}</span>
    </button>
  );
}
