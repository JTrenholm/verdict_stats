import React, { useEffect, useState } from 'react';
import { ArrowRight, RotateCcw, X } from 'lucide-react';
import type { ModuleId } from '../types';
import {
  evaluateFastCall,
  type DownsideSeverity,
  type TripUpTopic,
  type UndoEase,
} from '../utils/fastCall';

interface FastCallDrawerProps {
  open: boolean;
  onClose: () => void;
  onNavigateToModule: (
    module: ModuleId,
    options?: { startBlank?: boolean; enableWeightsCompare?: boolean }
  ) => void;
}

const UNDO_OPTIONS: Array<{ id: UndoEase; label: string }> = [
  { id: 'easy', label: 'Yes, easily' },
  { id: 'messy', label: 'Messy, fixable' },
  { id: 'locked', label: 'Locked in' },
];

const DOWNSIDE_OPTIONS: Array<{ id: DownsideSeverity; label: string }> = [
  { id: 'annoying', label: 'Just annoying' },
  { id: 'week', label: 'Hurts a week' },
  { id: 'months', label: 'Hurts months+' },
];

const TOPIC_OPTIONS: Array<{ id: TripUpTopic; label: string; tool: string }> = [
  { id: 'tradeoffs', label: 'Trade-offs / options', tool: 'WEIGHTS' },
  { id: 'hunch', label: 'Is my hunch real?', tool: 'BAYES' },
  { id: 'numbers', label: 'Sketchy numbers / time', tool: 'SIM' },
  { id: 'routine', label: 'Testing a routine tweak', tool: 'DOE' },
];

