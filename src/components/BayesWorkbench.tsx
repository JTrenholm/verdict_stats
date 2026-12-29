import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Plus,
  Save,
  SlidersHorizontal,
  X,
  Check,
  ShieldAlert,
} from 'lucide-react';
import type { BayesCaseData, BayesEvidence } from '../types';
import {
  buildColdTruthLines,
  runBayesAudit,
  type BayesAuditResult,
} from '../utils/bayesMath';
import { BAYES_PRESETS, cloneBayesData } from '../data/bayesPresets';
import VerdictBrandButton from './VerdictBrandButton';
import NumericSlider from './NumericSlider';
import ClearableInput from './ClearableInput';

interface BayesWorkbenchProps {
  data: BayesCaseData;
  activeCaseId: string | null;
  activePresetId: string | null;
  newFocusTrigger?: number;
  onChange: (next: BayesCaseData) => void;
  onSelectPreset: (presetId: string, nextData: BayesCaseData) => void;
  onNew: () => void;
  onSaveToCases: (audit: BayesAuditResult) => void;
  onOpenFastCall: () => void;
}

function PosteriorWaterfallChart({ audit }: { audit: BayesAuditResult }) {
  const width = 360;
  const height = 194;
  const padLeft = 36;
  const padRight = 24;
  const padTop = 26;
  const padBottom = 30;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const points = [
    {
      key: 'P0',
      shortLabel: 'START',
      prob: audit.prior,
      kind: 'prior' as const,
    },
    ...audit.steps.map((step) => ({
      key: step.id,
      shortLabel: `E${step.stepIndex}`,
      prob: step.probAfter,
      kind: step.status,
    })),
  ];

  const getX = (index: number) => {
    if (points.length === 1) return padLeft + plotW / 2;
    return padLeft + (index / (points.length - 1)) * plotW;
  };

  const getY = (prob: number) => padTop + (1 - prob) * plotH;

  const thresholdY = getY(audit.threshold);
  const thresholdPct = Math.round(audit.threshold * 100);
  const finalPct = Math.round(audit.finalProb * 100);

  return (
    <section
      aria-label="Odds Step-by-Step Chart"
      className="bg-[#0A0A0A] border border-[#262626] p-3.5"
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <h2 className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#A3A3A3]">
          How Each Clue Shifts Odds
        </h2>
        <div className="flex items-center gap-2.5 text-[10px] font-mono text-[#A3A3A3]">
          <span className="inline-flex items-center gap-1">
            <span
              className="inline-block w-2 h-2 rounded-full bg-white"
              aria-hidden="true"
            />
            SUP
          </span>
          <span className="inline-flex items-center gap-1">
            <span
              className="inline-block w-2 h-2 rounded-full bg-black border-[1.5px] border-white"
              aria-hidden="true"
            />
            WKN
          </span>
          <span className="inline-flex items-center gap-1">
            <span
              className="inline-block w-1.5 h-1.5 bg-[#666666] border border-[#A3A3A3]"
              aria-hidden="true"
            />
            NOISE
          </span>
        </div>
      </div>

      <svg
        width="100%"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`Odds progression from ${Math.round(
          audit.prior * 100
        )}% starting gut feeling to ${finalPct}% final across ${audit.steps.length} active clues with ${thresholdPct}% act-above line.`}
        className="block overflow-visible select-none"
      >
        <defs>
          <pattern
            id="verdict-action-hatch"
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
              strokeOpacity="0.06"
              strokeWidth="1"
            />
          </pattern>
        </defs>

        {/* Action Zone subtle diagonal hatching above threshold */}
        <rect
          x={padLeft}
          y={padTop}
          width={plotW}
          height={Math.max(0, thresholdY - padTop)}
          fill="url(#verdict-action-hatch)"
        />

        {/* Horizontal guide lines at 0%, 50%, 100% */}
        {[1, 0.5, 0].map((level) => {
          const y = getY(level);
          return (
            <g key={level}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="#262626"
                strokeWidth="1"
              />
              <text
                x={padLeft - 6}
                y={y + 3.5}
                textAnchor="end"
                fill="#666666"
                fontSize="9.5"
                fontFamily="JetBrains Mono, monospace"
              >
                {Math.round(level * 100)}%
              </text>
            </g>
          );
        })}

        {/* Action threshold dashed line + solid #000000 pill pinned to right edge */}
        <line
          x1={padLeft}
          y1={thresholdY}
          x2={width - padRight}
          y2={thresholdY}
          stroke="#FFFFFF"
          strokeOpacity="0.8"
          strokeWidth="1.25"
          strokeDasharray="4 4"
        />
        {(() => {
          const pillW = 50;
          const pillH = 15;
          const pillX = width - padRight - pillW;
          const pillY =
            thresholdY < padTop + 18 ? thresholdY + 3 : thresholdY - pillH - 2;
          return (
            <g>
              <rect
                x={pillX}
                y={pillY}
                width={pillW}
                height={pillH}
                fill="#000000"
                stroke="#525252"
                strokeWidth="0.9"
              />
              <text
                x={pillX + pillW / 2}
                y={pillY + 10.5}
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="8.5"
                fontWeight="700"
                fontFamily="JetBrains Mono, monospace"
              >
                ACT {thresholdPct}%
              </text>
            </g>
          );
        })()}

        {/* Sequential connecting segments */}
        {points.slice(1).map((pt, idx) => {
          const prev = points[idx];
          const x1 = getX(idx);
          const y1 = getY(prev.prob);
          const x2 = getX(idx + 1);
          const y2 = getY(pt.prob);
          const isNoise = pt.kind === 'noise';
          return (
            <line
              key={`seg-${pt.key}`}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={isNoise ? '#666666' : '#FFFFFF'}
              strokeWidth={isNoise ? '1.25' : '1.75'}
              strokeDasharray={isNoise ? '3 3' : undefined}
            />
          );
        })}

        {/* Nodes + direct percentage readouts + X-axis labels */}
        {points.map((pt, idx) => {
          const cx = getX(idx);
          const cy = getY(pt.prob);
          const pct = Math.round(pt.prob * 100);
          const isLast = idx === points.length - 1;
          const actPillTop =
            thresholdY < padTop + 18 ? thresholdY + 3 : thresholdY - 17;
          const actPillBot = actPillTop + 15;
          const nearRightPill = cx > width - padRight - 62;
          const aboveY = cy - 11;
          const belowY = cy + 18;
          const aboveHitsTop = aboveY < padTop - 4;
          const belowHitsBottom = belowY > padTop + plotH - 2;
          const aboveHitsThreshold =
            Math.abs(aboveY - thresholdY) < 13 ||
            (nearRightPill && aboveY >= actPillTop - 4 && aboveY <= actPillBot + 10);
          const placeBelow =
            !belowHitsBottom && (aboveHitsTop || pt.prob > 0.82 || aboveHitsThreshold);
          const labelY = placeBelow ? belowY : Math.max(12, aboveY);

          return (
            <g key={`node-${pt.key}`}>
              {/* Subtle vertical tick to x-axis */}
              <line
                x1={cx}
                y1={padTop + plotH}
                x2={cx}
                y2={padTop + plotH + 4}
                stroke="#262626"
                strokeWidth="1"
              />

              {/* X-axis tick label */}
              <text
                x={cx}
                y={height - 8}
                textAnchor="middle"
                fill={isLast ? '#FFFFFF' : '#A3A3A3'}
                fontSize="9.5"
                fontWeight={isLast ? '700' : '500'}
                fontFamily="JetBrains Mono, monospace"
              >
                {pt.shortLabel}
              </text>

              {/* Node glyph differentiated strictly without color */}
              {pt.kind === 'prior' && (
                <rect
                  x={cx - 4}
                  y={cy - 4}
                  width="8"
                  height="8"
                  transform={`rotate(45 ${cx} ${cy})`}
                  fill="#0A0A0A"
                  stroke="#A3A3A3"
                  strokeWidth="1.5"
                />
              )}

              {pt.kind === 'for' && (
                <circle
                  cx={cx}
                  cy={cy}
                  r="5.5"
                  fill="#FFFFFF"
                  stroke="#0A0A0A"
                  strokeWidth="1.5"
                />
              )}

              {pt.kind === 'against' && (
                <circle
                  cx={cx}
                  cy={cy}
                  r="5.5"
                  fill="#000000"
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />
              )}

              {pt.kind === 'noise' && (
                <rect
                  x={cx - 3.5}
                  y={cy - 3.5}
                  width="7"
                  height="7"
                  fill="#525252"
                  stroke="#A3A3A3"
                  strokeWidth="1"
                />
              )}

              {/* Direct numeric value label with crisp dark halo */}
              <text
                x={cx}
                y={labelY}
                textAnchor="middle"
                fill={pt.kind === 'noise' ? '#A3A3A3' : '#FFFFFF'}
                stroke="#0A0A0A"
                strokeWidth="4"
                strokeLinejoin="round"
                paintOrder="stroke"
                fontSize={isLast ? '10.5' : '9.5'}
                fontWeight={isLast ? '700' : '500'}
                fontFamily="JetBrains Mono, monospace"
              >
                {pct}%
              </text>
            </g>
          );
        })}
      </svg>
    </section>
  );
}

