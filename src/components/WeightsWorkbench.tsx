import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  Check,
  ChevronDown,
  ChevronUp,
  ListChecks,
  Plus,
  Save,
  Undo2,
  X,
} from 'lucide-react';
import type { WeightsCaseData, WeightsOption } from '../types';
import {
  buildWeightsVerdict,
  createDefaultOptions,
  formatStepPill,
  runWeightsAudit,
  type WeightsAuditResult,
} from '../utils/weightsMath';
import { WEIGHTS_PRESETS, cloneWeightsData } from '../data/weightsPresets';
import VerdictBrandButton from './VerdictBrandButton';
import WeightsOptionScorer from './WeightsOptionScorer';
import ClearableInput from './ClearableInput';

interface WeightsWorkbenchProps {
  data: WeightsCaseData;
  activeCaseId: string | null;
  activePresetId: string | null;
  newFocusTrigger?: number;
  onChange: (next: WeightsCaseData) => void;
  onSelectPreset: (presetId: string, nextData: WeightsCaseData) => void;
  onNew: () => void;
  onSaveToCases: (audit: WeightsAuditResult) => void;
  onOpenFastCall: () => void;
}

function bidirSliderStyle(step: number): React.CSSProperties {
  const pct = ((step + 4) / 8) * 100;
  const start = Math.min(50, pct);
  const end = Math.max(50, pct);
  return {
    '--bidir-start': `${start.toFixed(1)}%`,
    '--bidir-end': `${end.toFixed(1)}%`,
  } as React.CSSProperties;
}

function StepPillEditor({
  pairKey,
  step,
  pillText,
  leftName,
  rightName,
  onCommitStep,
}: {
  pairKey: string;
  step: number;
  pillText: string;
  leftName: string;
  rightName: string;
  onCommitStep: (nextStep: number) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(step));

  const commit = (raw: string) => {
    const cleaned = raw.replace(/,/g, '').trim();
    const parsed = Number(cleaned);
    if (cleaned !== '' && Number.isFinite(parsed)) {
      const clamped = Math.max(-4, Math.min(4, Math.round(parsed)));
      onCommitStep(clamped);
    }
    setEditing(false);
  };

  if (editing) {
    return (
      <div className="inline-flex items-center gap-1.5 border border-white bg-black px-2 py-0.5">
        <span className="text-[10px] font-mono text-[#A3A3A3] whitespace-nowrap">
          -4..+4
        </span>
        <input
          type="text"
          inputMode="decimal"
          autoFocus
          value={draft}
          aria-label={`Direct strength value for ${leftName} versus ${rightName} (-4 to 4)`}
          data-testid={`pair-step-input-${pairKey}`}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={(e) => commit(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              commit(e.currentTarget.value);
            } else if (e.key === 'Escape') {
              setEditing(false);
            }
          }}
          className="w-12 min-h-[36px] bg-transparent text-base font-mono font-bold tabular-nums text-white text-center focus:outline-none"
        />
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => {
        setDraft(String(step));
        setEditing(true);
      }}
      aria-label={`Edit strength (${pillText}) for ${leftName} versus ${rightName}`}
      data-testid={`pair-step-pill-${pairKey}`}
      className={`min-h-[34px] px-2.5 py-1 text-[10px] font-mono uppercase tracking-[0.08em] tabular-nums border transition-colors ${
        step === 0
          ? 'bg-black text-[#A3A3A3] border-[#262626] hover:border-white hover:text-white'
          : 'bg-black text-white border-white font-semibold hover:bg-[#171717]'
      }`}
    >
      {pillText} <span className="text-[#666666] ml-1">({step > 0 ? `+${step}` : step})</span>
    </button>
  );
}

