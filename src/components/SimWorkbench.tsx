import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Dices,
  Lock,
  Plus,
  Save,
  Unlock,
  X,
} from 'lucide-react';
import type {
  SimCaseData,
  SimMode,
  SimUnit,
  SimVariable,
} from '../types';
import {
  SIM_DEFAULT_SEED,
  buildSimColdTruth,
  formatSimValue,
  isSimVariableComplete,
  runSimAudit,
  type SimAuditResult,
} from '../utils/simMath';
import { SIM_PRESETS, cloneSimData } from '../data/simPresets';
import VerdictBrandButton from './VerdictBrandButton';
import ClearableInput from './ClearableInput';

interface SimWorkbenchProps {
  data: SimCaseData;
  activeCaseId: string | null;
  activePresetId: string | null;
  newFocusTrigger?: number;
  onChange: (next: SimCaseData) => void;
  onSelectPreset: (presetId: string, nextData: SimCaseData) => void;
  onNew: () => void;
  onSaveToCases: (audit: SimAuditResult) => void;
  onOpenFastCall: () => void;
}

const MODE_OPTIONS: Array<{ id: SimMode; label: string }> = [
  { id: 'sum', label: 'TOTAL' },
  { id: 'net', label: 'NET (+/-)' },
  { id: 'multiply', label: 'MULTIPLY' },
  { id: 'ratio', label: 'RATE (/)' },
];

const UNIT_OPTIONS: Array<{ id: SimUnit; label: string }> = [
  { id: '$', label: '$' },
  { id: 'hrs', label: 'hrs' },
  { id: '$/hr', label: '$/hr' },
  { id: '%', label: '%' },
  { id: '', label: 'none' },
];

function formatNullableNum(value: number | null): string {
  return typeof value === 'number' && Number.isFinite(value)
    ? String(value)
    : '';
}

function NumericField({
  id,
  label,
  value,
  placeholder = '--',
  disabled,
  onCommit,
}: {
  id: string;
  label: string;
  value: number | null;
  placeholder?: string;
  disabled?: boolean;
  onCommit: (next: number | null) => void;
}) {
  const [draft, setDraft] = useState(() => formatNullableNum(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(formatNullableNum(value));
    }
  }, [value, focused]);

  const commitDraft = (raw: string) => {
    const cleaned = raw.replace(/,/g, '').trim();
    if (cleaned === '') {
      setDraft('');
      if (value !== null) {
        onCommit(null);
      }
      return;
    }
    const parsed = Number(cleaned);
    if (!Number.isFinite(parsed)) {
      setDraft(formatNullableNum(value));
      return;
    }
    setDraft(String(parsed));
    onCommit(parsed);
  };

  return (
    <div className="min-w-0">
      <label
        htmlFor={id}
        className="block text-[10px] font-mono uppercase tracking-[0.1em] text-[#A3A3A3] mb-1 truncate"
      >
        {label}
      </label>
      <input
        id={id}
        type="text"
        inputMode="decimal"
        disabled={disabled}
        value={draft}
        placeholder={placeholder}
        onFocus={(e) => {
          setFocused(true);
          if (e.currentTarget.value.length > 0) {
            e.currentTarget.select();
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
            setDraft(formatNullableNum(value));
            e.currentTarget.blur();
          }
        }}
        className="w-full min-h-[44px] bg-black border border-[#262626] focus:border-white focus:outline-none px-2 py-2 text-base font-mono font-semibold tabular-nums text-white text-center placeholder:text-[#525252] disabled:opacity-40 disabled:cursor-not-allowed"
      />
    </div>
  );
}