function RealityFrequencyGrid({ finalProb }: { finalProb: number }) {
  const filledCount = Math.round(finalProb * 100);
  const falseCount = 100 - filledCount;
  const cols = 10;
  const cell = 14;
  const gap = 3;
  const gridSize = cols * cell + (cols - 1) * gap; // 167
  const pad = 2;
  const svgDim = gridSize + pad * 2; // 171

  return (
    <section
      aria-label="100-Reality Frequency Grid"
      className="bg-[#0A0A0A] border border-[#262626] p-3.5"
    >
      <div className="flex items-center justify-between gap-2 mb-3">
        <h2 className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#A3A3A3]">
          100-Reality Frequency Grid
        </h2>
        <span className="text-[11px] font-mono tabular-nums text-white">
          {filledCount} / 100
        </span>
      </div>

      <div className="flex items-center gap-4">
        <div className="w-[152px] shrink-0">
          <svg
            width="100%"
            viewBox={`0 0 ${svgDim} ${svgDim}`}
            role="img"
            aria-label={`10 by 10 grid with ${filledCount} solid white squares representing true outcomes and ${falseCount} outlined squares representing false outcomes.`}
            className="block"
          >
            {Array.from({ length: 100 }, (_, index) => {
              const row = Math.floor(index / cols);
              const col = index % cols;
              const x = pad + col * (cell + gap);
              const y = pad + row * (cell + gap);
              const isFilled = index < filledCount;
              return (
                <rect
                  key={index}
                  x={x}
                  y={y}
                  width={cell}
                  height={cell}
                  rx="1"
                  fill={isFilled ? '#FFFFFF' : '#000000'}
                  stroke={isFilled ? '#FFFFFF' : '#262626'}
                  strokeWidth="1"
                />
              );
            })}
          </svg>
        </div>

        <div className="flex-1 min-w-0 space-y-3">
          <div className="border-b border-[#262626] pb-2.5">
            <div className="flex items-center gap-2 text-[11px] font-mono text-[#A3A3A3]">
              <span
                className="inline-block w-2.5 h-2.5 bg-white shrink-0"
                aria-hidden="true"
              />
              <span>TRUE WORLDS</span>
            </div>
            <div className="mt-1 text-2xl font-mono font-bold tabular-nums text-white leading-none">
              {filledCount}
            </div>
          </div>

          <div>
            <div className="flex items-center gap-2 text-[11px] font-mono text-[#A3A3A3]">
              <span
                className="inline-block w-2.5 h-2.5 bg-black border border-[#666666] shrink-0"
                aria-hidden="true"
              />
              <span>FALSE WORLDS</span>
            </div>
            <div className="mt-1 text-2xl font-mono font-bold tabular-nums text-[#A3A3A3] leading-none">
              {falseCount}
            </div>
          </div>
        </div>
      </div>

      <p className="mt-3 pt-2.5 border-t border-[#262626] text-[11px] font-mono tabular-nums tracking-tight text-[#A3A3A3]">
        IN 100 IDENTICAL SITUATIONS, THIS IS TRUE ~
        <span className="text-white font-semibold">{filledCount}</span> TIMES.
      </p>
    </section>
  );
}