function RankedPriorityBarsChart({ audit }: { audit: WeightsAuditResult }) {
  const topWeightPct = audit.ranked[0]?.weight ? audit.ranked[0].weight * 100 : 50;
  const maxAxisPct = Math.min(
    100,
    Math.max(50, Math.ceil((topWeightPct + 8) / 10) * 10)
  );
  const equalRatio = Math.max(0, Math.min(1, audit.equalSplitPct / maxAxisPct));
  const equalX = Math.round(equalRatio * 340);
  const equalPctRounded = Math.round(audit.equalSplitPct);

  return (
    <section
      aria-label="What Actually Matters Ranked Priority Chart"
      className="bg-[#0A0A0A] border border-[#262626] p-3.5 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#A3A3A3] truncate">
          What Actually Matters
        </h2>
        <span className="text-[10px] font-mono text-[#666666] tabular-nums whitespace-nowrap shrink-0">
          RANKED #1 – #{audit.itemCount}
        </span>
      </div>

      {/* Stacked zero-overlap rows: Label top-left (truncate), % top-right (shrink-0), pure-SVG bar below */}
      <div className="space-y-2.5">
        {audit.ranked.map((item, idx) => {
          const isLeader = idx === 0;
          const fillW = Math.max(
            3,
            Math.min(340, ((item.weight * 100) / maxAxisPct) * 340)
          );
          const hatchId = `weights-bar-hatch-${idx}`;

          return (
            <div key={item.id} className="space-y-1">
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <span
                  className={`min-w-0 truncate ${
                    isLeader ? 'font-bold text-white' : 'font-medium text-[#A3A3A3]'
                  }`}
                >
                  <span
                    className={`font-mono ${
                      isLeader ? 'text-white' : 'text-[#666666]'
                    }`}
                  >
                    #{item.rank}{' '}
                  </span>
                  {item.label}
                </span>
                <span
                  className={`font-mono tabular-nums whitespace-nowrap shrink-0 ${
                    isLeader ? 'text-white font-bold' : 'text-[#A3A3A3]'
                  }`}
                >
                  {item.pct}%
                </span>
              </div>

              <svg
                width="100%"
                height="13"
                viewBox="0 0 340 13"
                preserveAspectRatio="none"
                role="img"
                aria-label={`Rank ${item.rank} ${item.label}: ${item.pct}% weight`}
                className="block select-none"
              >
                <defs>
                  <pattern
                    id={hatchId}
                    width="6"
                    height="6"
                    patternUnits="userSpaceOnUse"
                    patternTransform="rotate(45)"
                  >
                    <line
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="6"
                      stroke="#FFFFFF"
                      strokeOpacity="0.28"
                      strokeWidth="1.2"
                    />
                  </pattern>
                </defs>

                <rect
                  x="0.5"
                  y="0.5"
                  width="339"
                  height="12"
                  fill="#000000"
                  stroke="#262626"
                  strokeWidth="1"
                />

                {isLeader ? (
                  <rect x="0" y="0" width={fillW} height="13" fill="#FFFFFF" />
                ) : (
                  <g>
                    <rect
                      x="0"
                      y="0"
                      width={fillW}
                      height="13"
                      fill={`url(#${hatchId})`}
                    />
                    <rect
                      x="0.5"
                      y="0.5"
                      width={Math.max(1, fillW - 1)}
                      height="12"
                      fill="none"
                      stroke="#FFFFFF"
                      strokeWidth="1"
                    />
                  </g>
                )}

                {/* Vertical dashed Equal Split hairline */}
                <line
                  x1={equalX}
                  y1="0"
                  x2={equalX}
                  y2="13"
                  stroke="#FFFFFF"
                  strokeOpacity="0.8"
                  strokeWidth="1.2"
                  strokeDasharray="2 2"
                />
              </svg>
            </div>
          );
        })}
      </div>

      <div className="pt-2 border-t border-[#262626] flex items-center justify-between gap-2 text-[10px] font-mono text-[#A3A3A3] tabular-nums">
        <span>DASHED LINE = EQUAL SPLIT ({equalPctRounded}%)</span>
        <span className="text-[#666666] whitespace-nowrap">TOTAL 100%</span>
      </div>
    </section>
  );
}