function FuturesHistogramChart({
  audit,
  onReroll,
}: {
  audit: SimAuditResult;
  onReroll: () => void;
}) {
  const width = 360;
  const height = 198;
  const padLeft = 10;
  const padRight = 10;
  const padTop = 42;
  const padBottom = 26;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const minEdge = audit.bins[0]?.x0 ?? 0;
  const maxEdge = audit.bins[audit.bins.length - 1]?.x1 ?? 1;
  const span = Math.max(1e-9, maxEdge - minEdge);
  const maxCount = Math.max(1, ...audit.bins.map((b) => b.count));

  const mapX = (val: number) => {
    const ratio = Math.max(0, Math.min(1, (val - minEdge) / span));
    return padLeft + ratio * plotW;
  };

  const goalX = mapX(audit.goalValue);
  const napkinX = mapX(audit.napkinGuess);
  const goalInRange = audit.goalValue >= minEdge && audit.goalValue <= maxEdge;
  const napkinInRange =
    audit.napkinGuess >= minEdge && audit.napkinGuess <= maxEdge;

  // Stagger GOAL and NAPKIN badges onto two vertical heights (y=11 and y=30) if within 18% of chart width
  const labelsClose = Math.abs(goalX - napkinX) < plotW * 0.18;
  const goalTextY = 11;
  const napkinTextY = labelsClose ? 30 : 11;

  const goalText = goalInRange
    ? 'GOAL'
    : audit.goalValue < minEdge
    ? '<- GOAL'
    : 'GOAL ->';
  const napkinText = napkinInRange ? 'NAPKIN' : 'NAPKIN*';

  const goalPillW = goalInRange ? 36 : 50;
  const napkinPillW = napkinInRange ? 46 : 52;
  const clampPillX = (cx: number, pillW: number) =>
    Math.max(padLeft, Math.min(width - padRight - pillW, cx - pillW / 2));

  const goalPillX = clampPillX(goalX, goalPillW);
  const napkinPillX = clampPillX(napkinX, napkinPillW);

  const barStep = plotW / audit.bins.length;
  const barW = Math.max(4, barStep - 2);
  const midEdge = (minEdge + maxEdge) / 2;

  return (
    <section
      aria-label="5,000 Possible Futures Distribution"
      className="bg-[#0A0A0A] border border-[#262626] p-3.5"
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="min-w-0">
          <h2 className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#A3A3A3] whitespace-nowrap">
            5,000 Possible Futures
          </h2>
          <div className="mt-1 flex items-center gap-3 text-[10px] font-mono text-[#A3A3A3]">
            <span className="inline-flex items-center gap-1">
              <span className="inline-block w-2 h-2 bg-white" aria-hidden="true" />
              {audit.hasGoal ? 'HITS GOAL' : 'BETTER THAN NAPKIN'}
            </span>
            <span className="inline-flex items-center gap-1">
              <svg
                width="8"
                height="8"
                viewBox="0 0 8 8"
                className="shrink-0"
                aria-hidden="true"
              >
                <rect x="0.5" y="0.5" width="7" height="7" fill="#000000" stroke="#737373" strokeWidth="1" />
                <line x1="1" y1="7" x2="7" y2="1" stroke="#737373" strokeWidth="1" />
              </svg>
              {audit.hasGoal ? 'MISSES' : 'WORSE'}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onReroll}
          aria-label="Re-roll 5,000 simulated futures"
          className="min-h-[38px] px-2.5 inline-flex items-center gap-1.5 bg-black text-[#A3A3A3] border border-[#262626] hover:text-white hover:border-white text-[10px] font-mono font-semibold uppercase tracking-[0.08em] transition-colors whitespace-nowrap"
        >
          <Dices className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
          RE-ROLL
        </button>
      </div>

      <svg
        width="100%"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`Distribution of 5,000 possible outcomes ranging from ${formatSimValue(
          minEdge,
          audit.unit
        )} to ${formatSimValue(maxEdge, audit.unit)}. ${Math.round(
          audit.hitRate
        )}% meet the goal of ${formatSimValue(audit.goalValue, audit.unit)}.`}
        className="block overflow-visible select-none"
      >
        <defs>
          <pattern
            id="sim-miss-hatch"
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
              stroke="#737373"
              strokeOpacity="0.6"
              strokeWidth="1.2"
            />
          </pattern>
        </defs>

        {/* Baseline axis */}
        <line
          x1={padLeft}
          y1={padTop + plotH}
          x2={width - padRight}
          y2={padTop + plotH}
          stroke="#262626"
          strokeWidth="1"
        />

        {/* 24 histogram bars */}
        {audit.bins.map((bin, idx) => {
          const x = padLeft + idx * barStep + 1;
          const barH = bin.count > 0 ? Math.max(2, (bin.count / maxCount) * plotH) : 0;
          const y = padTop + plotH - barH;
          if (barH <= 0) return null;

          return bin.meetsGoal ? (
            <rect
              key={idx}
              x={x}
              y={y}
              width={barW}
              height={barH}
              fill="#FFFFFF"
            />
          ) : (
            <g key={idx}>
              <rect
                x={x}
                y={y}
                width={barW}
                height={barH}
                fill="#000000"
              />
              <rect
                x={x}
                y={y}
                width={barW}
                height={barH}
                fill="url(#sim-miss-hatch)"
                stroke="#737373"
                strokeWidth="0.9"
              />
            </g>
          );
        })}

        {/* Subtle dotted NAPKIN marker + solid #000000 pill */}
        <line
          x1={napkinX}
          y1={napkinTextY + 4}
          x2={napkinX}
          y2={padTop + plotH}
          stroke="#A3A3A3"
          strokeWidth="1.25"
          strokeDasharray="2 3"
        />
        <rect
          x={napkinPillX}
          y={napkinTextY - 10}
          width={napkinPillW}
          height="14"
          fill="#000000"
          stroke="#525252"
          strokeWidth="0.9"
        />
        <text
          x={napkinPillX + napkinPillW / 2}
          y={napkinTextY}
          textAnchor="middle"
          fill="#A3A3A3"
          fontSize="8.5"
          fontWeight="600"
          fontFamily="JetBrains Mono, monospace"
        >
          {napkinText}
        </text>

        {/* Crisp dashed white GOAL line + solid #000000 pill (only when target is set) */}
        {audit.hasGoal && (
          <>
            <line
              x1={goalX}
              y1={goalTextY + 4}
              x2={goalX}
              y2={padTop + plotH}
              stroke="#FFFFFF"
              strokeWidth="1.5"
              strokeDasharray="4 3"
            />
            <rect
              x={goalPillX}
              y={goalTextY - 10}
              width={goalPillW}
              height="14"
              fill="#000000"
              stroke="#FFFFFF"
              strokeWidth="0.9"
            />
            <text
              x={goalPillX + goalPillW / 2}
              y={goalTextY}
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="8.5"
              fontWeight="700"
              fontFamily="JetBrains Mono, monospace"
            >
              {goalText}
            </text>
          </>
        )}

        {/* Clean X-axis Min / Mid / Max */}
        <text
          x={padLeft}
          y={height - 6}
          textAnchor="start"
          fill="#A3A3A3"
          fontSize="9"
          fontFamily="JetBrains Mono, monospace"
        >
          {formatSimValue(minEdge, audit.unit)}
        </text>
        <text
          x={padLeft + plotW / 2}
          y={height - 6}
          textAnchor="middle"
          fill="#A3A3A3"
          fontSize="9"
          fontFamily="JetBrains Mono, monospace"
        >
          {formatSimValue(midEdge, audit.unit)}
        </text>
        <text
          x={width - padRight}
          y={height - 6}
          textAnchor="end"
          fill="#A3A3A3"
          fontSize="9"
          fontFamily="JetBrains Mono, monospace"
        >
          {formatSimValue(maxEdge, audit.unit)}
        </text>
      </svg>
    </section>
  );
}

