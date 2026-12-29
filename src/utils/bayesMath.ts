import type { BayesCaseData, BayesEvidence } from '../types';

export type EvidenceStatus = 'for' | 'against' | 'noise';

export interface EvidenceMetrics {
  id: string;
  label: string;
  pGivenTrue: number;
  pGivenFalse: number;
  muted: boolean;
  lr: number;
  logOddsShift: number;
  status: EvidenceStatus;
  badgeLabel: string;
  shortBadgeLabel: string;
}

export interface BayesStep {
  /** 1-based active step index (E1, E2, ...) */
  stepIndex: number;
  id: string;
  label: string;
  pGivenTrue: number;
  pGivenFalse: number;
  lr: number;
  logOddsShift: number;
  status: EvidenceStatus;
  badgeLabel: string;
  shortBadgeLabel: string;
  oddsBefore: number;
  probBefore: number;
  oddsAfter: number;
  probAfter: number;
  deltaProb: number;
}

export interface LoadBearingAnalysis {
  step: BayesStep;
  probWithoutLoadBearer: number;
  deltaIfRemoved: number;
  flipsDecision: boolean;
}

export interface BayesAuditResult {
  hypothesis: string;
  prior: number;
  threshold: number;
  priorOdds: number;
  thresholdOdds: number;
  /** Intrinsic metrics for every evidence item (muted and active) */
  allEvidenceMetrics: Record<string, EvidenceMetrics>;
  /** Sequential posterior steps for unmuted evidence items only */
  steps: BayesStep[];
  activeCount: number;
  mutedCount: number;
  noiseCount: number;
  finalOdds: number;
  finalProb: number;
  deltaFromPrior: number;
  isAboveThreshold: boolean;
  /** When finalProb < threshold: strength of 1 supporting clue needed to cross threshold */
  requiredLrToCross: number | null;
  /** When finalProb >= threshold: strength of 1 opposing clue needed to drop below threshold */
  requiredLrToOverturn: number | null;
  /** Single unmuted clue with largest |ln(LR)| */
  loadBearing: LoadBearingAnalysis | null;
}

export const PRIOR_MIN = 0.01;
export const PRIOR_MAX = 0.99;
export const THRESHOLD_MIN = 0.10;
export const THRESHOLD_MAX = 0.95;
export const EVIDENCE_PROB_MIN = 0.02;
export const EVIDENCE_PROB_MAX = 0.98;

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function probToOdds(prob: number): number {
  const safeProb = clamp(prob, 1e-9, 1 - 1e-9);
  return safeProb / (1 - safeProb);
}

export function oddsToProb(odds: number): number {
  if (!Number.isFinite(odds) || odds <= 0) {
    return odds === Infinity ? 1 : 0;
  }
  return odds / (1 + odds);
}

export function formatLr(lr: number): string {
  if (!Number.isFinite(lr)) return '99+x';
  if (lr >= 100) return `${Math.round(lr)}x`;
  if (lr >= 10) return `${lr.toFixed(1)}x`;
  return `${lr.toFixed(1)}x`;
}

export function classifyLikelihoodRatio(lr: number): {
  status: EvidenceStatus;
  badgeLabel: string;
  shortBadgeLabel: string;
} {
  if (lr >= 0.75 && lr <= 1.33) {
    return {
      status: 'noise',
      badgeLabel: 'NOISE · HAPPENS EITHER WAY',
      shortBadgeLabel: 'NOISE',
    };
  }
  if (lr > 1.33) {
    const label = `${formatLr(lr)} SUPPORTS`;
    return {
      status: 'for',
      badgeLabel: label,
      shortBadgeLabel: label,
    };
  }
  const inverse = 1 / lr;
  const label = `${formatLr(inverse)} WEAKENS`;
  return {
    status: 'against',
    badgeLabel: label,
    shortBadgeLabel: label,
  };
}