function LogicAndLeadDualMeter({ audit }: { audit: WeightsAuditResult }) {
  const lead = audit.flipMargin;
  const leadStatus = lead?.leadStatus ?? 'locked';
  const leadTag =
    leadStatus === 'razor-thin'
      ? 'RAZOR-THIN'
      : leadStatus === 'flippable'
      ? 'FLIPPABLE'
      : 'LANDSLIDE';

  const logicShort =
    audit.logicStatus === 'solid'
      ? 'SOLID'
      : audit.logicStatus === 'drift'
      ? 'SLIGHT CLASH'
      : 'CLASH';

  const leadSafetyRatio =
    leadStatus === 'razor-thin'
      ? 0.22
      : leadStatus === 'flippable'
      ? Math.min(0.65, 0.3 + ((lead?.clicksToFlip ?? 2) - 1) * 0.16)
      : Math.max(0.78, Math.min(1, 0.72 + audit.leadGapPct / 100));

  const segCount = 10;
  const segW = 12;
  const segGap = 4;

  return (
    <section
      aria-label="Logic Consistency and Lead Safety Strip"
      className="bg-[#0A0A0A] border border-[#262626] p-3.5"
    >
      <div className="grid grid-cols-2 gap-3">
        {/* Left Half: Logic Consistency */}
        <div className="min-w-0 pr-2 border-r border-[#262626] space-y-2">
          <div className="flex items-baseline justify-between gap-1 text-[9.5px] font-mono">
            <span className="text-[#A3A3A3] truncate">LOGIC</span>
            <span className="text-white font-bold whitespace-nowrap shrink-0">
              {logicShort}
            </span>
          </div>

          <svg
            width="100%"
            height="18"
            viewBox="0 0 156 18"
            role="img"
            aria-label={`Logic consistency is ${logicShort} (${audit.consistencySegments} of 10 segments).`}
            className="block select-none"
          >
            {Array.from({ length: segCount }, (_, i) => {
              const x = i * (segW + segGap);
              const filled = i < audit.consistencySegments;
              return (
                <rect
                  key={i}
                  x={x}
                  y="0.5"
                  width={segW}
                  height="17"
                  fill={filled ? '#FFFFFF' : '#000000'}
                  stroke={filled ? '#FFFFFF' : '#262626'}
                  strokeWidth="1"
                />
              );
            })}
          </svg>

          <div className="flex items-center justify-between text-[8.5px] font-mono text-[#666666]">
            <span>CLASH</span>
            <span>SOLID</span>
          </div>
        </div>

        {/* Right Half: How Safe Is #1? */}
        <div className="min-w-0 space-y-2">
          <div className="flex items-baseline justify-between gap-1 text-[9.5px] font-mono">
            <span className="text-[#A3A3A3] truncate">#1 LEAD</span>
            <span className="text-white font-bold whitespace-nowrap shrink-0">
              {leadTag}
            </span>
          </div>

          <svg
            width="100%"
            height="18"
            viewBox="0 0 156 18"
            role="img"
            aria-label={`Lead safety is ${leadTag}.`}
            className="block select-none"
          >
            <defs>
              <pattern
                id="lead-meter-hatch"
                width="5"
                height="5"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(45)"
              >
                <line
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="5"
                  stroke="#FFFFFF"
                  strokeOpacity="0.35"
                  strokeWidth="1.2"
                />
              </pattern>
            </defs>

            <rect
              x="0.5"
              y="0.5"
              width="155"
              height="17"
              fill="#000000"
              stroke="#262626"
              strokeWidth="1"
            />

            {leadStatus === 'locked' && (
              <rect
                x="0"
                y="0"
                width={Math.round(156 * leadSafetyRatio)}
                height="18"
                fill="#FFFFFF"
              />
            )}
            {leadStatus === 'flippable' && (
              <g>
                <rect
                  x="0"
                  y="0"
                  width={Math.round(156 * leadSafetyRatio)}
                  height="18"
                  fill="url(#lead-meter-hatch)"
                />
                <rect
                  x="0.5"
                  y="0.5"
                  width={Math.max(1, Math.round(156 * leadSafetyRatio) - 1)}
                  height="17"
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="1"
                />
              </g>
            )}
            {leadStatus === 'razor-thin' && (
              <rect
                x="0.5"
                y="0.5"
                width={Math.round(156 * leadSafetyRatio)}
                height="17"
                fill="#000000"
                stroke="#FFFFFF"
                strokeWidth="1.25"
                strokeDasharray="3 2"
              />
            )}
          </svg>

          <div className="text-[8.5px] font-mono text-[#666666] truncate">
            {lead?.clicksToFlip != null
              ? `${lead.clicksToFlip} CLICK${lead.clicksToFlip === 1 ? '' : 'S'} TO FLIP`
              : 'CANNOT FLIP 1-ON-1'}
          </div>
        </div>
      </div>
    </section>
  );
}