export default function FastCallDrawer({
  open,
  onClose,
  onNavigateToModule,
}: FastCallDrawerProps) {
  const [undo, setUndo] = useState<UndoEase | null>(null);
  const [downside, setDownside] = useState<DownsideSeverity | null>(null);
  const [topic, setTopic] = useState<TripUpTopic | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const verdict =
    undo && downside && topic ? evaluateFastCall(undo, downside, topic) : null;

  const handleReset = () => {
    setUndo(null);
    setDownside(null);
    setTopic(null);
  };

  const handleOpenTarget = (
    startBlank: boolean,
    enableWeightsCompare = false
  ) => {
    if (!verdict) return;
    onNavigateToModule(verdict.targetModule, {
      startBlank,
      enableWeightsCompare,
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="fast-call-drawer-title"
      className="fixed inset-0 z-50 bg-black/85 flex items-end sm:items-center justify-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md max-h-[92dvh] overflow-y-auto bg-black border-t sm:border border-white flex flex-col">
        {/* Drawer Header */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[#262626] bg-black sticky top-0 z-10">
          <div className="min-w-0">
            <h2
              id="fast-call-drawer-title"
              className="text-xs font-mono font-bold tracking-[0.12em] text-white uppercase whitespace-nowrap"
            >
              VERDICT // FAST CALL
            </h2>
            <p className="text-[10px] font-mono text-[#A3A3A3] mt-0.5">
              15-SECOND TRIAGE · DON&apos;T OVERTHINK SMALL DOORS
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleReset}
              aria-label="Reset Fast Call answers"
              className="min-h-[40px] px-2.5 inline-flex items-center gap-1 bg-[#0A0A0A] text-[#A3A3A3] border border-[#262626] hover:text-white hover:border-white text-[10px] font-mono font-semibold uppercase tracking-[0.08em] transition-colors"
            >
              <RotateCcw className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
              RESET
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Fast Call drawer"
              className="min-h-[40px] px-2.5 inline-flex items-center gap-1 bg-[#0A0A0A] text-white border border-[#262626] hover:border-white text-[10px] font-mono font-semibold uppercase tracking-[0.08em] transition-colors"
            >
              <X className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
              CLOSE
            </button>
          </div>
        </div>

        {/* 3 Compact One-Thumb Questions */}
        <div className="p-4 space-y-4">
          {/* Q1 */}
          <fieldset className="space-y-1.5">
            <legend className="text-[10px] font-mono font-semibold uppercase tracking-[0.12em] text-[#A3A3A3]">
              1. CAN YOU UNDO THIS EASILY?
            </legend>
            <div className="grid grid-cols-3 border border-[#262626] bg-[#0A0A0A]">
              {UNDO_OPTIONS.map((opt, idx) => {
                const active = undo === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setUndo(opt.id)}
                    className={`min-h-[44px] px-1.5 text-[11px] font-mono leading-tight transition-colors ${
                      idx > 0 ? 'border-l border-[#262626]' : ''
                    } ${
                      active
                        ? 'bg-white text-black font-bold'
                        : 'text-[#A3A3A3] hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* Q2 */}
          <fieldset className="space-y-1.5">
            <legend className="text-[10px] font-mono font-semibold uppercase tracking-[0.12em] text-[#A3A3A3]">
              2. WORST REALISTIC DOWNSIDE?
            </legend>
            <div className="grid grid-cols-3 border border-[#262626] bg-[#0A0A0A]">
              {DOWNSIDE_OPTIONS.map((opt, idx) => {
                const active = downside === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setDownside(opt.id)}
                    className={`min-h-[44px] px-1.5 text-[11px] font-mono leading-tight transition-colors ${
                      idx > 0 ? 'border-l border-[#262626]' : ''
                    } ${
                      active
                        ? 'bg-white text-black font-bold'
                        : 'text-[#A3A3A3] hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* Q3 */}
          <fieldset className="space-y-1.5">
            <legend className="text-[10px] font-mono font-semibold uppercase tracking-[0.12em] text-[#A3A3A3]">
              3. WHAT&apos;S TRIPPING YOU UP?
            </legend>
            <div className="grid grid-cols-2 gap-1.5">
              {TOPIC_OPTIONS.map((opt) => {
                const active = topic === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setTopic(opt.id)}
                    className={`min-h-[48px] px-2.5 py-2 text-left border transition-colors flex flex-col justify-between ${
                      active
                        ? 'bg-white text-black border-white'
                        : 'bg-[#0A0A0A] text-white border-[#262626] hover:border-white'
                    }`}
                  >
                    <span className="text-xs font-semibold leading-snug">
                      {opt.label}
                    </span>
                    <span
                      className={`text-[10px] font-mono uppercase tracking-[0.1em] mt-1 ${
                        active ? 'text-black/70 font-bold' : 'text-[#666666]'
                      }`}
                    >
                      -&gt; {opt.tool}
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* Instant Verdict Panel */}
          {!verdict ? (
            <div className="p-4 bg-[#0A0A0A] border border-dashed border-[#262626] text-center space-y-1">
              <p className="text-[11px] font-mono uppercase tracking-[0.1em] text-white">
                TAP ALL 3 ABOVE FOR INSTANT TRIAGE
              </p>
              <p className="text-xs text-[#A3A3A3]">
                Decide in 15 seconds whether to act immediately or run a structured check.
              </p>
            </div>
          ) : verdict.tier === 'two-way-door' ? (
            <section
              aria-label="Fast Call Verdict"
              data-testid="fast-call-verdict"
              className="border border-white bg-[#0A0A0A] overflow-hidden"
            >
              <div className="bg-white text-black px-3.5 py-2.5 text-xs font-mono font-bold uppercase tracking-[0.08em]">
                {verdict.bannerLabel}
              </div>
              <div className="p-3.5 space-y-3">
                <p className="text-xs leading-relaxed text-[#E5E5E5]">
                  {verdict.callout}
                </p>
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full min-h-[46px] px-4 bg-white text-black text-xs font-mono font-bold uppercase tracking-[0.08em] hover:bg-[#E5E5E5] active:scale-[0.99] transition-transform"
                >
                  {verdict.primaryCta}
                </button>
                {verdict.secondaryCta && (
                  <div className="space-y-1">
                    <button
                      type="button"
                      onClick={() =>
                        handleOpenTarget(
                          true,
                          verdict.targetModule === 'weights' &&
                            topic === 'tradeoffs'
                        )
                      }
                      className="w-full min-h-[40px] px-3 inline-flex items-center justify-center gap-1.5 text-[11px] font-mono text-[#A3A3A3] hover:text-white transition-colors"
                    >
                      <span>{verdict.secondaryCta}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleOpenTarget(
                          false,
                          verdict.targetModule === 'weights' &&
                            topic === 'tradeoffs'
                        )
                      }
                      className="w-full min-h-[34px] px-3 inline-flex items-center justify-center text-[10px] font-mono text-[#666666] hover:text-[#A3A3A3] transition-colors"
                    >
                      Keep current draft -&gt;
                    </button>
                  </div>
                )}
              </div>
            </section>
          ) : verdict.tier === 'quick-check' ? (
            <section
              aria-label="Fast Call Verdict"
              data-testid="fast-call-verdict"
              className="border border-white bg-[#0A0A0A] p-3.5 space-y-2.5"
            >
              <div className="inline-block px-2 py-0.5 border border-white text-[11px] font-mono font-bold uppercase tracking-[0.08em] text-white">
                {verdict.bannerLabel}
              </div>
              <p className="text-xs leading-relaxed text-[#E5E5E5]">
                {verdict.callout}
              </p>
              <button
                type="button"
                onClick={() =>
                  handleOpenTarget(
                    true,
                    verdict.targetModule === 'weights' && topic === 'tradeoffs'
                  )
                }
                className="w-full min-h-[46px] px-4 inline-flex items-center justify-center gap-2 bg-white text-black text-xs font-mono font-bold uppercase tracking-[0.08em] hover:bg-[#E5E5E5] active:scale-[0.99] transition-transform"
              >
                <span>{verdict.primaryCta}</span>
                <ArrowRight className="w-3.5 h-3.5" strokeWidth={2.25} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() =>
                  handleOpenTarget(
                    false,
                    verdict.targetModule === 'weights' && topic === 'tradeoffs'
                  )
                }
                className="w-full min-h-[36px] px-3 inline-flex items-center justify-center text-[11px] font-mono text-[#A3A3A3] hover:text-white transition-colors"
              >
                Keep current draft -&gt;
              </button>
            </section>
          ) : (
            <section
              aria-label="Fast Call Verdict"
              data-testid="fast-call-verdict"
              className="p-1 border border-white bg-black"
            >
              <div className="border border-white bg-[#0A0A0A] p-3.5 space-y-2.5">
                <div className="text-xs font-mono font-bold uppercase tracking-[0.08em] text-white">
                  {verdict.bannerLabel}
                </div>
                <p className="text-xs leading-relaxed text-[#E5E5E5]">
                  {verdict.callout}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    handleOpenTarget(
                      true,
                      verdict.targetModule === 'weights' &&
                        topic === 'tradeoffs'
                    )
                  }
                  className="w-full min-h-[46px] px-4 inline-flex items-center justify-center gap-2 bg-white text-black text-xs font-mono font-bold uppercase tracking-[0.08em] hover:bg-[#E5E5E5] active:scale-[0.99] transition-transform"
                >
                  <span>{verdict.primaryCta}</span>
                  <ArrowRight className="w-3.5 h-3.5" strokeWidth={2.25} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleOpenTarget(
                      false,
                      verdict.targetModule === 'weights' &&
                        topic === 'tradeoffs'
                    )
                  }
                  className="w-full min-h-[36px] px-3 inline-flex items-center justify-center text-[11px] font-mono text-[#A3A3A3] hover:text-white transition-colors"
                >
                  Keep current draft -&gt;
                </button>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