export function evaluateEvidenceItem(item: BayesEvidence): EvidenceMetrics {
  const pGivenTrue = clamp(item.pGivenTrue, EVIDENCE_PROB_MIN, EVIDENCE_PROB_MAX);
  const pGivenFalse = clamp(item.pGivenFalse, EVIDENCE_PROB_MIN, EVIDENCE_PROB_MAX);
  const lr = pGivenTrue / pGivenFalse;
  const logOddsShift = Math.log(lr);
  const { status, badgeLabel, shortBadgeLabel } = classifyLikelihoodRatio(lr);

  return {
    id: item.id,
    label: item.label,
    pGivenTrue,
    pGivenFalse,
    muted: Boolean(item.muted),
    lr,
    logOddsShift,
    status,
    badgeLabel,
    shortBadgeLabel,
  };
}

function computeOddsExcluding(
  priorOdds: number,
  steps: BayesStep[],
  excludedId: string
): number {
  let odds = priorOdds;
  for (const step of steps) {
    if (step.id === excludedId) continue;
    odds *= step.lr;
  }
  return odds;
}

export function runBayesAudit(input: BayesCaseData): BayesAuditResult {
  const prior = clamp(input.prior, PRIOR_MIN, PRIOR_MAX);
  const threshold = clamp(input.threshold, THRESHOLD_MIN, THRESHOLD_MAX);
  const priorOdds = probToOdds(prior);
  const thresholdOdds = probToOdds(threshold);

  const allEvidenceMetrics: Record<string, EvidenceMetrics> = {};
  const steps: BayesStep[] = [];

  let currentOdds = priorOdds;
  let noiseCount = 0;
  let mutedCount = 0;

  for (const rawItem of input.evidence) {
    const metrics = evaluateEvidenceItem(rawItem);
    allEvidenceMetrics[metrics.id] = metrics;

    if (metrics.muted) {
      mutedCount += 1;
      continue;
    }

    if (metrics.status === 'noise') {
      noiseCount += 1;
    }

    const oddsBefore = currentOdds;
    const probBefore = oddsToProb(oddsBefore);
    const oddsAfter = oddsBefore * metrics.lr;
    const probAfter = oddsToProb(oddsAfter);
    const deltaProb = probAfter - probBefore;

    steps.push({
      stepIndex: steps.length + 1,
      id: metrics.id,
      label: metrics.label,
      pGivenTrue: metrics.pGivenTrue,
      pGivenFalse: metrics.pGivenFalse,
      lr: metrics.lr,
      logOddsShift: metrics.logOddsShift,
      status: metrics.status,
      badgeLabel: metrics.badgeLabel,
      shortBadgeLabel: metrics.shortBadgeLabel,
      oddsBefore,
      probBefore,
      oddsAfter,
      probAfter,
      deltaProb,
    });

    currentOdds = oddsAfter;
  }

  const finalOdds = currentOdds;
  const finalProb = steps.length > 0 ? oddsToProb(finalOdds) : prior;
  const deltaFromPrior = finalProb - prior;
  const isAboveThreshold = finalProb >= threshold;

  const requiredLrToCross = !isAboveThreshold
    ? thresholdOdds / Math.max(finalOdds, 1e-12)
    : null;
  const requiredLrToOverturn = isAboveThreshold
    ? finalOdds / Math.max(thresholdOdds, 1e-12)
    : null;

  let loadBearing: LoadBearingAnalysis | null = null;
  if (steps.length > 0) {
    let strongestStep = steps[0];
    let maxAbsShift = Math.abs(strongestStep.logOddsShift);

    for (let i = 1; i < steps.length; i += 1) {
      const absShift = Math.abs(steps[i].logOddsShift);
      if (absShift > maxAbsShift) {
        maxAbsShift = absShift;
        strongestStep = steps[i];
      }
    }

    const oddsWithout = computeOddsExcluding(priorOdds, steps, strongestStep.id);
    const probWithoutLoadBearer = oddsToProb(oddsWithout);
    const flipsDecision =
      (finalProb >= threshold) !== (probWithoutLoadBearer >= threshold);

    loadBearing = {
      step: strongestStep,
      probWithoutLoadBearer,
      deltaIfRemoved: probWithoutLoadBearer - finalProb,
      flipsDecision,
    };
  }

  return {
    hypothesis: input.hypothesis,
    prior,
    threshold,
    priorOdds,
    thresholdOdds,
    allEvidenceMetrics,
    steps,
    activeCount: steps.length,
    mutedCount,
    noiseCount,
    finalOdds,
    finalProb,
    deltaFromPrior,
    isAboveThreshold,
    requiredLrToCross,
    requiredLrToOverturn,
    loadBearing,
  };
}