export default function WeightsWorkbench({
  data,
  activeCaseId,
  activePresetId,
  newFocusTrigger = 0,
  onChange,
  onSelectPreset,
  onNew,
  onSaveToCases,
  onOpenFastCall,
}: WeightsWorkbenchProps) {
  const [presetsOpen, setPresetsOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [steelmanOpen, setSteelmanOpen] = useState(false);
  const [editItemsOpen, setEditItemsOpen] = useState(false);
  const [highlightedPairKey, setHighlightedPairKey] = useState<string | null>(
    null
  );
  const [savedFlash, setSavedFlash] = useState(false);
  const [lastFlipUndo, setLastFlipUndo] = useState<{
    pairKey: string;
    previousStep: number;
  } | null>(null);
  const [pendingFocusItemId, setPendingFocusItemId] = useState<string | null>(
    null
  );

  const pairCardRefs = useRef<Record<string, HTMLElement | null>>({});
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const itemInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  useEffect(() => {
    if (newFocusTrigger > 0) {
      setPresetsOpen(false);
      setGuideOpen(false);
      setHighlightedPairKey(null);
      setLastFlipUndo(null);
      setEditItemsOpen(true);
      window.requestAnimationFrame(() => {
        titleInputRef.current?.focus();
      });
    }
  }, [newFocusTrigger]);

  useEffect(() => {
    if (!pendingFocusItemId) return;
    const target = itemInputRefs.current[pendingFocusItemId];
    if (target) {
      target.focus();
      setPendingFocusItemId(null);
    }
  }, [pendingFocusItemId, data.items]);

  const audit = useMemo(() => runWeightsAudit(data), [data]);
  const verdict = useMemo(() => buildWeightsVerdict(audit), [audit]);

  const leader = audit.ranked[0];
  const runnerUp = audit.ranked[1];
  const gapRounded = Math.round(audit.leadGapPct);

  const setComparisonStep = (pairKey: string, nextStep: number) => {
    setLastFlipUndo(null);
    onChange({
      ...data,
      comparisons: {
        ...data.comparisons,
        [pairKey]: nextStep,
      },
    });
  };

  const renameItem = (id: string, label: string) => {
    onChange({
      ...data,
      items: data.items.map((item) =>
        item.id === id ? { ...item, label } : item
      ),
    });
  };

  const addItem = () => {
    if (data.items.length >= 6) return;
    const newId = `item-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    onChange({
      ...data,
      items: [...data.items, { id: newId, label: '' }],
    });
    setPendingFocusItemId(newId);
  };

  const removeItem = (id: string) => {
    if (data.items.length <= 3) return;
    const nextItems = data.items.filter((item) => item.id !== id);
    const nextComparisons: Record<string, number> = {};
    for (const [key, val] of Object.entries(data.comparisons)) {
      const [a, b] = key.split('__');
      if (a !== id && b !== id) {
        nextComparisons[key] = val;
      }
    }
    setLastFlipUndo(null);
    onChange({
      ...data,
      items: nextItems,
      comparisons: nextComparisons,
    });
  };

  const handleJumpToClash = () => {
    const clashKey = audit.biggestClash?.pairKey;
    if (!clashKey) return;
    setHighlightedPairKey(clashKey);
    const el = pairCardRefs.current[clashKey];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const handleApplyFlipNudge = () => {
    const flip = audit.flipMargin;
    if (!flip || flip.flipTargetStep === null) return;
    setLastFlipUndo({
      pairKey: flip.pairKey,
      previousStep: flip.currentStep,
    });
    onChange({
      ...data,
      comparisons: {
        ...data.comparisons,
        [flip.pairKey]: flip.flipTargetStep,
      },
    });
  };

  const handleUndoFlipNudge = () => {
    if (!lastFlipUndo) return;
    onChange({
      ...data,
      comparisons: {
        ...data.comparisons,
        [lastFlipUndo.pairKey]: lastFlipUndo.previousStep,
      },
    });
    setLastFlipUndo(null);
  };

  const handleSave = () => {
    onSaveToCases(audit);
    setSavedFlash(true);
    window.setTimeout(() => {
      setSavedFlash(false);
    }, 2000);
  };

  const compareEnabled = Boolean(data.compareEnabled);
  const currentOptions: WeightsOption[] =
    data.options && data.options.length >= 2
      ? data.options
      : createDefaultOptions(data.items);

  const handleToggleCompare = () => {
    const nextEnabled = !compareEnabled;
    if (nextEnabled) {
      const seeded =
        data.options && data.options.length >= 2
          ? data.options
          : createDefaultOptions(data.items);
      onChange({
        ...data,
        compareEnabled: true,
        options: seeded,
      });
    } else {
      onChange({
        ...data,
        compareEnabled: false,
      });
    }
  };

  const handleRenameOption = (optionId: string, label: string) => {
    onChange({
      ...data,
      options: currentOptions.map((opt) =>
        opt.id === optionId ? { ...opt, label } : opt
      ),
    });
  };

  const handleRateOption = (optionId: string, itemId: string, rating: number) => {
    onChange({
      ...data,
      options: currentOptions.map((opt) =>
        opt.id === optionId
          ? {
              ...opt,
              ratings: {
                ...opt.ratings,
                [itemId]: rating,
              },
            }
          : opt
      ),
    });
  };

  const handleAddOption = () => {
    if (currentOptions.length >= 4) return;
    const defaultRatings: Record<string, number> = {};
    data.items.forEach((item) => {
      defaultRatings[item.id] = 3;
    });
    const newOpt: WeightsOption = {
      id: `opt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      label: '',
      ratings: defaultRatings,
    };
    onChange({
      ...data,
      compareEnabled: true,
      options: [...currentOptions, newOpt],
    });
  };

  const handleRemoveOption = (optionId: string) => {
    if (currentOptions.length <= 2) return;
    onChange({
      ...data,
      options: currentOptions.filter((opt) => opt.id !== optionId),
    });
  };

  const handleClearOptionScores = () => {
    const resetRatings: Record<string, number> = {};
    data.items.forEach((item) => {
      resetRatings[item.id] = 3;
    });
    onChange({
      ...data,
      options: currentOptions.map((opt) => ({
        ...opt,
        ratings: { ...resetRatings },
      })),
    });
  };

  const logicBadgeStyle =
    audit.logicStatus === 'clash'
      ? 'bg-white text-black border border-white font-bold'
      : audit.logicStatus === 'drift'
      ? 'bg-black text-white border border-dashed border-white font-semibold'
      : 'bg-black text-[#A3A3A3] border border-[#262626] font-semibold';

  const clashPairKey =
    audit.cr > 0.1 || audit.circularLoop !== null
      ? audit.biggestClash?.pairKey ?? null
      : null;

  return (
    <div className="flex flex-col">
      {/* 1. Header Bar */}
      <header className="flex items-center justify-between gap-1 px-3 py-2.5 border-b border-[#262626] bg-black">
        <div className="min-w-0">
          <h1 className="leading-none">
            <VerdictBrandButton
              moduleLabel="WEIGHTS"
              onOpenFastCall={onOpenFastCall}
            />
          </h1>
          {activeCaseId && (
            <p className="text-[10px] font-mono text-[#A3A3A3] truncate -mt-1">
              EDITING ARCHIVED CASE
            </p>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              setPresetsOpen((prev) => !prev);
              setGuideOpen(false);
            }}
            aria-expanded={presetsOpen}
            className={`min-h-[44px] px-2 text-[10px] font-mono font-semibold tracking-[0.05em] uppercase border transition-colors whitespace-nowrap ${
              presetsOpen
                ? 'bg-white text-black border-white'
                : 'bg-[#0A0A0A] text-white border-[#262626] hover:border-white'
            }`}
          >
            PRESETS
          </button>
          <button
            type="button"
            onClick={() => {
              onNew();
              setPresetsOpen(false);
              setGuideOpen(false);
              setHighlightedPairKey(null);
              setLastFlipUndo(null);
              setEditItemsOpen(true);
              window.requestAnimationFrame(() => {
                titleInputRef.current?.focus();
              });
            }}
            aria-label="Start a blank priority trade-off"
            className="min-h-[44px] px-2 inline-flex items-center gap-0.5 text-[10px] font-mono font-bold tracking-[0.05em] uppercase bg-white text-black border border-white hover:bg-[#E5E5E5] transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={2.25} aria-hidden="true" />
            NEW
          </button>
          <button
            type="button"
            onClick={() => {
              setGuideOpen((prev) => !prev);
              setPresetsOpen(false);
            }}
            aria-expanded={guideOpen}
            aria-label="How priority trade-offs work"
            className={`min-h-[44px] min-w-[40px] inline-flex items-center justify-center text-xs font-mono font-bold border transition-colors ${
              guideOpen
                ? 'bg-white text-black border-white'
                : 'bg-[#0A0A0A] text-white border-[#262626] hover:border-white'
            }`}
          >
            ?
          </button>
        </div>
      </header>

      {/* Inline Plain-English Guide Drawer */}
      {guideOpen && (
        <div
          role="region"
          aria-label="Quick guide to priority trade-offs"
          className="px-4 py-3 border-b border-[#262626] bg-[#0A0A0A] space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono uppercase tracking-[0.12em] text-white font-semibold">
              How Trade-Off Decoding Works
            </span>
            <button
              type="button"
              onClick={() => setGuideOpen(false)}
              aria-label="Close guide"
              className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center text-[#A3A3A3] hover:text-white"
            >
              <X className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>
          <div className="space-y-1 text-xs leading-relaxed text-[#E5E5E5]">
            <p>
              Instead of rating everything 9/10, force quick one-on-one choices between pairs.
            </p>
            <p>
              VERDICT turns those choices into exact % priorities and catches loops where your answers contradict each other.
            </p>
            <p className="text-[#A3A3A3]">
              <span className="text-white font-semibold">Example:</span> Picking Free Time over Pay, Pay over Challenge, yet Challenge over Free Time.
            </p>
          </div>
        </div>
      )}

      {/* Inline Presets Drawer */}
      {presetsOpen && (
        <div
          role="region"
          aria-label="Weights starter presets"
          className="px-4 py-3 border-b border-[#262626] bg-[#0A0A0A] space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono uppercase tracking-[0.12em] text-[#A3A3A3]">
              Select Starter Template
            </span>
            <button
              type="button"
              onClick={() => setPresetsOpen(false)}
              aria-label="Close presets drawer"
              className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center text-[#A3A3A3] hover:text-white"
            >
              <X className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2">
            {WEIGHTS_PRESETS.map((preset) => {
              const isSelected = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    onSelectPreset(preset.id, cloneWeightsData(preset.data));
                    setPresetsOpen(false);
                    setHighlightedPairKey(null);
                    setLastFlipUndo(null);
                  }}
                  className={`w-full min-h-[48px] text-left px-3 py-2.5 border transition-colors ${
                    isSelected
                      ? 'bg-white text-black border-white'
                      : 'bg-black text-white border-[#262626] hover:border-white'
                  }`}
                >
                  <div className="text-xs font-semibold leading-snug">
                    {preset.name}
                  </div>
                  <div
                    className={`text-[11px] mt-0.5 leading-snug ${
                      isSelected ? 'text-black/75' : 'text-[#A3A3A3]'
                    }`}
                  >
                    {preset.tagline}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Content Stack */}
      <div className="px-4 pt-4 space-y-4">
        {/* 2. Hero Result Strip */}
        <section
          aria-label="Top Priority Result"
          className="bg-[#0A0A0A] border border-[#262626] p-4 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-mono uppercase tracking-[0.12em] text-[#A3A3A3] whitespace-nowrap">
              TRUE #1 PRIORITY
            </span>
            <span
              data-testid="weights-logic-badge"
              className={`px-2 py-0.5 text-[10px] font-mono uppercase tracking-[0.06em] whitespace-nowrap ${logicBadgeStyle}`}
            >
              {audit.logicBadgeLabel}
            </span>
          </div>

          <div
            data-testid="weights-hero-winner"
            className="text-2xl font-mono font-bold tracking-tight text-white leading-tight uppercase"
          >
            {leader.label} — <span className="tabular-nums">{leader.pct}%</span>
          </div>

          <div className="pt-2 border-t border-[#262626] flex items-center justify-between gap-2 text-xs font-mono tabular-nums">
            <span className="text-[#A3A3A3] truncate">
              {gapRounded > 0 ? (
                <>
                  <span className="text-white font-semibold">+{gapRounded}%</span>{' '}
                  OVER {runnerUp.label.toUpperCase()}
                </>
              ) : (
                <>TIED WITH {runnerUp.label.toUpperCase()}</>
              )}
            </span>
            <span className="text-[10px] text-[#666666] whitespace-nowrap">
              {audit.pairs.length} PAIRS
            </span>
          </div>
        </section>

        {/* 3. Pure-SVG Visualizations */}
        <RankedPriorityBarsChart audit={audit} />
        <LogicAndLeadDualMeter audit={audit} />

        {/* 4. Cold Truth & Contradiction Card */}
        <section
          aria-label="Cold Truth and Contradiction Decoder"
          className="bg-[#0A0A0A] border border-[#262626] p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#A3A3A3]">
              Cold Truth
            </h2>
            <span className="text-[10px] font-mono text-[#666666]">
              {verdict.hasIssue ? 'CONTRADICTION DETECTED' : 'NO CONTRADICTIONS'}
            </span>
          </div>

          {verdict.hasIssue ? (
            <div className="space-y-2.5">
              <div className="p-3 bg-black border border-dashed border-white space-y-2">
                <div className="flex items-start gap-2">
                  <AlertTriangle
                    className="w-4 h-4 text-white shrink-0 mt-0.5"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <p className="text-xs font-semibold leading-relaxed text-white">
                    {verdict.headline}
                  </p>
                </div>
                <p className="text-xs leading-relaxed text-[#A3A3A3]">
                  {verdict.detail}
                </p>
              </div>

              {audit.biggestClash && (
                <button
                  type="button"
                  onClick={handleJumpToClash}
                  className="w-full min-h-[44px] px-3 inline-flex items-center justify-center gap-1.5 bg-white text-black text-xs font-mono font-bold uppercase tracking-[0.08em] hover:bg-[#E5E5E5] active:scale-[0.99] transition-transform"
                >
                  <ArrowDownRight className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
                  JUMP TO CLASH
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-1.5">
              <p className="text-[13px] font-medium leading-relaxed text-white">
                {verdict.headline}
              </p>
              <p className="text-xs leading-relaxed text-[#A3A3A3]">
                {verdict.detail}
              </p>
            </div>
          )}

          {/* Interactive TEST FLIP / STEELMAN Toggle */}
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setSteelmanOpen((prev) => !prev)}
              aria-expanded={steelmanOpen}
              className={`w-full min-h-[44px] px-3 flex items-center justify-between border text-xs font-mono font-semibold uppercase tracking-[0.08em] transition-colors ${
                steelmanOpen
                  ? 'bg-white text-black border-white'
                  : 'bg-black text-white border-[#262626] hover:border-white'
              }`}
            >
              <span>TEST FLIP / STEELMAN</span>
              {steelmanOpen ? (
                <ChevronUp className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <ChevronDown className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>

            {steelmanOpen && audit.flipMargin && (
              <div className="mt-2 p-3 bg-black border border-white space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono uppercase tracking-[0.12em] text-[#A3A3A3]">
                    Head-to-Head Margin
                  </span>
                  <span className="text-[10px] font-mono font-bold text-white">
                    {audit.flipMargin.leadBadgeLabel}
                  </span>
                </div>

                <p className="text-xs leading-relaxed text-[#E5E5E5]">
                  {audit.flipMargin.plainSummary}
                </p>

                <div className="flex flex-col gap-2">
                  {audit.flipMargin.flipTargetStep !== null && (
                    <button
                      type="button"
                      onClick={handleApplyFlipNudge}
                      className="w-full min-h-[44px] px-3 inline-flex items-center justify-center gap-2 bg-white text-black text-xs font-mono font-bold uppercase tracking-[0.08em] hover:bg-[#E5E5E5] active:scale-[0.99] transition-transform"
                    >
                      PREVIEW {audit.flipMargin.clicksToFlip}-CLICK FLIP LIVE
                    </button>
                  )}

                  {lastFlipUndo && (
                    <button
                      type="button"
                      onClick={handleUndoFlipNudge}
                      className="w-full min-h-[44px] px-3 inline-flex items-center justify-center gap-1.5 bg-black text-white border border-white text-xs font-mono font-semibold uppercase tracking-[0.08em] hover:bg-[#171717]"
                    >
                      <Undo2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                      UNDO FLIP NUDGE
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* 4.5. Stage 2: Optional Compare Real Options (2-4) */}
        <section
          aria-label="Stage 2 Compare Real Options"
          className="bg-[#0A0A0A] border border-[#262626] p-3.5 space-y-3"
        >
          <button
            type="button"
            role="switch"
            aria-checked={compareEnabled}
            onClick={handleToggleCompare}
            className="w-full min-h-[44px] flex items-center justify-between gap-2 text-left"
          >
            <div className="min-w-0">
              <span className="block text-[11px] font-mono font-bold uppercase tracking-[0.1em] text-white">
                COMPARE REAL OPTIONS (2–4)
              </span>
              <span className="block text-[11px] text-[#A3A3A3] mt-0.5">
                {compareEnabled
                  ? 'Scoring real choices against your weights above'
                  : 'Optional: score 2–4 real choices to see which wins'}
              </span>
            </div>

            <span
              className={`shrink-0 inline-flex items-center border text-[10px] font-mono font-bold uppercase tracking-[0.1em] ${
                compareEnabled
                  ? 'border-white bg-black'
                  : 'border-[#262626] bg-black'
              }`}
            >
              <span
                className={`px-2 py-1.5 ${
                  !compareEnabled ? 'bg-white text-black' : 'text-[#666666]'
                }`}
              >
                OFF
              </span>
              <span
                className={`px-2 py-1.5 ${
                  compareEnabled ? 'bg-white text-black' : 'text-[#666666]'
                }`}
              >
                ON
              </span>
            </span>
          </button>

          {compareEnabled && (
            <WeightsOptionScorer
              audit={audit}
              options={currentOptions}
              onRenameOption={handleRenameOption}
              onRateOption={handleRateOption}
              onAddOption={handleAddOption}
              onRemoveOption={handleRemoveOption}
              onClearScores={handleClearOptionScores}
            />
          )}
        </section>

        {/* 5. Rapid One-Thumb Trade-Off Deck */}
        <section aria-label="Trade-Off Controls" className="space-y-3">
          {/* Editable Title + Collapsible Edit Items Drawer */}
          <div className="bg-[#0A0A0A] border border-[#262626] p-3.5 space-y-2.5">
            <div>
              <label
                htmlFor="weights-title-input"
                className="block text-[10px] font-mono uppercase tracking-[0.12em] text-[#A3A3A3] mb-1.5"
              >
                Decision or Question
              </label>
              <ClearableInput
                ref={titleInputRef}
                id="weights-title-input"
                value={data.title}
                onChange={(nextTitle) => onChange({ ...data, title: nextTitle })}
                placeholder="What are you deciding?"
                ariaLabel="Decision or Question"
              />
            </div>

            <button
              type="button"
              onClick={() => setEditItemsOpen((prev) => !prev)}
              aria-expanded={editItemsOpen}
              className="w-full min-h-[44px] px-3 flex items-center justify-between bg-black border border-[#262626] hover:border-white transition-colors"
            >
              <span className="inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.08em] text-[#A3A3A3]">
                <ListChecks className="w-3.5 h-3.5 text-white" strokeWidth={1.75} aria-hidden="true" />
                EDIT PRIORITIES (3–6)
              </span>
              <span className="inline-flex items-center gap-2 text-[11px] font-mono tabular-nums text-white">
                {data.items.length} ITEMS
                {editItemsOpen ? (
                  <ChevronUp className="w-4 h-4 text-[#A3A3A3]" strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-[#A3A3A3]" strokeWidth={1.75} aria-hidden="true" />
                )}
              </span>
            </button>

            {editItemsOpen && (
              <div className="pt-2.5 border-t border-[#262626] space-y-2">
                {data.items.map((item, idx) => (
                  <div key={item.id} className="flex items-center gap-2">
                    <span className="w-5 text-[10px] font-mono text-[#666666] tabular-nums shrink-0">
                      0{idx + 1}
                    </span>
                    <ClearableInput
                      ref={(node) => {
                        itemInputRefs.current[item.id] =
                          node as HTMLInputElement | null;
                      }}
                      value={item.label}
                      onChange={(nextLabel) => renameItem(item.id, nextLabel)}
                      ariaLabel={`Priority ${idx + 1}`}
                      placeholder={`Priority ${idx + 1}`}
                      wrapperClassName="flex-1"
                    />
                    <button
                      type="button"
                      onClick={() => removeItem(item.id)}
                      disabled={data.items.length <= 3}
                      aria-label={`Remove ${item.label || `Priority ${idx + 1}`}`}
                      className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-[#666666] hover:text-white disabled:opacity-25 disabled:cursor-not-allowed transition-colors"
                    >
                      <X className="w-4 h-4" strokeWidth={1.75} />
                    </button>
                  </div>
                ))}

                {data.items.length < 6 && (
                  <button
                    type="button"
                    onClick={addItem}
                    className="w-full min-h-[44px] mt-1 px-3 inline-flex items-center justify-center gap-1.5 bg-black text-white border border-dashed border-[#666666] hover:border-white text-[11px] font-mono font-semibold uppercase tracking-[0.08em] transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                    ADD PRIORITY ({data.items.length}/6)
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Head-to-Head Sliders Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 pt-1">
            <h2 className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#A3A3A3] whitespace-nowrap">
              Head-to-Head ({audit.pairs.length})
            </h2>
            <span className="text-[10px] font-mono text-[#666666] whitespace-nowrap">
              SLIDE OR TAP PILL TO TYPE
            </span>
          </div>

          {/* Head-to-Head Pair Cards */}
          <div className="space-y-3">
            {audit.pairs.map((pair, idx) => {
              const isClashPair = clashPairKey === pair.pairKey;
              const isHighlighted = highlightedPairKey === pair.pairKey;
              const leftWins = pair.step < 0;
              const rightWins = pair.step > 0;
              const leftName = pair.left.label.trim() || `Priority ${pair.leftIndex + 1}`;
              const rightName =
                pair.right.label.trim() || `Priority ${pair.rightIndex + 1}`;
              const pillText = formatStepPill(pair.step);

              return (
                <article
                  key={pair.pairKey}
                  ref={(node) => {
                    pairCardRefs.current[pair.pairKey] = node;
                  }}
                  data-testid={`pair-card-${pair.pairKey}`}
                  className={`bg-[#0A0A0A] border p-3.5 transition-colors ${
                    isHighlighted
                      ? 'border-white ring-1 ring-white ring-offset-2 ring-offset-black'
                      : isClashPair
                      ? 'border-white'
                      : 'border-[#262626]'
                  }`}
                >
                  {/* Contradiction Alert Banner if this pair is the biggest clash */}
                  {isClashPair && (
                    <div className="mb-2.5 flex items-center justify-between gap-2">
                      <span className="inline-block px-2 py-0.5 bg-white text-black text-[10px] font-mono font-bold uppercase tracking-[0.06em]">
                        CLASHES WITH OTHER ANSWERS
                      </span>
                      <span className="text-[10px] font-mono text-[#A3A3A3] tabular-nums">
                        PAIR {idx + 1}/{audit.pairs.length}
                      </span>
                    </div>
                  )}

                  {/* Left vs Right Names */}
                  <div className="grid grid-cols-2 items-baseline gap-3">
                    <div
                      className={`text-xs leading-snug transition-colors ${
                        leftWins
                          ? 'font-bold text-white'
                          : rightWins
                          ? 'font-normal text-[#737373]'
                          : 'font-medium text-[#E5E5E5]'
                      }`}
                    >
                      {leftName}
                    </div>
                    <div
                      className={`text-xs leading-snug text-right transition-colors ${
                        rightWins
                          ? 'font-bold text-white'
                          : leftWins
                          ? 'font-normal text-[#737373]'
                          : 'font-medium text-[#E5E5E5]'
                      }`}
                    >
                      {rightName}
                    </div>
                  </div>

                  {/* Center Winner Strength Label (Tappable to Type -4..+4) */}
                  <div className="mt-2 flex items-center justify-center">
                    <StepPillEditor
                      pairKey={pair.pairKey}
                      step={pair.step}
                      pillText={pillText}
                      leftName={leftName}
                      rightName={rightName}
                      onCommitStep={(nextStep) => {
                        setHighlightedPairKey(null);
                        setComparisonStep(pair.pairKey, nextStep);
                      }}
                    />
                  </div>

                  {/* 9-Stop Thumb Slider with Center Zero Tick */}
                  <div className="relative mt-1">
                    {/* Crisp center 0-tick behind track */}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[2px] h-3.5 bg-[#666666]"
                    />
                    <input
                      type="range"
                      min={-4}
                      max={4}
                      step={1}
                      value={pair.step}
                      aria-label={`Compare ${leftName} versus ${rightName}`}
                      aria-valuetext={pillText}
                      style={bidirSliderStyle(pair.step)}
                      onChange={(e) => {
                        setHighlightedPairKey(null);
                        setComparisonStep(pair.pairKey, Number(e.target.value));
                      }}
                      className="verdict-bidir-slider relative z-10"
                    />
                    {/* Subtle 9-stop detent dots */}
                    <div
                      aria-hidden="true"
                      className="flex items-center justify-between px-[11px] -mt-2"
                    >
                      {[-4, -3, -2, -1, 0, 1, 2, 3, 4].map((stop) => (
                        <span
                          key={stop}
                          className={`inline-block ${
                            stop === 0
                              ? 'w-[2px] h-2 bg-[#A3A3A3]'
                              : 'w-[1px] h-1 bg-[#262626]'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Primary Save Action */}
          <div className="pt-1">
            <button
              type="button"
              onClick={handleSave}
              className="w-full min-h-[48px] px-4 inline-flex items-center justify-center gap-2 bg-white text-black border border-white text-xs font-mono font-bold uppercase tracking-[0.08em] hover:bg-[#E5E5E5] active:scale-[0.98] transition-transform"
            >
              {savedFlash ? (
                <>
                  <Check className="w-4 h-4" strokeWidth={2.25} aria-hidden="true" />
                  SAVED
                </>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                  SAVE TO CASES
                </>
              )}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
