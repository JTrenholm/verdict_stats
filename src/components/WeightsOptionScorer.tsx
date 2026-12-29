import React, { useState } from 'react';
import { AlertTriangle, Plus, RotateCcw, X } from 'lucide-react';
import type { WeightsOption } from '../types';
import {
  clampOptionRating,
  type OptionsScoreResult,
  type WeightsAuditResult,
} from '../utils/weightsMath';
import ClearableInput from './ClearableInput';

interface WeightsOptionScorerProps {
  audit: WeightsAuditResult;
  options: WeightsOption[];
  onRenameOption: (optionId: string, label: string) => void;
  onRateOption: (optionId: string, itemId: string, rating: number) => void;
  onAddOption: () => void;
  onRemoveOption: (optionId: string) => void;
  onClearScores: () => void;
}

function formatRatingValue(val: number): string {
  const r = Math.round(val * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}

function RatingBadgeInput({
  optionId,
  optionLabel,
  factorId,
  factorLabel,
  rating,
  onCommit,
}: {
  optionId: string;
  optionLabel: string;
  factorId: string;
  factorLabel: string;
  rating: number;
  onCommit: (nextRating: number) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(() => formatRatingValue(rating));

  const commit = (raw: string) => {
    const cleaned = raw.replace(/,/g, '').trim();
    const parsed = Number(cleaned);
    if (cleaned !== '' && Number.isFinite(parsed)) {
      onCommit(clampOptionRating(parsed));
    }
    setEditing(false);
  };

  if (editing) {
    return (
      <div className="inline-flex items-center border border-white bg-black shrink-0">
        <input
          type="text"
          inputMode="decimal"
          autoFocus
          value={draft}
          aria-label={`Type rating 1 to 5 for ${optionLabel} on ${factorLabel}`}
          data-testid={`opt-rating-input-${optionId}-${factorId}`}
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
          className="w-12 min-h-[32px] bg-transparent px-1.5 text-base font-mono font-bold tabular-nums text-white text-center focus:outline-none"
        />
        <span className="pr-1.5 text-[10px] font-mono text-[#666666]">/5</span>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => {
        setDraft(formatRatingValue(rating));
        setEditing(true);
      }}
      aria-label={`Type custom rating for ${optionLabel} on ${factorLabel} (currently ${formatRatingValue(
        rating
      )} of 5)`}
      data-testid={`opt-rating-badge-${optionId}-${factorId}`}
      className="min-h-[30px] px-1.5 border border-[#262626] hover:border-white bg-[#0A0A0A] text-[10px] font-mono font-bold tabular-nums text-white whitespace-nowrap shrink-0 transition-colors"
    >
      {formatRatingValue(rating)}/5
    </button>
  );
}

function OptionWinnerBarChart({ score }: { score: OptionsScoreResult }) {
  const marginRounded = Math.round(score.marginPts);
  const isTie = score.optionFlipCheck.kind === 'tie';

  return (
    <div className="bg-black border border-[#262626] p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-mono uppercase tracking-[0.12em] text-[#A3A3A3] truncate">
          Weighted Option Score
        </span>
        <span className="text-[10px] font-mono text-[#666666] tabular-nums whitespace-nowrap shrink-0">
          SCALE 0 – 100
        </span>
      </div>

      {/* Stacked zero-overlap rows: Label + [WINNER] top-left (truncate), Score top-right (shrink-0), pure-SVG bar below */}
      <div className="space-y-2.5">
        {score.rankedOptions.map((opt, idx) => {
          const isWinner = idx === 0 && !isTie;
          const scoreRounded = Math.round(opt.totalScore);
          const fillW = Math.max(4, Math.min(340, (opt.totalScore / 100) * 340));
          const hatchId = `weights-opt-hatch-${idx}`;

          return (
            <div key={opt.id} className="space-y-1">
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <div className="flex items-baseline gap-1.5 min-w-0">
                  <span
                    className={`truncate ${
                      idx === 0 ? 'font-bold text-white' : 'font-medium text-[#A3A3A3]'
                    }`}
                  >
                    <span
                      className={`font-mono ${
                        idx === 0 ? 'text-white' : 'text-[#666666]'
                      }`}
                    >
                      #{opt.rank}{' '}
                    </span>
                    {opt.label}
                  </span>
                  {isWinner && (
                    <span className="text-[9px] font-mono font-bold text-white whitespace-nowrap shrink-0">
                      [WINNER]
                    </span>
                  )}
                </div>

                <span
                  className={`font-mono tabular-nums whitespace-nowrap shrink-0 ${
                    idx === 0 ? 'text-white font-bold' : 'text-[#A3A3A3]'
                  }`}
                >
                  {scoreRounded} / 100
                </span>
              </div>

              <svg
                width="100%"
                height="13"
                viewBox="0 0 340 13"
                preserveAspectRatio="none"
                role="img"
                aria-label={`Rank ${opt.rank} ${opt.label}: ${scoreRounded} out of 100`}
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
                  fill="#0A0A0A"
                  stroke="#262626"
                  strokeWidth="1"
                />

                {idx === 0 ? (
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
              </svg>
            </div>
          );
        })}
      </div>

      {/* Direct margin readout */}
      <div className="pt-2 border-t border-[#262626] flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[11px] font-mono tabular-nums">
        <span className="text-white font-semibold min-w-0 truncate">
          {isTie
            ? `DEAD HEAT — TIED AT ${Math.round(score.winner.totalScore)} / 100`
            : `+${marginRounded} PT${marginRounded === 1 ? '' : 'S'} OVER ${score.runnerUp.label.toUpperCase()}`}
        </span>
        <span className="text-[10px] text-[#A3A3A3] whitespace-nowrap shrink-0">
          {score.optionFlipCheck.badgeLabel}
        </span>
      </div>
    </div>
  );
}

export default function WeightsOptionScorer({
  audit,
  options,
  onRenameOption,
  onRateOption,
  onAddOption,
  onRemoveOption,
  onClearScores,
}: WeightsOptionScorerProps) {
  const score = audit.optionsScore;
  const scoreMap = new Map<string, { rank: number; totalScore: number }>();
  if (score) {
    score.rankedOptions.forEach((opt) => {
      scoreMap.set(opt.id, { rank: opt.rank, totalScore: opt.totalScore });
    });
  }

  return (
    <div
      data-testid="weights-stage2-panel"
      className="pt-3 border-t border-[#262626] space-y-3"
    >
      {/* Pure-SVG Winner Bar Chart */}
      {score && <OptionWinnerBarChart score={score} />}

      {/* Flip Check Callout + optional clash heads-up */}
      {score && (
        <div className="p-3 bg-black border border-[#262626] space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[10px] font-mono uppercase tracking-[0.12em] text-[#A3A3A3]">
              Option Flip Check
            </span>
            <span
              className={`px-1.5 py-0.5 text-[10px] font-mono uppercase tracking-[0.06em] whitespace-nowrap ${
                score.optionFlipCheck.kind === 'locked'
                  ? 'bg-white text-black font-bold'
                  : 'border border-white text-white font-semibold'
              }`}
            >
              {score.optionFlipCheck.badgeLabel}
            </span>
          </div>

          <p
            data-testid="weights-option-flip-text"
            className="text-xs leading-relaxed text-[#E5E5E5]"
          >
            {score.optionFlipCheck.actionText}
          </p>

          {audit.logicStatus === 'clash' && (
            <div className="pt-2 border-t border-dashed border-[#262626] flex items-start gap-2 text-[11px] text-[#A3A3A3]">
              <AlertTriangle
                className="w-3.5 h-3.5 text-white shrink-0 mt-0.5"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>
                Heads up: resolve your priority clash above first for a cleaner winner.
              </span>
            </div>
          )}
        </div>
      )}

      {/* Thumb-Friendly Option Rating Cards */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
          <span className="text-[10px] font-mono uppercase tracking-[0.12em] text-[#A3A3A3]">
            Rate Each Option ({options.length}/4)
          </span>
          <button
            type="button"
            onClick={onClearScores}
            aria-label="Clear all option scores without changing priorities"
            className="min-h-[34px] px-2 inline-flex items-center gap-1 bg-black border border-[#262626] hover:border-white text-[10px] font-mono uppercase tracking-[0.06em] text-[#A3A3A3] hover:text-white transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
            CLEAR SCORES
          </button>
        </div>

        {options.map((opt, optIdx) => {
          const meta = scoreMap.get(opt.id);
          const isTop = meta?.rank === 1 && score?.optionFlipCheck.kind !== 'tie';
          const fallbackName = `Option ${String.fromCharCode(65 + optIdx)}`;
          const optName = opt.label.trim() || fallbackName;
          return (
            <article
              key={opt.id}
              data-testid={`option-card-${opt.id}`}
              className={`bg-black border p-3 space-y-3 ${
                isTop ? 'border-white' : 'border-[#262626]'
              }`}
            >
              {/* Option Name Header */}
              <div className="flex items-center gap-2">
                <ClearableInput
                  value={opt.label}
                  onChange={(nextLabel) => onRenameOption(opt.id, nextLabel)}
                  ariaLabel={`Option ${optIdx + 1} name`}
                  placeholder={fallbackName}
                  className="bg-[#0A0A0A] font-semibold"
                  wrapperClassName="flex-1"
                />
                {meta && (
                  <span className="px-2 py-1 text-[11px] font-mono font-bold tabular-nums text-white border border-[#262626] whitespace-nowrap shrink-0">
                    {Math.round(meta.totalScore)}/100
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => onRemoveOption(opt.id)}
                  disabled={options.length <= 2}
                  aria-label={`Remove option ${optName}`}
                  className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center text-[#666666] hover:text-white disabled:opacity-25 disabled:cursor-not-allowed transition-colors shrink-0"
                >
                  <X className="w-4 h-4" strokeWidth={1.75} />
                </button>
              </div>

              {/* Priority Factor 1-5 Segmented Tap Bars + Tappable Decimal Score Badge */}
              <div className="space-y-2.5">
                {audit.ranked.map((factor) => {
                  const currentRating = opt.ratings[factor.id] ?? 3;
                  return (
                    <div key={factor.id} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="text-[#E5E5E5] min-w-0 truncate">
                          {factor.label}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-[10px] font-mono text-[#A3A3A3] tabular-nums whitespace-nowrap">
                            {factor.pct}% WT
                          </span>
                          <RatingBadgeInput
                            optionId={opt.id}
                            optionLabel={optName}
                            factorId={factor.id}
                            factorLabel={factor.label}
                            rating={currentRating}
                            onCommit={(nextVal) =>
                              onRateOption(opt.id, factor.id, nextVal)
                            }
                          />
                        </div>
                      </div>
                      <div
                        role="group"
                        aria-label={`Rate ${optName} on ${factor.label}`}
                        className="grid grid-cols-5 border border-[#262626] bg-[#0A0A0A]"
                      >
                        {[1, 2, 3, 4, 5].map((num, nIdx) => {
                          const selected = Math.abs(currentRating - num) < 0.05;
                          return (
                            <button
                              key={num}
                              type="button"
                              aria-pressed={selected}
                              onClick={() => onRateOption(opt.id, factor.id, num)}
                              className={`min-h-[40px] text-xs font-mono tabular-nums transition-colors ${
                                nIdx > 0 ? 'border-l border-[#262626]' : ''
                              } ${
                                selected
                                  ? 'bg-white text-black font-bold'
                                  : 'text-[#A3A3A3] hover:text-white'
                              }`}
                            >
                              {num}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </article>
          );
        })}

        {options.length < 4 && (
          <button
            type="button"
            onClick={onAddOption}
            className="w-full min-h-[44px] px-3 inline-flex items-center justify-center gap-1.5 bg-black text-white border border-dashed border-[#666666] hover:border-white text-[11px] font-mono font-semibold uppercase tracking-[0.08em] transition-colors"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
            ADD OPTION ({options.length}/4)
          </button>
        )}
      </div>
    </div>
  );
}