export function buildColdTruthLines(audit: BayesAuditResult): {
  noiseWarning: string | null;
  actionGuidance: string;
} {
  let noiseWarning: string | null = null;
  if (audit.noiseCount === 1) {
    noiseWarning =
      '1 clue is noise — it feels loud, but it happens almost as often even when your hunch is wrong.';
  } else if (audit.noiseCount > 1) {
    noiseWarning = `${audit.noiseCount} clues are noise — they feel loud, but they happen almost as often even when your hunch is wrong.`;
  }

  const thresholdPct = Math.round(audit.threshold * 100);
  const finalPct = Math.round(audit.finalProb * 100);

  let actionGuidance: string;
  if (audit.activeCount === 0) {
    actionGuidance = `No active clues yet. You're sitting right at your ${Math.round(
      audit.prior * 100
    )}% starting gut feeling against your ${thresholdPct}% line.`;
  } else if (!audit.isAboveThreshold) {
    const req = audit.requiredLrToCross ?? 1;
    const reqLabel = formatLr(Math.max(1.1, req));
    actionGuidance = `Hold off. You'd need one strong new clue that is at least ${reqLabel} more likely if TRUE than if FALSE to cross your ${thresholdPct}% line.`;
  } else {
    const req = audit.requiredLrToOverturn ?? 1;
    const reqLabel = formatLr(Math.max(1.1, req));
    actionGuidance = `Above your ${thresholdPct}% line (${finalPct}%). It would take one strong new clue that is at least ${reqLabel} more likely if FALSE than if TRUE to pull you back below it.`;
  }

  return { noiseWarning, actionGuidance };
}

export function formatBayesPlainTextBrief(
  data: BayesCaseData,
  timestamp?: string
): string {
  const audit = runBayesAudit(data);
  const priorPct = Math.round(audit.prior * 100);
  const finalPct = Math.round(audit.finalProb * 100);
  const deltaPct = finalPct - priorPct;
  const deltaSign = deltaPct > 0 ? '+' : '';
  const thresholdPct = Math.round(audit.threshold * 100);
  const statusLine = audit.isAboveThreshold
    ? `ABOVE ${thresholdPct}% ACT LINE`
    : `BELOW ${thresholdPct}% ACT LINE`;
  const { noiseWarning, actionGuidance } = buildColdTruthLines(audit);

  const lines: string[] = [
    'VERDICT — BAYES',
    timestamp ? `SAVED: ${new Date(timestamp).toLocaleString()}` : '',
    `HUNCH: ${data.hypothesis.trim() || 'Untitled hunch audit'}`,
    `RESULT: STARTED AT ${priorPct}% -> NOW ${finalPct}% (Δ ${deltaSign}${deltaPct}%) · ${statusLine}`,
    `FREQUENCY: True in ~${finalPct} of 100 identical situations.`,
    '',
    'CLUES:',
  ].filter((line, idx) => !(idx === 1 && line === ''));

  data.evidence.forEach((ev, index) => {
    const m = audit.allEvidenceMetrics[ev.id];
    const label = ev.label.trim() || `Clue ${index + 1}`;
    const muteTag = ev.muted ? ' [MUTED]' : '';
    lines.push(
      `  ${index + 1}. ${label} — ${m.badgeLabel} (If TRUE: ${Math.round(
        m.pGivenTrue * 100
      )}% / Anyway: ${Math.round(m.pGivenFalse * 100)}%)${muteTag}`
    );
  });

  lines.push('', 'VERDICT:');
  if (noiseWarning) lines.push(`  - ${noiseWarning}`);
  lines.push(`  - ${actionGuidance}`);

  if (audit.loadBearing) {
    const lbName =
      audit.loadBearing.step.label.trim() || `Clue ${audit.loadBearing.step.stepIndex}`;
    lines.push(
      `  - Biggest driver: "${lbName}" (if you misread it, your odds shift from ${finalPct}% to ${Math.round(
        audit.loadBearing.probWithoutLoadBearer * 100
      )}%).`
    );
  }

  return lines.join('\n');
}
