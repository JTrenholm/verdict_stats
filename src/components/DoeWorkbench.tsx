import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Dices,
  Minus,
  Plus,
  Save,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type {
  DoeCaseData,
  DoeMode,
  DoeTotalTrials,
  DoeTrial,
} from '../types';
import {
  analyzeDoe,
  formatDoeDelta,
  formatDoeMetric,
  generateFairSchedule,
  type DoeAnalysisResult,
} from '../utils/doeMath';
import { DOE_PRESETS, cloneDoeData } from '../data/doePresets';
import VerdictBrandButton from './VerdictBrandButton';
import ClearableInput from './ClearableInput';

interface DoeWorkbenchProps {
  data: DoeCaseData;
  activeCaseId: string | null;
  activePresetId: string | null;
  newFocusTrigger?: number;
  onChange: (next: DoeCaseData) => void;
  onSelectPreset: (presetId: string, nextData: DoeCaseData) => void;
  onNew: () => void;
  onSaveToCases: (analysis: DoeAnalysisResult) => void;
  onOpenFastCall: () => void;
}

function truncateAxisLabel(text: string, maxChars = 16): string {
  const clean = text.trim();
  if (clean.length <= maxChars) return clean;
  return `${clean.slice(0, maxChars - 1)}…`;
}

function formatInputScore(score: number | null): string {
  if (score === null || !Number.isFinite(score)) return '';
  const rounded = Math.round(score * 100) / 100;
  return String(rounded);
}