export default function BayesWorkbench({
  data,
  activeCaseId,
  activePresetId,
  newFocusTrigger = 0,
  onChange,
  onSelectPreset,
  onNew,
  onSaveToCases,
  onOpenFastCall,
}: BayesWorkbenchProps) {
  const [presetsOpen, setPresetsOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [steelmanOpen, setSteelmanOpen] = useState(false);
  const [baseRatesOpen, setBaseRatesOpen] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const [pendingFocusClueId, setPendingFocusClueId] = useState<string | null>(
    null
  );

  const hypothesisRef = useRef<HTMLTextAreaElement | null>(null);
  const clueInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  useEffect(() => {
    if (newFocusTrigger > 0) {
      setPresetsOpen(false);
      setGuideOpen(false);
      window.requestAnimationFrame(() => {
        hypothesisRef.current?.focus();
      });
    }
  }, [newFocusTrigger]);

  useEffect(() => {
    if (!pendingFocusClueId) return;
    const target = clueInputRefs.current[pendingFocusClueId];
    if (target) {
      target.focus();
      setPendingFocusClueId(null);
    }
  }, [pendingFocusClueId, data.evidence]);

  const audit = useMemo(() => runBayesAudit(data), [data]);
  const { noiseWarning, actionGuidance } = useMemo(
    () => buildColdTruthLines(audit),
    [audit]
  );

  const priorPct = Math.round(audit.prior * 100);
  const finalPct = Math.round(audit.finalProb * 100);
  const deltaPct = finalPct - priorPct;
  const deltaFormatted = `${deltaPct > 0 ? '+' : ''}${deltaPct}%`;
  const thresholdPct = Math.round(audit.threshold * 100);
  const isBlankDraft = activePresetId === null && data.hypothesis.trim() === '';

  const updateEvidence = (
    id: string,
    patch: Partial<Omit<BayesEvidence, 'id'>>
  ) => {
    onChange({
      ...data,
      evidence: data.evidence.map((ev) =>
        ev.id === id ? { ...ev, ...patch } : ev
      ),
    });
  };

  const removeEvidence = (id: string) => {
    onChange({
      ...data,
      evidence: data.evidence.filter((ev) => ev.id !== id),
    });
  };

  const addClue = () => {
    const newId = `clue-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    onChange({
      ...data,
      evidence: [
        ...data.evidence,
        {
          id: newId,
          label: '',
          pGivenTrue: 0.5,
          pGivenFalse: 0.5,
          muted: false,
        },
      ],
    });
    setPendingFocusClueId(newId);
  };

  const handleSave = () => {
    onSaveToCases(audit);
    setSavedFlash(true);
    window.setTimeout(() => {
      setSavedFlash(false);
    }, 2000);
  };

  const loadBearing = audit.loadBearing;
  const loadBearingName = loadBearing
    ? loadBearing.step.label.trim() || `Clue ${loadBearing.step.stepIndex}`
    : '';
  const withoutPct = loadBearing
    ? Math.round(loadBearing.probWithoutLoadBearer * 100)
    : finalPct;
  const shiftVerb =
    withoutPct < finalPct
      ? 'collapse'
      : withoutPct > finalPct
      ? 'jump'
      : 'stay';

  return (
    <div className="flex flex-col">
      {/* 1. Top Header Bar */}
      <header className="flex items-center justify-between gap-1.5 px-3.5 py-2.5 border-b border-[#262626] bg-black">
        <div className="min-w-0">
          <h1 className="leading-none">
            <VerdictBrandButton
              moduleLabel="BAYES"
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
              setPresetsOpen(false);
              setGuideOpen(false);
              window.requestAnimationFrame(() => {
                hypothesisRef.current?.focus();
              });
            }}
            aria-label="Start a blank hunch audit"
            className="min-h-[44px] px-2.5 inline-flex items-center gap-1 text-[11px] font-mono font-bold tracking-[0.06em] uppercase bg-white text-black border border-white hover:bg-[#E5E5E5] transition-colors whitespace-nowrap"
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
            aria-label="How clues and noise work"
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
          aria-label="Quick guide to clues and noise"
          className="px-4 py-3 border-b border-[#262626] bg-[#0A0A0A] space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono uppercase tracking-[0.12em] text-white font-semibold">
              How Slider 2 Catches Noise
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
              <span className="text-white font-semibold">Example:</span> Walked past without saying hi -&gt; Expected if mad: <span className="font-mono text-white">80%</span>.
            </p>
            <p>
              Happens anyway (distracted / headphones): <span className="font-mono text-white">65%</span>. Result: <span className="font-mono text-white">NOISE</span>.
            </p>
            <p className="text-[#A3A3A3]">
              A real clue only counts when those two numbers are far apart.
            </p>
          </div>
        </div>
      )}

      {/* Inline Presets Drawer */}
      {presetsOpen && (
        <div
          role="region"
          aria-label="Starter presets"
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
            {BAYES_PRESETS.map((preset) => {
              const isSelected = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    onSelectPreset(preset.id, cloneBayesData(preset.data));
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

      {/* Main Vertical Stack */}
      <div className="px-4 pt-4 space-y-4">
        {/* 2. Hero Result Strip */}
        <section
          aria-label="Updated Belief Odds Result"
          className="bg-[#0A0A0A] border border-[#262626] p-4"
        >
          <div className="flex flex-wrap items-end justify-between gap-2.5">
            <div>
              <div className="text-[10px] font-mono uppercase tracking-[0.12em] text-[#A3A3A3] mb-1">
                Updated Belief Odds
              </div>
              <div
                data-testid="hero-final-prob"
                className="text-6xl font-mono font-bold tabular-nums tracking-tight text-white leading-none"
              >
                {finalPct}%
              </div>
            </div>

            <div className="text-right">
              <div
                data-testid="hero-status-badge"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[10px] font-mono font-semibold uppercase tracking-[0.06em] whitespace-nowrap ${
                  audit.isAboveThreshold
                    ? 'bg-white text-black border border-white'
                    : 'bg-black text-white border border-dashed border-[#666666]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`inline-block w-2 h-2 ${
                    audit.isAboveThreshold
                      ? 'bg-black'
                      : 'bg-black border border-white'
                  }`}
                />
                {audit.isAboveThreshold
                  ? `ABOVE ${thresholdPct}% ACTION LINE`
                  : `BELOW ${thresholdPct}% ACTION LINE`}
              </div>
            </div>
          </div>

          <div className="mt-3 pt-2.5 border-t border-[#262626] flex items-center justify-between gap-2 text-xs font-mono tabular-nums">
            <span className="text-[#A3A3A3]">
              STARTED AT <span className="text-white">{priorPct}%</span> -&gt; NOW{' '}
              <span className="text-white font-semibold">{finalPct}%</span>{' '}
              <span className="text-[#A3A3A3]">(Δ {deltaFormatted})</span>
            </span>
            <span className="text-[10px] text-[#666666] whitespace-nowrap">
              {audit.activeCount} ACTIVE
              {audit.mutedCount > 0 ? ` · ${audit.mutedCount} MUTED` : ''}
            </span>
          </div>
        </section>

        {/* 3. Live Pure-SVG Visualizations */}
        <PosteriorWaterfallChart audit={audit} />
        <RealityFrequencyGrid finalProb={audit.finalProb} />

        {/* 4. Verdict & Steelman Card */}
        <section
          aria-label="Cold Truth Verdict and Steelman Analysis"
          className="bg-[#0A0A0A] border border-[#262626] p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#A3A3A3]">
              Cold Truth
            </h2>
            <span className="text-[10px] font-mono tabular-nums text-[#666666]">
              {audit.noiseCount > 0
                ? `${audit.noiseCount} NOISE TRAP${audit.noiseCount > 1 ? 'S' : ''}`
                : 'SIGNAL CLEAN'}
            </span>
          </div>

          <div className="space-y-2.5 text-[13px] leading-relaxed text-white">
            {noiseWarning && (
              <div className="flex items-start gap-2.5 p-2.5 bg-black border border-dashed border-[#666666]">
                <ShieldAlert
                  className="w-4 h-4 text-white shrink-0 mt-0.5"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <p className="text-xs leading-relaxed text-[#E5E5E5]">
                  {noiseWarning}
                </p>
              </div>
            )}
            <p className="text-[13px] leading-relaxed text-white font-medium">
              {actionGuidance}
            </p>
          </div>

          {/* Interactive STEELMAN / FLIP Toggle */}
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
              <span>STEELMAN / FLIP</span>
              {steelmanOpen ? (
                <ChevronUp className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <ChevronDown className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>

            {steelmanOpen && (
              <div className="mt-2 p-3 bg-black border border-white space-y-3">
                {loadBearing ? (
                  <>
                    <div>
                      <div className="text-[10px] font-mono uppercase tracking-[0.12em] text-[#A3A3A3]">
                        Single Biggest Driver
                      </div>
                      <div className="mt-1 text-sm font-semibold text-white">
                        {loadBearingName}
                      </div>
                      <div className="mt-1 text-[11px] font-mono tabular-nums text-[#A3A3A3]">
                        E{loadBearing.step.stepIndex} · {loadBearing.step.badgeLabel}
                      </div>
                    </div>

                    <p className="text-xs leading-relaxed text-[#E5E5E5]">
                      If <span className="text-white font-semibold">"{loadBearingName}"</span> is
                      wrong, odds {shiftVerb} from{' '}
                      <span className="font-mono font-semibold text-white tabular-nums">
                        {finalPct}%
                      </span>{' '}
                      to{' '}
                      <span className="font-mono font-semibold text-white tabular-nums">
                        {withoutPct}%
                      </span>
                      {loadBearing.flipsDecision
                        ? ` — flipping your decision across the ${thresholdPct}% line.`
                        : '.'}
                    </p>

                    <button
                      type="button"
                      onClick={() =>
                        updateEvidence(loadBearing.step.id, { muted: true })
                      }
                      className="w-full min-h-[44px] px-3 inline-flex items-center justify-center gap-2 bg-white text-black text-xs font-mono font-bold uppercase tracking-[0.08em] hover:bg-[#E5E5E5] active:scale-[0.99] transition-transform"
                    >
                      <EyeOff className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                      MUTE THIS CLUE
                    </button>
                  </>
                ) : (
                  <p className="text-xs text-[#A3A3A3] leading-relaxed">
                    No active clues to stress-test. Unmute or add a clue below to identify what is carrying your conclusion.
                  </p>
                )}
              </div>
            )}
          </div>
        </section>

        {/* 5. Compact Input Deck */}
        <section aria-label="Belief and Clue Inputs" className="space-y-3">
          {/* Hypothesis Field */}
          <div className="bg-[#0A0A0A] border border-[#262626] p-3.5">
            <label
              htmlFor="bayes-hypothesis-input"
              className="block text-[10px] font-mono uppercase tracking-[0.12em] text-[#A3A3A3] mb-2"
            >
              Hunch or Belief to Test
            </label>
            <ClearableInput
              ref={hypothesisRef}
              id="bayes-hypothesis-input"
              multiline
              rows={2}
              value={data.hypothesis}
              onChange={(nextVal) => onChange({ ...data, hypothesis: nextVal })}
              placeholder="What's your hunch?"
              ariaLabel="Hunch or Belief to Test"
            />

            {/* Collapsible Starting Gut Feeling & Act Above */}
            <button
              type="button"
              onClick={() => setBaseRatesOpen((prev) => !prev)}
              aria-expanded={baseRatesOpen}
              className="mt-2.5 w-full min-h-[44px] px-2.5 flex items-center justify-between gap-2 bg-black border border-[#262626] hover:border-white transition-colors"
            >
              <span className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.04em] text-[#A3A3A3] min-w-0">
                <SlidersHorizontal className="w-3.5 h-3.5 text-white shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>Gut Feeling &amp; Act Above</span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-mono tabular-nums text-white shrink-0 whitespace-nowrap">
                {priorPct}% / {thresholdPct}%
                {baseRatesOpen ? (
                  <ChevronUp className="w-4 h-4 text-[#A3A3A3]" strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-[#A3A3A3]" strokeWidth={1.75} aria-hidden="true" />
                )}
              </span>
            </button>

            {baseRatesOpen && (
              <div className="mt-2.5 pt-3 border-t border-[#262626] space-y-4">
                <NumericSlider
                  id="bayes-prior-slider"
                  label="Starting Gut Feeling"
                  caption="Before today's clues, how likely did this feel?"
                  value={priorPct}
                  min={1}
                  max={99}
                  step={1}
                  unit="%"
                  clearOnFocusIfUntouched={isBlankDraft && priorPct === 50}
                  inputAriaLabel="Starting Gut Feeling percentage"
                  onChange={(nextPct) =>
                    onChange({ ...data, prior: nextPct / 100 })
                  }
                />

                <NumericSlider
                  id="bayes-threshold-slider"
                  label="Act Above"
                  caption="How sure do you need to be before making a move?"
                  value={thresholdPct}
                  min={10}
                  max={95}
                  step={1}
                  unit="%"
                  clearOnFocusIfUntouched={isBlankDraft && thresholdPct === 70}
                  inputAriaLabel="Act Above percentage"
                  onChange={(nextPct) =>
                    onChange({ ...data, threshold: nextPct / 100 })
                  }
                />
              </div>
            )}
          </div>

          {/* Clues / Observations Header */}
          <div className="flex items-center justify-between gap-2 px-0.5 pt-1">
            <h2 className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#A3A3A3] whitespace-nowrap">
              Clues ({data.evidence.length})
            </h2>
            <span className="text-[10px] font-mono text-[#666666] whitespace-nowrap">
              EYE = MUTE CLUE
            </span>
          </div>

          {/* Clues Stack */}
          <div className="space-y-3">
            {data.evidence.length === 0 ? (
              <div className="bg-[#0A0A0A] border border-dashed border-[#262626] p-5 text-center">
                <p className="text-xs text-[#A3A3A3]">
                  No clues added yet. Add an observation to test how it shifts your starting gut feeling.
                </p>
              </div>
            ) : (
              data.evidence.map((ev, idx) => {
                const m = audit.allEvidenceMetrics[ev.id];
                const stepMatch = audit.steps.find((s) => s.id === ev.id);
                const truePct = Math.round(ev.pGivenTrue * 100);
                const falsePct = Math.round(ev.pGivenFalse * 100);
                const clueTitle = ev.label.trim() || `Clue ${idx + 1}`;

                const badgeClasses =
                  ev.muted
                    ? 'bg-black text-[#666666] border border-dashed border-[#262626]'
                    : m.status === 'for'
                    ? 'bg-white text-black border border-white'
                    : m.status === 'against'
                    ? 'bg-black text-white border border-white'
                    : 'bg-black text-[#A3A3A3] border border-dashed border-[#666666]';

                return (
                  <article
                    key={ev.id}
                    data-testid={`clue-card-${idx}`}
                    className={`bg-[#0A0A0A] border p-3.5 transition-opacity ${
                      ev.muted
                        ? 'border-dashed border-[#262626] opacity-55'
                        : 'border-[#262626]'
                    }`}
                  >
                    {/* Clue Meta + Action Row */}
                    <div className="flex items-start justify-between gap-2 -mt-1">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0 pt-2">
                        <span className="text-[11px] font-mono font-bold text-[#A3A3A3] tabular-nums shrink-0">
                          {ev.muted ? 'OFF' : `E${stepMatch?.stepIndex ?? idx + 1}`}
                        </span>
                        <span
                          className={`inline-block px-2 py-0.5 text-[10px] font-mono font-semibold uppercase tracking-[0.06em] whitespace-nowrap ${badgeClasses}`}
                        >
                          {ev.muted ? `MUTED · ${m.shortBadgeLabel}` : m.badgeLabel}
                        </span>
                        {!ev.muted && stepMatch && (
                          <span className="text-[10px] font-mono tabular-nums text-[#A3A3A3] whitespace-nowrap">
                            {Math.round(stepMatch.probBefore * 100)}% -&gt;{' '}
                            <span className="text-white">
                              {Math.round(stepMatch.probAfter * 100)}%
                            </span>
                          </span>
                        )}
                      </div>

                      <div className="flex items-center shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            updateEvidence(ev.id, { muted: !ev.muted })
                          }
                          aria-label={
                            ev.muted
                              ? `Unmute clue ${clueTitle}`
                              : `Mute clue ${clueTitle}`
                          }
                          aria-pressed={ev.muted}
                          className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-[#A3A3A3] hover:text-white transition-colors"
                        >
                          {ev.muted ? (
                            <EyeOff className="w-4 h-4" strokeWidth={1.75} />
                          ) : (
                            <Eye className="w-4 h-4 text-white" strokeWidth={1.75} />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => removeEvidence(ev.id)}
                          aria-label={`Delete clue ${clueTitle}`}
                          className="min-h-[44px] min-w-[44px] -mr-2 inline-flex items-center justify-center text-[#666666] hover:text-white transition-colors"
                        >
                          <X className="w-4 h-4" strokeWidth={1.75} />
                        </button>
                      </div>
                    </div>

                    {/* Full-Width Clue Description Input */}
                    <ClearableInput
                      ref={(node) => {
                        clueInputRefs.current[ev.id] =
                          node as HTMLInputElement | null;
                      }}
                      value={ev.label}
                      onChange={(nextLabel) =>
                        updateEvidence(ev.id, { label: nextLabel })
                      }
                      ariaLabel={`Clue ${idx + 1} description`}
                      placeholder={
                        idx === 0
                          ? 'First clue or observation...'
                          : `Describe clue ${idx + 1}...`
                      }
                      wrapperClassName="mt-1"
                    />

                    {/* Two Thumb-Friendly Tap-to-Type Sliders */}
                    <div className="mt-3 pt-2.5 border-t border-[#262626] space-y-2.5">
                      <NumericSlider
                        id={`clue-true-${ev.id}`}
                        label="Expected if TRUE"
                        caption="If your hunch is right, how often does this happen?"
                        value={truePct}
                        min={2}
                        max={98}
                        step={1}
                        unit="%"
                        disabled={ev.muted}
                        clearOnFocusIfUntouched={
                          ev.label.trim() === '' && truePct === 50
                        }
                        inputAriaLabel={`Clue ${idx + 1} Expected if TRUE percentage`}
                        onChange={(nextPct) =>
                          updateEvidence(ev.id, { pGivenTrue: nextPct / 100 })
                        }
                      />

                      <NumericSlider
                        id={`clue-false-${ev.id}`}
                        label="Happens ANYWAY"
                        caption="Even if your hunch is totally wrong."
                        value={falsePct}
                        min={2}
                        max={98}
                        step={1}
                        unit="%"
                        disabled={ev.muted}
                        clearOnFocusIfUntouched={
                          ev.label.trim() === '' && falsePct === 50
                        }
                        inputAriaLabel={`Clue ${idx + 1} Happens ANYWAY percentage`}
                        onChange={(nextPct) =>
                          updateEvidence(ev.id, { pGivenFalse: nextPct / 100 })
                        }
                      />
                    </div>
                  </article>
                );
              })
            )}
          </div>

          {/* Primary Bottom Action Deck */}
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={addClue}
              className="min-h-[48px] px-3 inline-flex items-center justify-center gap-1.5 bg-black text-white border border-white text-xs font-mono font-bold uppercase tracking-[0.08em] hover:bg-[#171717] active:scale-[0.98] transition-transform whitespace-nowrap"
            >
              <Plus className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
              ADD CLUE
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