function RiskDriversChart({ audit }: { audit: SimAuditResult }) {
  return (
    <section
      aria-label="What Actually Drives Your Risk Chart"
      className="bg-[#0A0A0A] border border-[#262626] p-3.5 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#A3A3A3]">
          What Drives Your Risk
        </h2>
        <span className="text-[10px] font-mono text-[#666666] whitespace-nowrap shrink-0">
          RISK SHARE
        </span>
      </div>

      {/* Stacked zero-overlap rows */}
      <div className="space-y-2.5">
        {audit.riskDrivers.map((driver, idx) => {
          const isTop = idx === 0 && !driver.locked && driver.sharePct > 0;
          const shareRounded = Math.round(driver.sharePct);
          const fillW =
            driver.locked || shareRounded <= 0
              ? 0
              : Math.max(4, (driver.sharePct / 100) * 340);
          const hatchId = `sim-driver-hatch-${idx}`;

          return (
            <div key={driver.id} className="space-y-1">
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <span
                  className={`min-w-0 truncate ${
                    driver.locked
                      ? 'text-[#666666]'
                      : isTop
                      ? 'font-bold text-white'
                      : 'font-medium text-[#A3A3A3]'
                  }`}
                >
                  {driver.label}
                </span>
                <span
                  className={`font-mono tabular-nums whitespace-nowrap shrink-0 ${
                    driver.locked
                      ? 'text-[#666666]'
                      : isTop
                      ? 'text-white font-bold'
                      : 'text-[#A3A3A3]'
                  }`}
                >
                  {driver.locked ? 'LOCKED · 0%' : `${shareRounded}%`}
                </span>
              </div>

              <svg
                width="100%"
                height="12"
                viewBox="0 0 340 12"
                preserveAspectRatio="none"
                role="img"
                aria-label={
                  driver.locked
                    ? `${driver.label} locked at 0% risk`
                    : `${driver.label} accounts for ${shareRounded}% of risk`
                }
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
                  height="11"
                  fill="#000000"
                  stroke="#262626"
                  strokeDasharray={driver.locked ? '3 3' : undefined}
                  strokeWidth="1"
                />

                {fillW > 0 &&
                  (isTop ? (
                    <rect x="0" y="0" width={fillW} height="12" fill="#FFFFFF" />
                  ) : (
                    <g>
                      <rect
                        x="0"
                        y="0"
                        width={fillW}
                        height="12"
                        fill={`url(#${hatchId})`}
                      />
                      <rect
                        x="0.5"
                        y="0.5"
                        width={Math.max(1, fillW - 1)}
                        height="11"
                        fill="none"
                        stroke="#FFFFFF"
                        strokeWidth="1"
                      />
                    </g>
                  ))}
              </svg>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export default function SimWorkbench({
  data,
  activeCaseId,
  activePresetId,
  newFocusTrigger = 0,
  onChange,
  onSelectPreset,
  onNew,
  onSaveToCases,
  onOpenFastCall,
}: SimWorkbenchProps) {
  const [presetsOpen, setPresetsOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [steelmanOpen, setSteelmanOpen] = useState(false);
  const [seed, setSeed] = useState(SIM_DEFAULT_SEED);
  const [savedFlash, setSavedFlash] = useState(false);

  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const factorInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const pendingFocusFactorIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (newFocusTrigger > 0) {
      setPresetsOpen(false);
      setGuideOpen(false);
      setSteelmanOpen(false);
      setSeed(SIM_DEFAULT_SEED);
      window.requestAnimationFrame(() => {
        titleInputRef.current?.focus();
      });
    }
  }, [newFocusTrigger]);

  useEffect(() => {
    const pendingId = pendingFocusFactorIdRef.current;
    if (pendingId) {
      pendingFocusFactorIdRef.current = null;
      window.requestAnimationFrame(() => {
        factorInputRefs.current[pendingId]?.focus();
      });
    }
  }, [data.variables]);

  const audit = useMemo(() => runSimAudit(data, seed), [data, seed]);
  const { napkinGapLine, driverLine } = useMemo(
    () => buildSimColdTruth(audit),
    [audit]
  );

  const hitPctRounded = Math.round(audit.hitRate);

  const handleModeChange = (nextMode: SimMode) => {
    const nextDirection = nextMode === 'sum' ? 'under' : 'over';
    const nextVariables = data.variables.map((v, idx) => ({
      ...v,
      sign: v.sign ?? (idx < Math.ceil(data.variables.length / 2) ? '+' : '-'),
      role: v.role ?? (idx === 0 ? 'top' : 'bottom'),
    }));
    onChange({
      ...data,
      mode: nextMode,
      goalDirection: nextDirection,
      variables: nextVariables,
    });
  };

  const updateVariable = (
    id: string,
    patch: Partial<Omit<SimVariable, 'id'>>
  ) => {
    onChange({
      ...data,
      variables: data.variables.map((v) =>
        v.id === id ? { ...v, ...patch } : v
      ),
    });
  };

  const updateVariableAndOrder = (
    id: string,
    field: 'low' | 'likely' | 'high',
    nextVal: number | null
  ) => {
    onChange({
      ...data,
      variables: data.variables.map((v) => {
        if (v.id !== id) return v;
        const updated = { ...v, [field]: nextVal };
        if (
          typeof updated.low === 'number' &&
          typeof updated.likely === 'number' &&
          typeof updated.high === 'number' &&
          Number.isFinite(updated.low) &&
          Number.isFinite(updated.likely) &&
          Number.isFinite(updated.high)
        ) {
          const sorted = [updated.low, updated.likely, updated.high].sort(
            (a, b) => a - b
          );
          return {
            ...updated,
            low: sorted[0],
            likely: sorted[1],
            high: sorted[2],
          };
        }
        return updated;
      }),
    });
  };

  const addVariable = () => {
    if (data.variables.length >= 7) return;
    const newId = `var-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    pendingFocusFactorIdRef.current = newId;
    onChange({
      ...data,
      variables: [
        ...data.variables,
        {
          id: newId,
          label: '',
          low: null,
          likely: null,
          high: null,
          sign: '+',
          role: 'bottom',
          locked: false,
        },
      ],
    });
  };

  const removeVariable = (id: string) => {
    if (data.variables.length <= 2) return;
    onChange({
      ...data,
      variables: data.variables.filter((v) => v.id !== id),
    });
  };

  const handleSave = () => {
    onSaveToCases(audit);
    setSavedFlash(true);
    window.setTimeout(() => {
      setSavedFlash(false);
    }, 2000);
  };

  const statusBadgeClasses =
    audit.hitStatus === 'likely-hit'
      ? 'bg-white text-black border border-white font-bold'
      : audit.hitStatus === 'coin-flip'
      ? 'bg-black text-white border border-white font-semibold'
      : 'bg-black text-white border border-dashed border-[#666666] font-semibold';

  const topImpact = audit.topRiskImpact;

  return (
    <div className="flex flex-col">
      {/* 1. Header Bar */}
      <header className="flex items-center justify-between gap-1.5 px-3.5 py-2.5 border-b border-[#262626] bg-black">
        <div className="min-w-0">
          <h1 className="leading-none">
            <VerdictBrandButton
              moduleLabel="SIM"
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
            className={`min-h-[44px] px-2 text-[11px] font-mono font-semibold tracking-[0.06em] uppercase border transition-colors whitespace-nowrap ${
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
              setSeed(SIM_DEFAULT_SEED);
              setPresetsOpen(false);
              setGuideOpen(false);
            }}
            aria-label="Start a new blank stress-test"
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
            aria-label="How reality stress-testing works"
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
          aria-label="Quick guide to reality stress-testing"
          className="px-4 py-3 border-b border-[#262626] bg-[#0A0A0A] space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono uppercase tracking-[0.12em] text-white font-semibold">
              Why Napkin Math Lies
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
              Adding up your &lsquo;normal&rsquo; guesses almost always lies because surprises stack in one direction.
            </p>
            <p>
              Enter rough Low / Likely / High ranges and VERDICT tests 5,000 possible futures to show your real odds.
            </p>
            <p className="text-[#A3A3A3]">
              <span className="text-white font-semibold">Example:</span> 4 errands that &lsquo;usually take 30 mins&rsquo; often take 3+ hours once one hits traffic.
            </p>
          </div>
        </div>
      )}

      {/* Inline Presets Drawer */}
      {presetsOpen && (
        <div
          role="region"
          aria-label="Sim starter presets"
          className="px-4 py-3 border-b border-[#262626] bg-[#0A0A0A] space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono uppercase tracking-[0.12em] text-[#A3A3A3]">
              Select Starter Scenario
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
            {SIM_PRESETS.map((preset) => {
              const isSelected = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    onSelectPreset(preset.id, cloneSimData(preset.data));
                    setSeed(SIM_DEFAULT_SEED);
                    setPresetsOpen(false);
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
          aria-label="Chance of Hitting Goal Summary"
          className="bg-[#0A0A0A] border border-[#262626] p-4"
        >
          <div className="flex items-end justify-between gap-3">
            <div>
              <div className="text-[10px] font-mono uppercase tracking-[0.12em] text-[#A3A3A3] mb-1">
                {audit.isReady && !audit.hasGoal
                  ? 'Beat Napkin Guess'
                  : 'Chance of Hitting Goal'}
              </div>
              <div
                data-testid="sim-hit-rate"
                className="text-6xl font-mono font-bold tabular-nums tracking-tight text-white leading-none"
              >
                {audit.isReady ? `${hitPctRounded}%` : '--%'}
              </div>
            </div>

            <div className="text-right space-y-1.5">
              <div
                data-testid="sim-status-badge"
                className={`inline-block px-2.5 py-1 text-[10px] font-mono uppercase tracking-[0.06em] whitespace-nowrap ${
                  audit.isReady
                    ? statusBadgeClasses
                    : 'bg-black text-[#A3A3A3] border border-dashed border-[#666666] font-semibold'
                }`}
              >
                {audit.isReady ? audit.hitBadgeLabel : 'NEEDS FACTORS'}
              </div>
              <div className="text-[10px] font-mono tabular-nums text-[#A3A3A3] whitespace-nowrap">
                {!audit.isReady ? (
                  <span>{audit.readyCount} / 2 READY</span>
                ) : audit.hasGoal ? (
                  <>
                    {data.goalDirection === 'under' ? 'STAY UNDER' : 'BEAT'}{' '}
                    <span className="text-white font-semibold">
                      {formatSimValue(audit.goalValue, audit.unit)}
                    </span>
                  </>
                ) : (
                  <span>SET TARGET BELOW</span>
                )}
              </div>
            </div>
          </div>

          {/* 3-Column Stat Strip */}
          <div className="mt-3.5 pt-3 border-t border-[#262626] grid grid-cols-3 gap-2">
            <div>
              <div className="text-[9px] font-mono uppercase tracking-[0.08em] text-[#666666]">
                NAPKIN GUESS
              </div>
              <div className="mt-1 text-xs font-mono font-semibold tabular-nums text-[#A3A3A3] truncate">
                {audit.isReady
                  ? formatSimValue(audit.napkinGuess, audit.unit)
                  : '--'}
              </div>
            </div>

            <div className="border-x border-[#262626] px-2">
              <div className="text-[9px] font-mono uppercase tracking-[0.08em] text-[#A3A3A3]">
                REAL MIDDLE
              </div>
              <div
                data-testid="sim-real-middle"
                className="mt-1 text-xs font-mono font-bold tabular-nums text-white truncate"
              >
                {audit.isReady ? formatSimValue(audit.p50, audit.unit) : '--'}
              </div>
            </div>

            <div className="pl-1 text-right">
              <div className="text-[9px] font-mono uppercase tracking-[0.08em] text-[#666666]">
                SAFE BUFFER
              </div>
              <div className="mt-1 text-xs font-mono font-semibold tabular-nums text-white truncate">
                {audit.isReady
                  ? formatSimValue(audit.safeBuffer, audit.unit)
                  : '--'}
              </div>
            </div>
          </div>
        </section>

        {/* 3 & 4. Visualizations + Cold Truth OR Clean Blank Prompt */}
        {audit.isReady ? (
          <>
            <FuturesHistogramChart
              audit={audit}
              onReroll={() => setSeed((prev) => prev + 1)}
            />
            <RiskDriversChart audit={audit} />

            {/* 4. Cold Truth & "Fix #1 Risk" Card */}
            <section
              aria-label="Cold Truth and Risk Lock Analysis"
              className="bg-[#0A0A0A] border border-[#262626] p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#A3A3A3]">
                  Cold Truth
                </h2>
                <span className="text-[10px] font-mono text-[#666666] tabular-nums">
                  {topImpact
                    ? `#1 RISK: ${Math.round(topImpact.sharePct)}%`
                    : 'ALL LOCKED'}
                </span>
              </div>

              <div className="space-y-2">
                <p className="text-[13px] font-medium leading-relaxed text-white">
                  {napkinGapLine}
                </p>
                <p className="text-xs leading-relaxed text-[#A3A3A3]">
                  {driverLine}
                </p>
              </div>

              {/* Interactive TEST LOCKING #1 RISK Toggle */}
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
                  <span>TEST LOCKING #1 RISK</span>
                  {steelmanOpen ? (
                    <ChevronUp className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  )}
                </button>

                {steelmanOpen && (
                  <div className="mt-2 p-3 bg-black border border-white space-y-3">
                    {topImpact ? (
                      <>
                        <div>
                          <div className="text-[10px] font-mono uppercase tracking-[0.12em] text-[#A3A3A3]">
                            Biggest Risk Factor
                          </div>
                          <div className="mt-1 text-sm font-semibold text-white">
                            {topImpact.label}
                          </div>
                        </div>

                        <p className="text-xs leading-relaxed text-[#E5E5E5]">
                          If you nail down{' '}
                          <span className="text-white font-semibold">
                            &ldquo;{topImpact.label}&rdquo;
                          </span>{' '}
                          to its realistic middle, your odds move from{' '}
                          <span className="font-mono font-semibold text-white tabular-nums">
                            {hitPctRounded}%
                          </span>{' '}
                          to{' '}
                          <span className="font-mono font-semibold text-white tabular-nums">
                            {Math.round(topImpact.hitRateIfLocked)}%
                          </span>{' '}
                          and your uncertainty range shrinks by{' '}
                          <span className="font-mono font-semibold text-white tabular-nums">
                            {Math.round(topImpact.spreadReductionPct)}%
                          </span>
                          .
                        </p>

                        <button
                          type="button"
                          onClick={() =>
                            updateVariable(topImpact.variableId, { locked: true })
                          }
                          className="w-full min-h-[44px] px-3 inline-flex items-center justify-center gap-2 bg-white text-black text-xs font-mono font-bold uppercase tracking-[0.08em] hover:bg-[#E5E5E5] active:scale-[0.99] transition-transform"
                        >
                          <Lock className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                          LOCK THIS FACTOR
                        </button>
                      </>
                    ) : (
                      <p className="text-xs text-[#A3A3A3] leading-relaxed">
                        All factors are already locked to fixed numbers. Tap LOCKED on any factor below to restore its range.
                      </p>
                    )}
                  </div>
                )}
              </div>
            </section>
          </>
        ) : (
          <section
            data-testid="sim-empty-state"
            aria-label="Simulation waiting for factors"
            className="bg-[#0A0A0A] border border-dashed border-[#262626] p-5 text-center space-y-2"
          >
            <p className="text-xs font-mono font-semibold uppercase tracking-[0.08em] text-white">
              Enter at least 2 factors to run 5,000 futures
            </p>
            <p className="text-xs text-[#A3A3A3] leading-relaxed">
              Fill in Low, Likely, and High numbers on 2 or more factors below. Charts and risk drivers appear automatically.
            </p>
          </section>
        )}

        {/* 5. Compact Input Deck */}
        <section aria-label="Simulation Setup and Factors" className="space-y-3">
          {/* Title, Mode Selector & Goal Row */}
          <div className="bg-[#0A0A0A] border border-[#262626] p-3.5 space-y-3">
            <div>
              <label
                htmlFor="sim-title-input"
                className="block text-[10px] font-mono uppercase tracking-[0.12em] text-[#A3A3A3] mb-1.5"
              >
                Scenario to Stress-Test
              </label>
              <ClearableInput
                ref={titleInputRef}
                id="sim-title-input"
                value={data.title}
                onChange={(nextVal) => onChange({ ...data, title: nextVal })}
                placeholder="What are you stress-testing?"
                ariaLabel="Scenario to stress-test"
              />
            </div>

            {/* 4 Tap-Chip Mode Selector */}
            <div>
              <div className="text-[10px] font-mono uppercase tracking-[0.12em] text-[#A3A3A3] mb-1.5">
                How Factors Combine
              </div>
              <div
                role="radiogroup"
                aria-label="Calculation mode"
                className="grid grid-cols-4 border border-[#262626] bg-black"
              >
                {MODE_OPTIONS.map((opt) => {
                  const isActive = data.mode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={isActive}
                      onClick={() => handleModeChange(opt.id)}
                      className={`min-h-[44px] px-1 text-[10px] font-mono uppercase tracking-[0.04em] transition-colors whitespace-nowrap ${
                        isActive
                          ? 'bg-white text-black font-bold'
                          : 'text-[#A3A3A3] hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Compact Goal Row */}
            <div className="pt-2 border-t border-[#262626] space-y-2.5">
              <div className="grid grid-cols-2 gap-2 items-end">
                <div>
                  <div className="text-[10px] font-mono uppercase tracking-[0.1em] text-[#A3A3A3] mb-1">
                    Goal Target
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...data,
                        goalDirection:
                          data.goalDirection === 'under' ? 'over' : 'under',
                      })
                    }
                    className="w-full min-h-[44px] px-2.5 bg-black text-white border border-white text-[11px] font-mono font-bold uppercase tracking-[0.06em] hover:bg-[#171717] transition-colors whitespace-nowrap"
                  >
                    {data.goalDirection === 'under' ? 'STAY UNDER ≤' : 'BEAT ≥'}
                  </button>
                </div>

                <NumericField
                  id="sim-goal-value"
                  label={`Target (${data.unit || 'value'})`}
                  value={data.goalValue}
                  onCommit={(nextVal) =>
                    onChange({ ...data, goalValue: nextVal })
                  }
                />
              </div>

              {/* Compact Unit Picker Chips */}
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono uppercase tracking-[0.1em] text-[#666666] shrink-0">
                  UNIT
                </span>
                <div
                  role="radiogroup"
                  aria-label="Measurement unit"
                  className="grid grid-cols-5 flex-1 border border-[#262626] bg-black"
                >
                  {UNIT_OPTIONS.map((u) => {
                    const isActive = data.unit === u.id;
                    return (
                      <button
                        key={u.label}
                        type="button"
                        role="radio"
                        aria-checked={isActive}
                        onClick={() => onChange({ ...data, unit: u.id })}
                        className={`min-h-[36px] text-[10px] font-mono transition-colors whitespace-nowrap ${
                          isActive
                            ? 'bg-white text-black font-bold'
                            : 'text-[#A3A3A3] hover:text-white'
                        }`}
                      >
                        {u.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Factors Stack Header */}
          <div className="flex items-center justify-between gap-2 px-0.5 pt-1">
            <h2 className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#A3A3A3] whitespace-nowrap">
              Factors ({data.variables.length}/7)
            </h2>
            <span className="text-[10px] font-mono text-[#666666] whitespace-nowrap">
              LOW · LIKELY · HIGH
            </span>
          </div>

          {/* Variables Stack */}
          <div className="space-y-3">
            {data.variables.map((v, idx) => {
              const driver = audit.riskDrivers.find((d) => d.id === v.id);
              const isLocked = Boolean(v.locked);
              const isComplete = isSimVariableComplete(v);
              const hasFullRange =
                typeof v.low === 'number' &&
                typeof v.likely === 'number' &&
                typeof v.high === 'number';
              const span = hasFullRange
                ? Math.max(
                    1e-9,
                    Math.max(v.high!, v.likely!, v.low!) -
                      Math.min(v.high!, v.likely!, v.low!)
                  )
                : 1;
              const minB = hasFullRange
                ? Math.min(v.low!, v.likely!, v.high!)
                : 0;
              const likelyPosPct =
                isLocked || !hasFullRange
                  ? 50
                  : Math.max(4, Math.min(96, ((v.likely! - minB) / span) * 100));

              return (
                <article
                  key={v.id}
                  data-testid={`sim-factor-${idx}`}
                  className={`bg-[#0A0A0A] border p-3.5 transition-opacity ${
                    isLocked
                      ? 'border-dashed border-[#262626] opacity-70'
                      : 'border-[#262626]'
                  }`}
                >
                  {/* Top Control Strip */}
                  <div className="flex items-center justify-between gap-2 -mt-1">
                    <div className="flex items-center gap-2 min-w-0">
                      {data.mode === 'net' && (
                        <button
                          type="button"
                          onClick={() =>
                            updateVariable(v.id, {
                              sign: v.sign === '-' ? '+' : '-',
                            })
                          }
                          aria-label={`Toggle sign for ${v.label || `Factor ${idx + 1}`}`}
                          className={`min-h-[34px] px-2 text-[10px] font-mono font-bold uppercase tracking-[0.06em] border whitespace-nowrap ${
                            v.sign === '-'
                              ? 'bg-black text-white border-dashed border-white'
                              : 'bg-white text-black border-white'
                          }`}
                        >
                          {v.sign === '-' ? '- COST' : '+ UPSIDE'}
                        </button>
                      )}

                      {data.mode === 'ratio' && (
                        <button
                          type="button"
                          onClick={() =>
                            updateVariable(v.id, {
                              role: v.role === 'bottom' ? 'top' : 'bottom',
                            })
                          }
                          aria-label={`Toggle top or bottom role for ${v.label || `Factor ${idx + 1}`}`}
                          className={`min-h-[34px] px-2 text-[10px] font-mono font-bold uppercase tracking-[0.06em] border whitespace-nowrap ${
                            v.role === 'bottom'
                              ? 'bg-black text-white border-[#666666]'
                              : 'bg-white text-black border-white'
                          }`}
                        >
                          {v.role === 'bottom' ? 'BOTTOM (/)' : 'TOP'}
                        </button>
                      )}

                      <span className="text-[10px] font-mono tabular-nums text-[#A3A3A3] whitespace-nowrap">
                        {!isComplete
                          ? 'NEEDS NUMBERS'
                          : isLocked
                          ? 'FIXED AT LIKELY'
                          : `${Math.round(driver?.sharePct ?? 0)}% RISK`}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          updateVariable(v.id, { locked: !isLocked })
                        }
                        aria-pressed={isLocked}
                        aria-label={
                          isLocked
                            ? `Unlock range for ${v.label || `Factor ${idx + 1}`}`
                            : `Lock ${v.label || `Factor ${idx + 1}`} to realistic middle`
                        }
                        className={`min-h-[44px] px-2.5 inline-flex items-center gap-1 text-[10px] font-mono font-semibold uppercase tracking-[0.06em] border transition-colors whitespace-nowrap ${
                          isLocked
                            ? 'bg-white text-black border-white'
                            : 'bg-black text-[#A3A3A3] border-[#262626] hover:text-white hover:border-white'
                        }`}
                      >
                        {isLocked ? (
                          <>
                            <Lock className="w-3 h-3" strokeWidth={2} aria-hidden="true" />
                            LOCKED
                          </>
                        ) : (
                          <>
                            <Unlock className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                            RANGE
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => removeVariable(v.id)}
                        disabled={data.variables.length <= 2}
                        aria-label={`Delete factor ${v.label || `Factor ${idx + 1}`}`}
                        className="min-h-[44px] min-w-[44px] -mr-2 inline-flex items-center justify-center text-[#666666] hover:text-white disabled:opacity-25 disabled:cursor-not-allowed transition-colors"
                      >
                        <X className="w-4 h-4" strokeWidth={1.75} />
                      </button>
                    </div>
                  </div>

                  {/* Full-width Editable Factor Name */}
                  <ClearableInput
                    ref={(el) => {
                      factorInputRefs.current[v.id] = el as HTMLInputElement | null;
                    }}
                    value={v.label}
                    onChange={(nextVal) =>
                      updateVariable(v.id, { label: nextVal })
                    }
                    ariaLabel={`Factor ${idx + 1} name`}
                    placeholder={`Factor ${idx + 1}`}
                    wrapperClassName="mt-1.5"
                  />

                  {/* 3-Column LOW / LIKELY / HIGH Inputs */}
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    <NumericField
                      id={`sim-low-${v.id}`}
                      label="LOW"
                      value={v.low}
                      disabled={isLocked}
                      onCommit={(nextVal) =>
                        updateVariableAndOrder(v.id, 'low', nextVal)
                      }
                    />
                    <NumericField
                      id={`sim-likely-${v.id}`}
                      label="LIKELY"
                      value={v.likely}
                      onCommit={(nextVal) =>
                        updateVariableAndOrder(v.id, 'likely', nextVal)
                      }
                    />
                    <NumericField
                      id={`sim-high-${v.id}`}
                      label="HIGH"
                      value={v.high}
                      disabled={isLocked}
                      onCommit={(nextVal) =>
                        updateVariableAndOrder(v.id, 'high', nextVal)
                      }
                    />
                  </div>

                  {/* Tiny Visual Skew Indicator Bar */}
                  <div className="mt-2.5 flex items-center gap-2" aria-hidden="true">
                    <span className="w-1.5 h-1.5 bg-[#666666] shrink-0" />
                    <div className="relative flex-1 h-[3px] bg-[#262626]">
                      {!isLocked && hasFullRange && (
                        <div
                          className="absolute inset-y-0 left-0 bg-[#666666]"
                          style={{ width: `${likelyPosPct}%` }}
                        />
                      )}
                      {isComplete && (
                        <span
                          className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 ${
                            isLocked
                              ? 'bg-black border border-white'
                              : 'bg-white border border-black'
                          }`}
                          style={{ left: `${likelyPosPct}%` }}
                        />
                      )}
                    </div>
                    <span className="w-1.5 h-1.5 border border-[#666666] shrink-0" />
                  </div>
                </article>
              );
            })}
          </div>

          {/* Bottom Action Row */}
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={addVariable}
              disabled={data.variables.length >= 7}
              className="min-h-[48px] px-3 inline-flex items-center justify-center gap-1.5 bg-black text-white border border-white text-xs font-mono font-bold uppercase tracking-[0.08em] hover:bg-[#171717] disabled:opacity-35 disabled:cursor-not-allowed active:scale-[0.98] transition-transform whitespace-nowrap"
            >
              <Plus className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
              ADD FACTOR
            </button>

            <button
              type="button"
              onClick={handleSave}
              className="min-h-[48px] px-3 inline-flex items-center justify-center gap-1.5 bg-white text-black border border-white text-xs font-mono font-bold uppercase tracking-[0.08em] hover:bg-[#E5E5E5] active:scale-[0.98] transition-transform whitespace-nowrap"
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