function TrialScoreRow({
  trial,
  mode,
  isNextUnlogged,
  metricUnit,
  inputRef,
  onCommitScore,
  onEnterNext,
}: {
  trial: DoeTrial;
  mode: DoeMode;
  isNextUnlogged: boolean;
  metricUnit: string;
  inputRef: (el: HTMLInputElement | null) => void;
  onCommitScore: (index: number, nextScore: number | null) => void;
  onEnterNext: (currentIndex: number, committedScore: number | null) => void;
}) {
  const [draft, setDraft] = useState(() => formatInputScore(trial.score));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(formatInputScore(trial.score));
    }
  }, [trial.score, focused]);

  const commitDraft = (raw: string): number | null => {
    const cleaned = raw.replace(/,/g, '').trim();
    if (cleaned === '') {
      setDraft('');
      if (trial.score !== null) {
        onCommitScore(trial.index, null);
      }
      return null;
    }
    const parsed = Number(cleaned);
    if (!Number.isFinite(parsed)) {
      setDraft(formatInputScore(trial.score));
      return trial.score;
    }
    const rounded = Math.round(parsed * 100) / 100;
    setDraft(formatInputScore(rounded));
    if (rounded !== trial.score) {
      onCommitScore(trial.index, rounded);
    }
    return rounded;
  };

  const stepScore = (delta: number) => {
    const base = trial.score ?? 5;
    const next = Math.round((base + delta) * 10) / 10;
    onCommitScore(trial.index, next);
  };

  return (
    <div
      data-testid={`doe-day-${trial.index}`}
      className={`bg-[#0A0A0A] border px-3 py-2.5 flex items-center justify-between gap-2 transition-colors ${
        isNextUnlogged
          ? 'border-white border-l-[3px] border-l-white'
          : 'border-[#262626]'
      }`}
    >
      {/* Left: Day index + assigned setup pills */}
      <div className="min-w-0 flex flex-col gap-1.5">
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-mono font-bold tabular-nums text-white whitespace-nowrap">
            DAY {trial.index}
          </span>
          {isNextUnlogged && (
            <span className="px-1.5 py-0.5 bg-white text-black text-[9px] font-mono font-bold uppercase tracking-[0.08em] leading-none whitespace-nowrap">
              NEXT
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <span
            className={`px-1.5 py-0.5 text-[10px] font-mono uppercase tracking-[0.05em] whitespace-nowrap border ${
              trial.aOn
                ? 'bg-white text-black border-white font-bold'
                : 'bg-black text-[#737373] border-[#262626]'
            }`}
          >
            A: {trial.aOn ? 'ON' : 'OFF'}
          </span>
          {mode === 'two_tweaks' && (
            <span
              className={`px-1.5 py-0.5 text-[10px] font-mono uppercase tracking-[0.05em] whitespace-nowrap border ${
                trial.bOn
                  ? 'bg-white text-black border-white font-bold'
                  : 'bg-black text-[#737373] border-[#262626]'
              }`}
            >
              B: {trial.bOn ? 'ON' : 'OFF'}
            </span>
          )}
        </div>
      </div>

      {/* Right: - stepper, typeable score box, + stepper, subtle clear x */}
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={() => stepScore(-0.5)}
          aria-label={`Decrease Day ${trial.index} score`}
          className="min-h-[40px] min-w-[36px] inline-flex items-center justify-center bg-black border border-[#262626] text-[#A3A3A3] hover:text-white hover:border-white transition-colors"
        >
          <Minus className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
        </button>

        <input
          ref={inputRef}
          type="text"
          inputMode="decimal"
          value={draft}
          placeholder="--"
          aria-label={`Day ${trial.index} score${metricUnit ? ` (${metricUnit})` : ''}`}
          onFocus={(e) => {
            setFocused(true);
            if (e.currentTarget.value.length > 0) {
              e.currentTarget.select();
            }
          }}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={(e) => {
            setFocused(false);
            commitDraft(e.currentTarget.value);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              const committed = commitDraft(e.currentTarget.value);
              onEnterNext(trial.index, committed);
            } else if (e.key === 'Escape') {
              setDraft(formatInputScore(trial.score));
              e.currentTarget.blur();
            }
          }}
          className="w-16 min-h-[40px] bg-black border border-[#262626] focus:border-white focus:outline-none px-1.5 py-1 text-base font-mono font-bold tabular-nums text-white text-center placeholder:text-[#525252]"
        />

        <button
          type="button"
          onClick={() => stepScore(0.5)}
          aria-label={`Increase Day ${trial.index} score`}
          className="min-h-[40px] min-w-[36px] inline-flex items-center justify-center bg-black border border-[#262626] text-[#A3A3A3] hover:text-white hover:border-white transition-colors"
        >
          <Plus className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
        </button>

        {trial.score !== null && (
          <button
            type="button"
            onClick={() => onCommitScore(trial.index, null)}
            aria-label={`Clear Day ${trial.index} score`}
            className="min-h-[40px] min-w-[30px] inline-flex items-center justify-center text-[#666666] hover:text-white transition-colors"
          >
            <X className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}

function SetupAverageBarsChart({ analysis }: { analysis: DoeAnalysisResult }) {
  const validMeans = analysis.combos
    .map((c) => c.mean)
    .filter((m): m is number => m !== null);
  const rawMax = validMeans.length > 0 ? Math.max(...validMeans) : 10;
  const rawMin = validMeans.length > 0 ? Math.min(...validMeans) : 0;
  const axisMin = rawMin >= 0 ? 0 : rawMin * 1.15;
  const axisMax =
    rawMax > axisMin ? rawMax * 1.12 : axisMin + Math.max(1, Math.abs(axisMin) * 0.2 + 1);
  const span = Math.max(1e-6, axisMax - axisMin);

  return (
    <section
      aria-label="Average Score by Setup Chart"
      className="bg-[#0A0A0A] border border-[#262626] p-3.5 space-y-3"
    >
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-[10px] font-mono uppercase tracking-[0.08em] text-[#A3A3A3] leading-snug">
          Average {analysis.metricName}
        </h2>
        <span className="text-[10px] font-mono text-[#666666] whitespace-nowrap shrink-0">
          {analysis.higherIsBetter ? 'HIGHER WINS' : 'LOWER WINS'}
        </span>
      </div>

      <div className="space-y-3">
        {analysis.combos.map((combo) => {
          const hasData = combo.mean !== null;
          const pct = hasData
            ? Math.max(3, Math.min(100, ((combo.mean! - axisMin) / span) * 100))
            : 0;
          const barW = (pct / 100) * 340;
          const patternId = `doe-bar-hatch-${combo.key}`;

          return (
            <div key={combo.key} className="space-y-1.5">
              {/* Stacked label-above-bar row: guaranteed zero overlap at 360px */}
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <span
                  className={`min-w-0 truncate ${
                    combo.isBest && hasData
                      ? 'font-bold text-white'
                      : 'font-medium text-[#A3A3A3]'
                  }`}
                >
                  {combo.label}
                  {combo.isBest && hasData && (
                    <span className="ml-1.5 text-[9px] font-mono uppercase tracking-[0.08em] text-white">
                      [BEST]
                    </span>
                  )}
                </span>
                <span
                  className={`font-mono tabular-nums whitespace-nowrap shrink-0 ${
                    combo.isBest && hasData
                      ? 'text-white font-bold'
                      : 'text-[#A3A3A3]'
                  }`}
                >
                  {hasData
                    ? formatDoeMetric(combo.mean!, analysis.metricUnit)
                    : '--'}{' '}
                  <span className="text-[10px] text-[#666666]">
                    (n={combo.count})
                  </span>
                </span>
              </div>

              {/* Full-width crisp pure-SVG bar on row below */}
              <svg
                width="100%"
                height="13"
                viewBox="0 0 340 13"
                preserveAspectRatio="none"
                role="img"
                aria-label={`${combo.label}: ${
                  hasData
                    ? formatDoeMetric(combo.mean!, analysis.metricUnit)
                    : 'no days logged'
                } across ${combo.count} days`}
                className="block select-none"
              >
                <defs>
                  <pattern
                    id={patternId}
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
                      strokeOpacity="0.3"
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

                {hasData &&
                  (combo.isBest ? (
                    <rect x="0" y="0" width={barW} height="13" fill="#FFFFFF" />
                  ) : (
                    <g>
                      <rect
                        x="0"
                        y="0"
                        width={barW}
                        height="13"
                        fill={`url(#${patternId})`}
                      />
                      <rect
                        x="0.5"
                        y="0.5"
                        width={Math.max(1, barW - 1)}
                        height="12"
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

function InteractionLinesChart({ analysis }: { analysis: DoeAnalysisResult }) {
  const width = 340;
  const height = 176;
  const padLeft = 48;
  const padRight = 48;
  const padTop = 24;
  const padBottom = 32;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const { mean00, mean10, mean01, mean11 } = analysis;
  const allVals = [mean00, mean10, mean01, mean11].filter(
    (v): v is number => v !== null
  );
  const hasAllFour =
    mean00 !== null && mean10 !== null && mean01 !== null && mean11 !== null;

  const minRaw = allVals.length > 0 ? Math.min(...allVals) : 0;
  const maxRaw = allVals.length > 0 ? Math.max(...allVals) : 10;
  const rawSpan = Math.max(0.8, maxRaw - minRaw);
  const yMin = minRaw - rawSpan * 0.22;
  const yMax = maxRaw + rawSpan * 0.22;

  const mapY = (val: number) => {
    const ratio = (val - yMin) / Math.max(1e-6, yMax - yMin);
    return padTop + (1 - Math.max(0, Math.min(1, ratio))) * plotH;
  };

  const xLeft = padLeft + plotW * 0.16;
  const xRight = padLeft + plotW * 0.84;

  // Smart vertical collision offset when two endpoints on the same side are within 14px
  const computePairLabelY = (yTopCandidate: number | null, yBotCandidate: number | null) => {
    if (yTopCandidate === null || yBotCandidate === null) {
      return {
        y1: yTopCandidate !== null ? Math.max(padTop - 8, yTopCandidate - 11) : 0,
        y2: yBotCandidate !== null ? Math.max(padTop - 8, yBotCandidate - 11) : 0,
      };
    }
    const close = Math.abs(yTopCandidate - yBotCandidate) < 14;
    if (close) {
      // Higher visual point (smaller Y) goes -12px above; lower visual point (larger Y) goes +16px below
      if (yTopCandidate <= yBotCandidate) {
        return {
          y1: Math.max(12, yTopCandidate - 12),
          y2: Math.min(padTop + plotH + 10, yBotCandidate + 16),
        };
      }
      return {
        y1: Math.min(padTop + plotH + 10, yTopCandidate + 16),
        y2: Math.max(12, yBotCandidate - 12),
      };
    }
    return {
      y1: yTopCandidate < padTop + 16 ? yTopCandidate + 16 : yTopCandidate - 10,
      y2: yBotCandidate < padTop + 16 ? yBotCandidate + 16 : yBotCandidate - 10,
    };
  };

  const y00 = mean00 !== null ? mapY(mean00) : null;
  const y10 = mean10 !== null ? mapY(mean10) : null;
  const y01 = mean01 !== null ? mapY(mean01) : null;
  const y11 = mean11 !== null ? mapY(mean11) : null;

  // Left column: mean00 (B OFF) and mean01 (B ON)
  const leftLabels = computePairLabelY(y01, y00);
  // Right column: mean10 (B OFF) and mean11 (B ON)
  const rightLabels = computePairLabelY(y11, y10);

  const shortA = truncateAxisLabel(analysis.tweakALabel, 12);
  const shortB = truncateAxisLabel(analysis.tweakBLabel, 18);

  const fmtPoint = (v: number) => {
    const r = Math.round(v * 10) / 10;
    return Number.isInteger(r) ? String(r) : r.toFixed(1);
  };

  return (
    <section
      aria-label="Do These Two Tweaks Clash or Team Up Chart"
      className="bg-[#0A0A0A] border border-[#262626] p-3.5 space-y-2.5"
    >
      <h2 className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#A3A3A3]">
        Do These Two Tweaks Clash or Team Up?
      </h2>

      {/* Dedicated 2-item HTML legend cleanly ABOVE the SVG */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[10px] font-mono text-[#E5E5E5] pb-1 border-b border-[#262626]">
        <span className="inline-flex items-center gap-1.5 min-w-0">
          <svg width="20" height="8" viewBox="0 0 20 8" className="shrink-0" aria-hidden="true">
            <line x1="0" y1="4" x2="20" y2="4" stroke="#FFFFFF" strokeWidth="2" />
            <circle cx="10" cy="4" r="3" fill="#FFFFFF" />
          </svg>
          <span className="truncate">With {shortB} ON</span>
        </span>

        <span className="inline-flex items-center gap-1.5 min-w-0 text-[#A3A3A3]">
          <svg width="20" height="8" viewBox="0 0 20 8" className="shrink-0" aria-hidden="true">
            <line
              x1="0"
              y1="4"
              x2="20"
              y2="4"
              stroke="#A3A3A3"
              strokeWidth="1.5"
              strokeDasharray="3 2"
            />
            <circle cx="10" cy="4" r="3" fill="#000000" stroke="#A3A3A3" strokeWidth="1.5" />
          </svg>
          <span className="truncate">With {shortB} OFF</span>
        </span>
      </div>

      <svg
        width="100%"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={
          hasAllFour
            ? `Two-tweak comparison: with ${analysis.tweakBLabel} off, ${analysis.tweakALabel} moves from ${fmtPoint(
                mean00
              )} to ${fmtPoint(mean10)}; with ${analysis.tweakBLabel} on, ${
                analysis.tweakALabel
              } moves from ${fmtPoint(mean01)} to ${fmtPoint(mean11)}.`
            : 'Two-tweak comparison chart waiting for scores across all 4 setups.'
        }
        className="block select-none"
      >
        {/* Subtle horizontal reference lines */}
        {[0, 0.5, 1].map((t) => {
          const y = padTop + t * plotH;
          const labelVal = yMax - t * (yMax - yMin);
          return (
            <g key={t}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="#262626"
                strokeWidth="1"
              />
              {allVals.length > 0 && (
                <text
                  x={padLeft - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  fill="#666666"
                  fontSize="9"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {fmtPoint(labelVal)}
                </text>
              )}
            </g>
          );
        })}

        {/* Vertical column guides for A OFF and A ON */}
        <line
          x1={xLeft}
          y1={padTop}
          x2={xLeft}
          y2={padTop + plotH}
          stroke="#1F1F1F"
          strokeWidth="1"
        />
        <line
          x1={xRight}
          y1={padTop}
          x2={xRight}
          y2={padTop + plotH}
          stroke="#1F1F1F"
          strokeWidth="1"
        />

        {/* Line 1: B OFF (dashed + hollow markers) */}
        {y00 !== null && y10 !== null && (
          <line
            x1={xLeft}
            y1={y00}
            x2={xRight}
            y2={y10}
            stroke="#A3A3A3"
            strokeWidth="1.75"
            strokeDasharray="4 4"
          />
        )}

        {/* Line 2: B ON (solid white + filled markers) */}
        {y01 !== null && y11 !== null && (
          <line
            x1={xLeft}
            y1={y01}
            x2={xRight}
            y2={y11}
            stroke="#FFFFFF"
            strokeWidth="2.25"
          />
        )}

        {/* Markers + Non-overlapping Numeric Labels */}
        {y00 !== null && mean00 !== null && (
          <g>
            <circle
              cx={xLeft}
              cy={y00}
              r="4.5"
              fill="#000000"
              stroke="#A3A3A3"
              strokeWidth="1.75"
            />
            <text
              x={xLeft}
              y={leftLabels.y2}
              textAnchor="middle"
              fill="#A3A3A3"
              stroke="#0A0A0A"
              strokeWidth="3.5"
              paintOrder="stroke"
              fontSize="10"
              fontWeight="600"
              fontFamily="JetBrains Mono, monospace"
            >
              {fmtPoint(mean00)}
            </text>
          </g>
        )}

        {y10 !== null && mean10 !== null && (
          <g>
            <circle
              cx={xRight}
              cy={y10}
              r="4.5"
              fill="#000000"
              stroke="#A3A3A3"
              strokeWidth="1.75"
            />
            <text
              x={xRight}
              y={rightLabels.y2}
              textAnchor="middle"
              fill="#A3A3A3"
              stroke="#0A0A0A"
              strokeWidth="3.5"
              paintOrder="stroke"
              fontSize="10"
              fontWeight="600"
              fontFamily="JetBrains Mono, monospace"
            >
              {fmtPoint(mean10)}
            </text>
          </g>
        )}

        {y01 !== null && mean01 !== null && (
          <g>
            <circle
              cx={xLeft}
              cy={y01}
              r="5"
              fill="#FFFFFF"
              stroke="#0A0A0A"
              strokeWidth="1.5"
            />
            <text
              x={xLeft}
              y={leftLabels.y1}
              textAnchor="middle"
              fill="#FFFFFF"
              stroke="#0A0A0A"
              strokeWidth="3.5"
              paintOrder="stroke"
              fontSize="10.5"
              fontWeight="700"
              fontFamily="JetBrains Mono, monospace"
            >
              {fmtPoint(mean01)}
            </text>
          </g>
        )}

        {y11 !== null && mean11 !== null && (
          <g>
            <circle
              cx={xRight}
              cy={y11}
              r="5"
              fill="#FFFFFF"
              stroke="#0A0A0A"
              strokeWidth="1.5"
            />
            <text
              x={xRight}
              y={rightLabels.y1}
              textAnchor="middle"
              fill="#FFFFFF"
              stroke="#0A0A0A"
              strokeWidth="3.5"
              paintOrder="stroke"
              fontSize="10.5"
              fontWeight="700"
              fontFamily="JetBrains Mono, monospace"
            >
              {fmtPoint(mean11)}
            </text>
          </g>
        )}

        {/* Empty state notice inside plot when no days logged */}
        {allVals.length === 0 && (
          <text
            x={width / 2}
            y={padTop + plotH / 2 + 4}
            textAnchor="middle"
            fill="#666666"
            fontSize="10"
            fontFamily="JetBrains Mono, monospace"
          >
            LOG DAYS BELOW TO PLOT LINES
          </text>
        )}

        {/* Two clean X-axis columns */}
        <text
          x={xLeft}
          y={height - 10}
          textAnchor="middle"
          fill="#A3A3A3"
          fontSize="9.5"
          fontWeight="600"
          fontFamily="JetBrains Mono, monospace"
        >
          {shortA} OFF
        </text>
        <text
          x={xRight}
          y={height - 10}
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="9.5"
          fontWeight="700"
          fontFamily="JetBrains Mono, monospace"
        >
          {shortA} ON
        </text>
      </svg>

      <p className="pt-2 border-t border-[#262626] text-xs leading-relaxed text-[#A3A3A3]">
        {analysis.interactionTakeaway}
      </p>
    </section>
  );
}

export default function DoeWorkbench({
  data,
  activeCaseId,
  activePresetId,
  newFocusTrigger = 0,
  onChange,
  onSelectPreset,
  onNew,
  onSaveToCases,
  onOpenFastCall,
}: DoeWorkbenchProps) {
  const [presetsOpen, setPresetsOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [luckCheckOpen, setLuckCheckOpen] = useState(false);
  const [recheckOffset, setRecheckOffset] = useState(0);
  const [savedFlash, setSavedFlash] = useState(false);

  const tweakAInputRef = useRef<HTMLInputElement | null>(null);
  const pendingFocusTweakARef = useRef(false);
  const dayInputRefs = useRef<Record<number, HTMLInputElement | null>>({});

  useEffect(() => {
    if (newFocusTrigger > 0) {
      setPresetsOpen(false);
      setGuideOpen(false);
      setLuckCheckOpen(false);
      setRecheckOffset(0);
      pendingFocusTweakARef.current = true;
      setSetupOpen(true);
    }
  }, [newFocusTrigger]);

  useEffect(() => {
    if (setupOpen && pendingFocusTweakARef.current) {
      pendingFocusTweakARef.current = false;
      tweakAInputRef.current?.focus();
    }
  }, [setupOpen, newFocusTrigger]);

  const analysis = useMemo(
    () => analyzeDoe(data, recheckOffset),
    [data, recheckOffset]
  );

  const handleModeChange = (nextMode: DoeMode) => {
    if (nextMode === data.mode) return;
    const nextSeed = data.seed + 13;
    onChange({
      ...data,
      mode: nextMode,
      seed: nextSeed,
      trials: generateFairSchedule(nextMode, data.totalTrials, nextSeed),
    });
  };

  const handleTotalTrialsChange = (nextTotal: DoeTotalTrials) => {
    if (nextTotal === data.totalTrials) return;
    const nextSchedule = generateFairSchedule(data.mode, nextTotal, data.seed);
    // Preserve already logged scores up to min length if schedule prefix matches
    const preserved = nextSchedule.map((trial, idx) => {
      const prev = data.trials[idx];
      if (prev && prev.aOn === trial.aOn && prev.bOn === trial.bOn) {
        return { ...trial, score: prev.score };
      }
      return trial;
    });
    onChange({
      ...data,
      totalTrials: nextTotal,
      trials: preserved,
    });
  };

  const handleReshuffle = () => {
    const nextSeed = data.seed + 97;
    onChange({
      ...data,
      seed: nextSeed,
      trials: generateFairSchedule(data.mode, data.totalTrials, nextSeed),
    });
  };

  const handleUpdateScore = (dayIndex: number, nextScore: number | null) => {
    onChange({
      ...data,
      trials: data.trials.map((t) =>
        t.index === dayIndex ? { ...t, score: nextScore } : t
      ),
    });
  };

  const handleEnterNextDay = (
    currentIndex: number,
    committedScore: number | null
  ) => {
    const nextTrials = data.trials.map((t) =>
      t.index === currentIndex ? { ...t, score: committedScore } : t
    );
    const nextUnloggedAfter = nextTrials.find(
      (t) => t.index > currentIndex && t.score === null
    );
    const firstUnlogged = nextTrials.find(
      (t) => t.index !== currentIndex && t.score === null
    );
    const sequentialNext = nextTrials.find((t) => t.index === currentIndex + 1);
    const targetTrial = nextUnloggedAfter ?? firstUnlogged ?? sequentialNext;

    if (targetTrial) {
      window.requestAnimationFrame(() => {
        const nextInput = dayInputRefs.current[targetTrial.index];
        if (nextInput) {
          nextInput.focus();
          if (nextInput.value.length > 0) {
            nextInput.select();
          }
        }
      });
    } else {
      dayInputRefs.current[currentIndex]?.blur();
    }
  };

  const handleSave = () => {
    onSaveToCases(analysis);
    setSavedFlash(true);
    window.setTimeout(() => {
      setSavedFlash(false);
    }, 2000);
  };

  const statusBadgeClasses =
    analysis.status === 'synergy' ||
    analysis.status === 'both' ||
    analysis.status === 'single'
      ? 'bg-white text-black border border-white font-bold'
      : analysis.status === 'clash'
      ? 'bg-black text-white border border-white font-bold'
      : 'bg-black text-[#E5E5E5] border border-dashed border-[#666666] font-semibold';

  const luckPct =
    analysis.luckChance !== null ? Math.round(analysis.luckChance * 100) : null;

  return (
    <div className="flex flex-col">
      {/* 1. Header Bar */}
      <header className="flex items-center justify-between gap-1.5 px-3.5 py-2.5 border-b border-[#262626] bg-black">
        <div className="min-w-0">
          <h1 className="leading-none">
            <VerdictBrandButton
              moduleLabel="DOE"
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
              setRecheckOffset(0);
              setPresetsOpen(false);
              setGuideOpen(false);
            }}
            aria-label="Start a new blank experiment"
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
            aria-label="How mini self-experiments work"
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
          aria-label="Quick guide to mini self-experiments"
          className="px-4 py-3 border-b border-[#262626] bg-[#0A0A0A] space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono uppercase tracking-[0.12em] text-white font-semibold">
              How Mini Self-Experiments Work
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
              Changing two habits at once never tells you which one worked—or if they canceled each other out.
            </p>
            <p>
              VERDICT scrambles a short 8-to-16-day schedule so random good/bad days average out, then tells you plainly what to keep and what to drop.
            </p>
            <p className="text-[#A3A3A3]">
              <span className="text-white font-semibold">Example:</span> Lighter lunch alone and later caffeine alone might do nothing, yet doing both kills your 3 PM crash.
            </p>
          </div>
        </div>
      )}

      {/* Inline Presets Drawer */}
      {presetsOpen && (
        <div
          role="region"
          aria-label="Experiment starter presets"
          className="px-4 py-3 border-b border-[#262626] bg-[#0A0A0A] space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono uppercase tracking-[0.12em] text-[#A3A3A3]">
              Select Starter Experiment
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
            {DOE_PRESETS.map((preset) => {
              const isSelected = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    onSelectPreset(preset.id, cloneDoeData(preset.data));
                    setRecheckOffset(0);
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
          aria-label="Experiment Verdict Summary"
          className="bg-[#0A0A0A] border border-[#262626] p-4 space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              data-testid="doe-status-badge"
              className={`inline-block px-2 py-0.5 text-[10px] font-mono uppercase tracking-[0.06em] whitespace-nowrap ${statusBadgeClasses}`}
            >
              {analysis.statusBadge}
            </span>
            <span
              data-testid="doe-days-logged"
              className="text-[10px] font-mono tabular-nums text-[#A3A3A3] whitespace-nowrap"
            >
              {analysis.completedCount} / {analysis.totalTrials} DAYS LOGGED
            </span>
          </div>

          <div
            data-testid="doe-hero-headline"
            className="text-xl font-mono font-bold tracking-tight text-white leading-tight uppercase"
          >
            {analysis.headline}
          </div>

          <div className="pt-2 border-t border-[#262626] flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[11px] font-mono tabular-nums">
            <span className="text-white font-semibold">
              {analysis.bestVsBaselineDelta !== null && analysis.completedCount > 0 ? (
                <>
                  {formatDoeDelta(analysis.bestVsBaselineDelta, analysis.metricUnit)}{' '}
                  <span className="text-[#A3A3A3] font-normal">
                    BETTER THAN {data.mode === 'one_tweak' ? 'NORMAL' : 'NEITHER'}
                  </span>
                </>
              ) : (
                <span className="text-[#A3A3A3] font-normal">
                  LOG SCORES BELOW TO SEE REAL LIFT
                </span>
              )}
            </span>
            <span className="text-[10px] text-[#A3A3A3] whitespace-nowrap">
              {analysis.luckConfidenceLabel}
            </span>
          </div>
        </section>

        {/* 3. Pure-SVG Visualizations */}
        <SetupAverageBarsChart analysis={analysis} />
        {data.mode === 'two_tweaks' && (
          <InteractionLinesChart analysis={analysis} />
        )}

        {/* 4. Cold Truth & Next Move Card */}
        <section
          aria-label="Cold Truth and Next Move"
          className="bg-[#0A0A0A] border border-[#262626] p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#A3A3A3]">
              Cold Truth
            </h2>
            <span className="text-[10px] font-mono tabular-nums text-[#666666] whitespace-nowrap">
              {luckPct !== null ? `~${luckPct}% LUCK CHANCE` : 'WAITING FOR DATA'}
            </span>
          </div>

          <div className="space-y-2">
            <p className="text-[13px] font-medium leading-relaxed text-white">
              {analysis.coldTruthPrimary}
            </p>
            <p className="text-xs leading-relaxed text-[#A3A3A3]">
              {analysis.coldTruthSecondary}
            </p>
          </div>

          {/* Interactive RE-CHECK RANDOM LUCK / WHAT TO DO NEXT Toggle */}
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setLuckCheckOpen((prev) => !prev)}
              aria-expanded={luckCheckOpen}
              className={`w-full min-h-[44px] px-3 flex items-center justify-between border text-xs font-mono font-semibold uppercase tracking-[0.08em] transition-colors ${
                luckCheckOpen
                  ? 'bg-white text-black border-white'
                  : 'bg-black text-white border-[#262626] hover:border-white'
              }`}
            >
              <span>RE-CHECK RANDOM LUCK</span>
              {luckCheckOpen ? (
                <ChevronUp className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <ChevronDown className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>

            {luckCheckOpen && (
              <div className="mt-2 p-3 bg-black border border-white space-y-3">
                {luckPct !== null ? (
                  <>
                    <p className="text-xs leading-relaxed text-[#E5E5E5]">
                      If you scrambled these exact scores randomly across days 2,000 times, a gap this big would only happen by pure luck about{' '}
                      <span className="font-mono font-bold text-white tabular-nums">
                        {luckPct}%
                      </span>{' '}
                      of the time.
                    </p>
                    <button
                      type="button"
                      onClick={() => setRecheckOffset((prev) => prev + 1)}
                      className="w-full min-h-[44px] px-3 inline-flex items-center justify-center gap-2 bg-white text-black text-xs font-mono font-bold uppercase tracking-[0.08em] hover:bg-[#E5E5E5] active:scale-[0.99] transition-transform"
                    >
                      <Dices className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                      RUN FRESH 2,000-SHUFFLE CHECK
                    </button>
                  </>
                ) : (
                  <p className="text-xs text-[#A3A3A3] leading-relaxed">
                    Log at least one score in every setup first so VERDICT can test whether the gap beats pure luck.
                  </p>
                )}
              </div>
            )}
          </div>
        </section>

        {/* 5. Experiment Setup Drawer + Fair Day-by-Day Tracker */}
        <section aria-label="Experiment Setup and Daily Log" className="space-y-3">
          {/* Collapsible SETUP EXPERIMENT Drawer */}
          <div className="bg-[#0A0A0A] border border-[#262626] p-3.5 space-y-3">
            <button
              type="button"
              onClick={() => setSetupOpen((prev) => !prev)}
              aria-expanded={setupOpen}
              className="w-full min-h-[44px] px-3 flex items-center justify-between bg-black border border-[#262626] hover:border-white transition-colors"
            >
              <span className="inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.08em] text-white font-semibold">
                <SlidersHorizontal className="w-3.5 h-3.5 text-white" strokeWidth={1.75} aria-hidden="true" />
                SETUP EXPERIMENT
              </span>
              <span className="inline-flex items-center gap-2 text-[10px] font-mono text-[#A3A3A3] whitespace-nowrap">
                {data.mode === 'two_tweaks' ? '2 TWEAKS' : '1 TWEAK'} · {data.totalTrials}D
                {setupOpen ? (
                  <ChevronUp className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                )}
              </span>
            </button>

            {setupOpen && (
              <div className="pt-2 border-t border-[#262626] space-y-3">
                {/* Editable Title */}
                <div>
                  <label
                    htmlFor="doe-title-input"
                    className="block text-[10px] font-mono uppercase tracking-[0.12em] text-[#A3A3A3] mb-1"
                  >
                    Experiment Name
                  </label>
                  <ClearableInput
                    id="doe-title-input"
                    value={data.title}
                    onChange={(nextVal) => onChange({ ...data, title: nextVal })}
                    placeholder="What routine tweak are you testing?"
                    ariaLabel="Experiment name"
                  />
                </div>

                {/* 1 Tweak vs 2 Tweaks */}
                <div>
                  <div className="text-[10px] font-mono uppercase tracking-[0.12em] text-[#A3A3A3] mb-1">
                    Mode
                  </div>
                  <div
                    role="radiogroup"
                    aria-label="Experiment tweak count"
                    className="grid grid-cols-2 border border-[#262626] bg-black"
                  >
                    {(
                      [
                        { id: 'one_tweak', label: '1 TWEAK' },
                        { id: 'two_tweaks', label: '2 TWEAKS' },
                      ] as const
                    ).map((opt) => {
                      const active = data.mode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => handleModeChange(opt.id)}
                          className={`min-h-[42px] text-[11px] font-mono uppercase tracking-[0.08em] transition-colors ${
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
                </div>

                {/* Tweak A & Tweak B */}
                <div className="grid grid-cols-1 gap-2.5">
                  <div>
                    <label
                      htmlFor="doe-tweak-a"
                      className="block text-[10px] font-mono uppercase tracking-[0.12em] text-[#A3A3A3] mb-1"
                    >
                      Tweak A
                    </label>
                    <ClearableInput
                      ref={tweakAInputRef}
                      id="doe-tweak-a"
                      value={data.tweakA}
                      onChange={(nextVal) =>
                        onChange({ ...data, tweakA: nextVal })
                      }
                      placeholder="e.g., Lighter Lunch"
                      ariaLabel="Tweak A"
                    />
                  </div>

                  {data.mode === 'two_tweaks' && (
                    <div>
                      <label
                        htmlFor="doe-tweak-b"
                        className="block text-[10px] font-mono uppercase tracking-[0.12em] text-[#A3A3A3] mb-1"
                      >
                        Tweak B
                      </label>
                      <ClearableInput
                        id="doe-tweak-b"
                        value={data.tweakB}
                        onChange={(nextVal) =>
                          onChange({ ...data, tweakB: nextVal })
                        }
                        placeholder="e.g., Later Caffeine"
                        ariaLabel="Tweak B"
                      />
                    </div>
                  )}
                </div>

                {/* Metric Name + Unit */}
                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2">
                    <label
                      htmlFor="doe-metric-name"
                      className="block text-[10px] font-mono uppercase tracking-[0.12em] text-[#A3A3A3] mb-1"
                    >
                      What You Score Daily
                    </label>
                    <ClearableInput
                      id="doe-metric-name"
                      value={data.metricName}
                      onChange={(nextVal) =>
                        onChange({ ...data, metricName: nextVal })
                      }
                      placeholder="e.g., 3 PM Energy"
                      ariaLabel="What you score daily"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="doe-metric-unit"
                      className="block text-[10px] font-mono uppercase tracking-[0.12em] text-[#A3A3A3] mb-1"
                    >
                      Unit
                    </label>
                    <ClearableInput
                      id="doe-metric-unit"
                      value={data.metricUnit}
                      onChange={(nextVal) =>
                        onChange({ ...data, metricUnit: nextVal })
                      }
                      placeholder="/10"
                      ariaLabel="Metric unit"
                      className="font-mono"
                    />
                  </div>
                </div>

                {/* Higher / Lower is better */}
                <div
                  role="radiogroup"
                  aria-label="Score goal direction"
                  className="grid grid-cols-2 border border-[#262626] bg-black"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={data.higherIsBetter}
                    onClick={() => onChange({ ...data, higherIsBetter: true })}
                    className={`min-h-[40px] text-[10px] font-mono uppercase tracking-[0.06em] transition-colors ${
                      data.higherIsBetter
                        ? 'bg-white text-black font-bold'
                        : 'text-[#A3A3A3] hover:text-white'
                    }`}
                  >
                    HIGHER IS BETTER
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={!data.higherIsBetter}
                    onClick={() => onChange({ ...data, higherIsBetter: false })}
                    className={`min-h-[40px] text-[10px] font-mono uppercase tracking-[0.06em] border-l border-[#262626] transition-colors ${
                      !data.higherIsBetter
                        ? 'bg-white text-black font-bold'
                        : 'text-[#A3A3A3] hover:text-white'
                    }`}
                  >
                    LOWER IS BETTER
                  </button>
                </div>

                {/* 8 / 12 / 16 Days + Re-Shuffle */}
                <div className="space-y-2">
                  <div className="text-[10px] font-mono uppercase tracking-[0.12em] text-[#A3A3A3]">
                    Sprint Length
                  </div>
                  <div
                    role="radiogroup"
                    aria-label="Number of days"
                    className="grid grid-cols-3 border border-[#262626] bg-black"
                  >
                    {([8, 12, 16] as const).map((days, idx) => {
                      const active = data.totalTrials === days;
                      return (
                        <button
                          key={days}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => handleTotalTrialsChange(days)}
                          className={`min-h-[40px] text-[11px] font-mono uppercase tracking-[0.06em] transition-colors ${
                            idx > 0 ? 'border-l border-[#262626]' : ''
                          } ${
                            active
                              ? 'bg-white text-black font-bold'
                              : 'text-[#A3A3A3] hover:text-white'
                          }`}
                        >
                          {days} DAYS
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={handleReshuffle}
                    className="w-full min-h-[42px] px-3 inline-flex items-center justify-center gap-1.5 bg-black text-white border border-dashed border-[#666666] hover:border-white text-[11px] font-mono font-semibold uppercase tracking-[0.08em] transition-colors"
                  >
                    <Dices className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                    RE-SHUFFLE SCHEDULE (CLEARS SCORES)
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Fair Day-by-Day Tracker Header + Key Legend + Quick Clear & Re-Shuffle */}
          <div className="space-y-2 px-0.5 pt-1">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#A3A3A3] whitespace-nowrap">
                Fair Day-by-Day Log ({analysis.completedCount}/{analysis.totalTrials})
              </h2>
              <span className="text-[10px] font-mono text-[#666666] whitespace-nowrap">
                ENTER -&gt; NEXT DAY
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[#A3A3A3]">
              <span className="truncate">
                <span className="font-mono font-bold text-white">A</span> ={' '}
                {analysis.tweakALabel}
              </span>
              {data.mode === 'two_tweaks' && (
                <span className="truncate">
                  <span className="font-mono font-bold text-white">B</span> ={' '}
                  {analysis.tweakBLabel}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={handleReshuffle}
              data-testid="doe-clear-reshuffle"
              className="w-full min-h-[40px] px-3 inline-flex items-center justify-center gap-1.5 bg-[#0A0A0A] text-[#A3A3A3] border border-dashed border-[#262626] hover:text-white hover:border-white text-[10px] font-mono font-semibold uppercase tracking-[0.08em] transition-colors whitespace-nowrap"
            >
              <Dices className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              CLEAR DAYS &amp; RE-SHUFFLE
            </button>
          </div>

          {/* Day-by-Day Checklist Cards */}
          <div className="space-y-2">
            {data.trials.map((trial) => (
              <TrialScoreRow
                key={`${data.seed}-${trial.index}`}
                trial={trial}
                mode={data.mode}
                isNextUnlogged={analysis.nextUnloggedIndex === trial.index}
                metricUnit={analysis.metricUnit}
                inputRef={(el) => {
                  dayInputRefs.current[trial.index] = el;
                }}
                onCommitScore={handleUpdateScore}
                onEnterNext={handleEnterNextDay}
              />
            ))}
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
