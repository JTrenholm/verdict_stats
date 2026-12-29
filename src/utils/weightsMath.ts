import type { WeightsCaseData, WeightsItem, WeightsOption } from '../types';

export type LogicStatus = 'solid' | 'drift' | 'clash';
export type LeadSafetyStatus = 'razor-thin' | 'flippable' | 'locked';

export interface PairDescriptor {
  pairKey: string;
  leftIndex: number;
  rightIndex: number;
  left: WeightsItem;
  right: WeightsItem;
  step: number;
  ratio: number;
}

export interface RankedWeightItem {
  id: string;
  label: string;
  rank: number;
  weight: number;
  pct: number;
  originalIndex: number;
}

export interface ContradictionPinpoint {
  pairKey: string;
  leftId: string;
  rightId: string;
  leftLabel: string;
  rightLabel: string;
  userStep: number;
  impliedStep: number;
  logResidual: number;
  pickedSummary: string;
  impliedSummary: string;
}

export interface CircularLoopFinding {
  items: [string, string, string];
  sentence: string;
}

export interface FlipMarginAnalysis {
  leaderId: string;
  leaderLabel: string;
  runnerUpId: string;
  runnerUpLabel: string;
  pairKey: string;
  /** Direction in the pairKey's own orientation (-1 or +1) that favors runner-up */
  stepDeltaPerClick: number;
  currentStep: number;
  /** Exact target step that flips #1 -> #2, or null if impossible on this single slider */
  flipTargetStep: number | null;
  /** Minimum number of 1-notch clicks needed on the #1 vs #2 slider to flip winner */
  clicksToFlip: number | null;
  leadStatus: LeadSafetyStatus;
  leadBadgeLabel: string;
  plainSummary: string;
}

export interface OptionFactorContribution {
  itemId: string;
  itemLabel: string;
  weight: number;
  rating: number;
  contribution: number;
}

export interface RankedOptionResult {
  id: string;
  label: string;
  rank: number;
  totalScore: number;
  marginOverNext: number;
  ratings: Record<string, number>;
  contributions: OptionFactorContribution[];
  originalIndex: number;
}

export interface OptionFlipCheck {
  kind: 'tie' | 'flippable' | 'locked';
  flippable: boolean;
  pointsNeeded: number | null;
  factorId: string | null;
  factorLabel: string | null;
  badgeLabel: string;
  actionText: string;
}

export interface OptionsScoreResult {
  rankedOptions: RankedOptionResult[];
  winner: RankedOptionResult;
  runnerUp: RankedOptionResult;
  marginPts: number;
  optionFlipCheck: OptionFlipCheck;
}

export interface WeightsAuditResult {
  title: string;
  itemCount: number;
  equalSplitPct: number;
  pairs: PairDescriptor[];
  ranked: RankedWeightItem[];
  weightsById: Record<string, number>;
  lambdaMax: number;
  ci: number;
  cr: number;
  logicStatus: LogicStatus;
  logicBadgeLabel: string;
  /** 10-segment consistency meter fill (10 = solid, lower = worse clash) */
  consistencySegments: number;
  leadGapPct: number;
  biggestClash: ContradictionPinpoint | null;
  circularLoop: CircularLoopFinding | null;
  flipMargin: FlipMarginAnalysis | null;
  /** Stage 2 option scoring (present when compareEnabled is true and >= 2 options exist) */
  optionsScore: OptionsScoreResult | null;
}

const SAATY_RI: Record<number, number> = {
  3: 0.58,
  4: 0.9,
  5: 1.12,
  6: 1.24,
};

const STEP_TO_VALUE: Record<number, number> = {
  [-4]: 9,
  [-3]: 7,
  [-2]: 5,
  [-1]: 3,
  [0]: 1,
  [1]: 1 / 3,
  [2]: 1 / 5,
  [3]: 1 / 7,
  [4]: 1 / 9,
};

const STEP_STRENGTH_WORD: Record<number, string> = {
  1: 'slightly',
  2: 'clearly',
  3: 'by a lot',
  4: 'massively',
};

export function makePairKey(idA: string, idB: string): string {
  return `${idA}__${idB}`;
}

export function clampStep(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 0;
  return Math.max(-4, Math.min(4, Math.round(raw)));
}

export function clampOptionRating(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 3;
  const clamped = Math.max(1, Math.min(5, raw));
  return Math.round(clamped * 10) / 10;
}

export function createDefaultOptions(items: WeightsItem[]): WeightsOption[] {
  const baseRatings: Record<string, number> = {};
  for (const item of items) {
    baseRatings[item.id] = 3;
  }
  return [
    { id: 'choice-a', label: '', ratings: { ...baseRatings } },
    { id: 'choice-b', label: '', ratings: { ...baseRatings } },
  ];
}

export function stepToRatio(step: number): number {
  const clamped = clampStep(step);
  return STEP_TO_VALUE[clamped] ?? 1;
}

export function ratioToNearestStep(ratio: number): number {
  let bestStep = 0;
  let bestDist = Infinity;
  const targetLog = Math.log(Math.max(ratio, 1e-6));
  for (let s = -4; s <= 4; s += 1) {
    const dist = Math.abs(Math.log(STEP_TO_VALUE[s]) - targetLog);
    if (dist < bestDist) {
      bestDist = dist;
      bestStep = s;
    }
  }
  return bestStep;
}

export function formatStepPill(step: number): string {
  const s = clampStep(step);
  if (s === 0) return 'TIED';
  const mag = Math.abs(s);
  const word =
    mag === 1
      ? 'SLIGHTLY'
      : mag === 2
      ? 'CLEARLY'
      : mag === 3
      ? 'MUCH MORE'
      : 'MASSIVELY';
  return s < 0 ? `<- ${word}` : `${word} ->`;
}

export function describePairChoice(
  step: number,
  leftLabel: string,
  rightLabel: string
): string {
  const s = clampStep(step);
  const left = leftLabel.trim() || 'Left';
  const right = rightLabel.trim() || 'Right';
  if (s === 0) return `${left} and ${right} tied`;
  const mag = Math.abs(s);
  const phrase = STEP_STRENGTH_WORD[mag] ?? 'clearly';
  if (s < 0) {
    return mag === 3
      ? `${left} over ${right} by a lot`
      : `${left} ${phrase} over ${right}`;
  }
  return mag === 3
    ? `${right} over ${left} by a lot`
    : `${right} ${phrase} over ${left}`;
}

export function getPairStep(
  comparisons: Record<string, number>,
  idA: string,
  idB: string
): number {
  const forward = comparisons[makePairKey(idA, idB)];
  if (typeof forward === 'number' && Number.isFinite(forward)) {
    return clampStep(forward);
  }
  const reverse = comparisons[makePairKey(idB, idA)];
  if (typeof reverse === 'number' && Number.isFinite(reverse)) {
    return clampStep(-reverse);
  }
  return 0;
}

function computeMatrixAndWeights(
  items: WeightsItem[],
  comparisons: Record<string, number>
): { matrix: number[][]; weights: number[] } {
  const n = items.length;
  const matrix: number[][] = Array.from({ length: n }, () =>
    Array.from({ length: n }, () => 1)
  );

  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      const step = getPairStep(comparisons, items[i].id, items[j].id);
      const val = stepToRatio(step);
      matrix[i][j] = val;
      matrix[j][i] = 1 / val;
    }
  }

  const geoMeans = matrix.map((row) => {
    let logSum = 0;
    for (let j = 0; j < n; j += 1) {
      logSum += Math.log(row[j]);
    }
    return Math.exp(logSum / n);
  });

  const sumGeo = geoMeans.reduce((acc, g) => acc + g, 0) || 1;
  const weights = geoMeans.map((g) => g / sumGeo);

  return { matrix, weights };
}

function findCircularLoop(
  items: WeightsItem[],
  matrix: number[][]
): CircularLoopFinding | null {
  const n = items.length;
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      for (let k = j + 1; k < n; k += 1) {
        const aName = items[i].label.trim() || `Item ${i + 1}`;
        const bName = items[j].label.trim() || `Item ${j + 1}`;
        const cName = items[k].label.trim() || `Item ${k + 1}`;

        // Check cycle i > j > k > i
        if (matrix[i][j] > 1 && matrix[j][k] > 1 && matrix[k][i] > 1) {
          return {
            items: [aName, bName, cName],
            sentence: `Circular loop: You picked ${aName} over ${bName}, ${bName} over ${cName}, yet ${cName} over ${aName}.`,
          };
        }
        // Check reverse cycle i > k > j > i
        if (matrix[i][k] > 1 && matrix[k][j] > 1 && matrix[j][i] > 1) {
          return {
            items: [aName, cName, bName],
            sentence: `Circular loop: You picked ${aName} over ${cName}, ${cName} over ${bName}, yet ${bName} over ${aName}.`,
          };
        }
      }
    }
  }
  return null;
}

function solveFlipMargin(
  items: WeightsItem[],
  comparisons: Record<string, number>,
  ranked: RankedWeightItem[]
): FlipMarginAnalysis | null {
  if (ranked.length < 2) return null;
  const leader = ranked[0];
  const runnerUp = ranked[1];

  // Canonical pairKey follows item order (lower index first)
  const leaderIsLeft = leader.originalIndex < runnerUp.originalIndex;
  const leftItem = leaderIsLeft ? items[leader.originalIndex] : items[runnerUp.originalIndex];
  const rightItem = leaderIsLeft ? items[runnerUp.originalIndex] : items[leader.originalIndex];
  const pairKey = makePairKey(leftItem.id, rightItem.id);
  const currentStep = getPairStep(comparisons, leftItem.id, rightItem.id);

  // Moving step toward runnerUp:
  // If leader is left, positive steps (+1) favor right (runnerUp).
  // If leader is right, negative steps (-1) favor left (runnerUp).
  const stepDeltaPerClick = leaderIsLeft ? 1 : -1;

  let clicksToFlip: number | null = null;
  let flipTargetStep: number | null = null;

  for (let clicks = 1; clicks <= 8; clicks += 1) {
    const candidateStep = currentStep + stepDeltaPerClick * clicks;
    if (candidateStep < -4 || candidateStep > 4) break;

    const testComparisons: Record<string, number> = {
      ...comparisons,
      [pairKey]: candidateStep,
    };
    const { weights } = computeMatrixAndWeights(items, testComparisons);
    const leaderW = weights[leader.originalIndex];
    const runnerW = weights[runnerUp.originalIndex];

    if (runnerW > leaderW + 1e-9) {
      clicksToFlip = clicks;
      flipTargetStep = candidateStep;
      break;
    }
  }

  let leadStatus: LeadSafetyStatus;
  let leadBadgeLabel: string;
  let plainSummary: string;

  const leaderName = leader.label.trim() || 'Option #1';
  const runnerName = runnerUp.label.trim() || 'Option #2';

  if (clicksToFlip === 1) {
    leadStatus = 'razor-thin';
    leadBadgeLabel = 'RAZOR-THIN LEAD';
    plainSummary = `Razor-thin lead: nudging "${leaderName} vs. ${runnerName}" by just 1 click flips the winner to ${runnerName}.`;
  } else if (clicksToFlip !== null && clicksToFlip <= 3) {
    leadStatus = 'flippable';
    leadBadgeLabel = 'FLIPPABLE LEAD';
    plainSummary = `Fragile lead: nudging "${leaderName} vs. ${runnerName}" by just ${clicksToFlip} clicks flips the winner to ${runnerName}.`;
  } else if (clicksToFlip !== null) {
    leadStatus = 'locked';
    leadBadgeLabel = 'LANDSLIDE LEAD';
    plainSummary = `Strong lead: it would take ${clicksToFlip} clicks toward ${runnerName} on their head-to-head slider to knock ${leaderName} out of #1.`;
  } else {
    leadStatus = 'locked';
    leadBadgeLabel = 'LANDSLIDE LEAD';
    plainSummary = `Locked in: even maxing out "${runnerName}" head-to-head can't knock ${leaderName} out of #1.`;
  }

  return {
    leaderId: leader.id,
    leaderLabel: leaderName,
    runnerUpId: runnerUp.id,
    runnerUpLabel: runnerName,
    pairKey,
    stepDeltaPerClick,
    currentStep,
    flipTargetStep,
    clicksToFlip,
    leadStatus,
    leadBadgeLabel,
    plainSummary,
  };
}

export function scoreOptions(
  rankedItems: RankedWeightItem[],
  options: WeightsOption[]
): OptionsScoreResult | null {
  if (rankedItems.length === 0 || options.length < 2) return null;

  const computed: RankedOptionResult[] = options
    .slice(0, 4)
    .map((opt, idx) => {
      const label = opt.label.trim() || `Option ${String.fromCharCode(65 + idx)}`;
      const cleanRatings: Record<string, number> = {};
      let totalScore = 0;
      const contributions: OptionFactorContribution[] = rankedItems.map((item) => {
        const rating = clampOptionRating(opt.ratings?.[item.id]);
        cleanRatings[item.id] = rating;
        const contribution = item.weight * rating * 20;
        totalScore += contribution;
        return {
          itemId: item.id,
          itemLabel: item.label,
          weight: item.weight,
          rating,
          contribution,
        };
      });

      return {
        id: opt.id,
        label,
        rank: 0,
        totalScore,
        marginOverNext: 0,
        ratings: cleanRatings,
        contributions,
        originalIndex: idx,
      };
    })
    .sort((a, b) => b.totalScore - a.totalScore || a.originalIndex - b.originalIndex)
    .map((entry, idx, arr) => ({
      ...entry,
      rank: idx + 1,
      marginOverNext:
        idx < arr.length - 1
          ? Math.max(0, entry.totalScore - arr[idx + 1].totalScore)
          : 0,
    }));

  const winner = computed[0];
  const runnerUp = computed[1];
  const delta = winner.totalScore - runnerUp.totalScore;

  let optionFlipCheck: OptionFlipCheck;

  if (delta < 0.05) {
    optionFlipCheck = {
      kind: 'tie',
      flippable: true,
      pointsNeeded: 0,
      factorId: null,
      factorLabel: null,
      badgeLabel: 'DEAD HEAT — TRUE COIN FLIP',
      actionText: `Dead heat — ${winner.label} and ${runnerUp.label} are a true coin flip at ${Math.round(
        winner.totalScore
      )} / 100. Pick whichever is easier to reverse.`,
    };
  } else {
    let best: {
      k: number;
      factorId: string;
      factorLabel: string;
      canRaiseRunner: boolean;
      canLowerLeader: boolean;
      weight: number;
    } | null = null;

    for (const item of rankedItems) {
      const perPointDelta = 20 * item.weight;
      if (perPointDelta <= 1e-9) continue;

      const kNeeded = Math.floor((delta + 1e-6) / perPointDelta) + 1;
      if (kNeeded < 1 || kNeeded > 4) continue;

      const runnerRating = runnerUp.ratings[item.id] ?? 3;
      const leaderRating = winner.ratings[item.id] ?? 3;
      const canRaiseRunner = runnerRating + kNeeded <= 5;
      const canLowerLeader = leaderRating - kNeeded >= 1;

      if (!canRaiseRunner && !canLowerLeader) continue;

      if (
        !best ||
        kNeeded < best.k ||
        (kNeeded === best.k && item.weight > best.weight)
      ) {
        best = {
          k: kNeeded,
          factorId: item.id,
          factorLabel: item.label,
          canRaiseRunner,
          canLowerLeader,
          weight: item.weight,
        };
      }
    }

    if (best) {
      const ptWord = best.k === 1 ? 'point' : 'points';
      let actionText: string;
      if (best.canRaiseRunner && best.canLowerLeader) {
        actionText = `Close call: ${runnerUp.label} overtakes ${winner.label} if ${runnerUp.label} is just +${best.k} ${ptWord} better on "${best.factorLabel}" (or ${winner.label} is -${best.k} ${ptWord} worse).`;
      } else if (best.canRaiseRunner) {
        actionText = `Close call: ${runnerUp.label} overtakes ${winner.label} if ${runnerUp.label} is just +${best.k} ${ptWord} better on "${best.factorLabel}".`;
      } else {
        actionText = `Close call: ${runnerUp.label} overtakes ${winner.label} if ${winner.label} is just -${best.k} ${ptWord} worse on "${best.factorLabel}".`;
      }

      optionFlipCheck = {
        kind: 'flippable',
        flippable: true,
        pointsNeeded: best.k,
        factorId: best.factorId,
        factorLabel: best.factorLabel,
        badgeLabel: best.k === 1 ? '1-POINT FLIP' : `${best.k}-POINT FLIP`,
        actionText,
      };
    } else {
      optionFlipCheck = {
        kind: 'locked',
        flippable: false,
        pointsNeeded: null,
        factorId: null,
        factorLabel: null,
        badgeLabel: 'LOCKED WINNER',
        actionText: `Locked winner: no single rating change on any factor can knock ${winner.label} out of #1.`,
      };
    }
  }

  return {
    rankedOptions: computed,
    winner,
    runnerUp,
    marginPts: delta,
    optionFlipCheck,
  };
}

export function runWeightsAudit(input: WeightsCaseData): WeightsAuditResult {
  const safeItems: WeightsItem[] =
    input.items.length >= 3
      ? input.items.slice(0, 6)
      : [
          ...input.items,
          ...Array.from({ length: 3 - input.items.length }, (_, i) => ({
            id: `item-pad-${i + 1}`,
            label: `Option ${input.items.length + i + 1}`,
          })),
        ];

  const n = safeItems.length;
  const { matrix, weights } = computeMatrixAndWeights(
    safeItems,
    input.comparisons
  );

  // Build normalized pair descriptors
  const pairs: PairDescriptor[] = [];
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      const pairKey = makePairKey(safeItems[i].id, safeItems[j].id);
      const step = getPairStep(input.comparisons, safeItems[i].id, safeItems[j].id);
      pairs.push({
        pairKey,
        leftIndex: i,
        rightIndex: j,
        left: safeItems[i],
        right: safeItems[j],
        step,
        ratio: matrix[i][j],
      });
    }
  }

  // Lambda max, CI, and CR using Saaty Random Index
  let lambdaSum = 0;
  for (let i = 0; i < n; i += 1) {
    let aw = 0;
    for (let j = 0; j < n; j += 1) {
      aw += matrix[i][j] * weights[j];
    }
    lambdaSum += aw / Math.max(weights[i], 1e-12);
  }
  const lambdaMax = lambdaSum / n;
  const ci = n > 1 ? Math.max(0, (lambdaMax - n) / (n - 1)) : 0;
  const ri = SAATY_RI[n] ?? 0;
  const cr = ri > 0 ? ci / ri : 0;

  let logicStatus: LogicStatus;
  let logicBadgeLabel: string;
  if (cr <= 0.1) {
    logicStatus = 'solid';
    logicBadgeLabel = 'LOGIC SOLID';
  } else if (cr <= 0.2) {
    logicStatus = 'drift';
    logicBadgeLabel = 'SLIGHT CLASH';
  } else {
    logicStatus = 'clash';
    logicBadgeLabel = 'SELF-CONTRADICTION';
  }

  // Map CR [0..0.35] onto 10 crisp segments (10 = perfectly solid, 1 = severe contradiction)
  const consistencySegments = Math.max(
    1,
    Math.min(10, Math.round(10 - (cr / 0.35) * 9))
  );

  const weightsById: Record<string, number> = {};
  safeItems.forEach((item, idx) => {
    weightsById[item.id] = weights[idx];
  });

  const ranked: RankedWeightItem[] = safeItems
    .map((item, idx) => ({
      id: item.id,
      label: item.label.trim() || `Priority ${idx + 1}`,
      rank: 0,
      weight: weights[idx],
      pct: Math.round(weights[idx] * 100),
      originalIndex: idx,
    }))
    .sort((a, b) => b.weight - a.weight || a.originalIndex - b.originalIndex)
    .map((entry, sortedIdx) => ({
      ...entry,
      rank: sortedIdx + 1,
    }));

  const leadGapPct =
    ranked.length >= 2 ? (ranked[0].weight - ranked[1].weight) * 100 : 0;

  // Find single biggest contradiction by log-residual |ln(A[i][j]) - ln(w[i]/w[j])|
  let biggestClash: ContradictionPinpoint | null = null;
  let maxResidual = -1;

  for (const pair of pairs) {
    const impliedRatio =
      weights[pair.leftIndex] / Math.max(weights[pair.rightIndex], 1e-12);
    const residual = Math.abs(Math.log(pair.ratio) - Math.log(impliedRatio));
    if (residual > maxResidual) {
      maxResidual = residual;
      const impliedStep = ratioToNearestStep(impliedRatio);
      const leftLabel = pair.left.label.trim() || `Priority ${pair.leftIndex + 1}`;
      const rightLabel = pair.right.label.trim() || `Priority ${pair.rightIndex + 1}`;
      biggestClash = {
        pairKey: pair.pairKey,
        leftId: pair.left.id,
        rightId: pair.right.id,
        leftLabel,
        rightLabel,
        userStep: pair.step,
        impliedStep,
        logResidual: residual,
        pickedSummary: describePairChoice(pair.step, leftLabel, rightLabel),
        impliedSummary: describePairChoice(impliedStep, leftLabel, rightLabel),
      };
    }
  }

  const circularLoop = findCircularLoop(safeItems, matrix);
  const flipMargin = solveFlipMargin(safeItems, input.comparisons, ranked);
  const optionsScore =
    input.compareEnabled && input.options && input.options.length >= 2
      ? scoreOptions(ranked, input.options)
      : null;

  return {
    title: input.title,
    itemCount: n,
    equalSplitPct: 100 / n,
    pairs,
    ranked,
    weightsById,
    lambdaMax,
    ci,
    cr,
    logicStatus,
    logicBadgeLabel,
    consistencySegments,
    leadGapPct,
    biggestClash,
    circularLoop,
    flipMargin,
    optionsScore,
  };
}

export function buildWeightsVerdict(audit: WeightsAuditResult): {
  hasIssue: boolean;
  headline: string;
  detail: string;
} {
  const hasIssue = audit.cr > 0.1 || audit.circularLoop !== null;
  const top = audit.ranked[0];
  const bottom = audit.ranked[audit.ranked.length - 1];

  if (hasIssue) {
    const clash = audit.biggestClash;
    const headline = audit.circularLoop
      ? audit.circularLoop.sentence
      : `Your answers clash most on "${clash?.leftLabel} vs. ${clash?.rightLabel}".`;

    const detail = clash
      ? `On "${clash.leftLabel} vs. ${clash.rightLabel}", you picked ${clash.pickedSummary}, but your other trade-offs point toward ${clash.impliedSummary}.`
      : 'Tighten your most conflicting head-to-head slider to lock in clean priorities.';

    return { hasIssue: true, headline, detail };
  }

  const allTied = audit.ranked.every(
    (item) => Math.abs(item.weight - 1 / audit.itemCount) < 0.005
  );
  if (allTied) {
    return {
      hasIssue: false,
      headline: 'Everything is currently tied.',
      detail:
        'Slide a few head-to-head trade-offs below to force your real #1 priority to the surface.',
    };
  }

  const gapRounded = Math.round(audit.leadGapPct);
  const runner = audit.ranked[1];
  const headline = `${top.label} clearly runs the show at ${top.pct}% (+${gapRounded}% ahead of ${runner.label}).`;
  const detail = `You're giving "${bottom.label}" only ${bottom.pct}% — stop pretending it's a top priority or change your trade-offs.`;

  return { hasIssue: false, headline, detail };
}

export function formatWeightsPlainTextBrief(
  data: WeightsCaseData,
  timestamp?: string
): string {
  const audit = runWeightsAudit(data);
  const verdict = buildWeightsVerdict(audit);
  const lines: string[] = [
    'VERDICT — WEIGHTS',
    timestamp ? `SAVED: ${new Date(timestamp).toLocaleString()}` : '',
    `TOPIC: ${data.title.trim() || 'Untitled priority audit'}`,
    `STATUS: ${audit.logicBadgeLabel}${
      audit.flipMargin ? ` · ${audit.flipMargin.leadBadgeLabel}` : ''
    }`,
    '',
    'TRUE RANKING:',
  ].filter((line, idx) => !(idx === 1 && line === ''));

  audit.ranked.forEach((item) => {
    lines.push(`  #${item.rank} ${item.label} — ${item.pct}%`);
  });

  if (audit.optionsScore) {
    const { rankedOptions, optionFlipCheck } = audit.optionsScore;
    lines.push('', 'OPTION SCORES:');
    rankedOptions.forEach((opt) => {
      const tag = opt.rank === 1 ? ' [WINNER]' : '';
      lines.push(
        `  #${opt.rank} ${opt.label} — ${Math.round(opt.totalScore)} / 100${tag}`
      );
    });
    lines.push(`  - Option flip check: ${optionFlipCheck.actionText}`);
  }

  lines.push('', 'COLD TRUTH:', `  - ${verdict.headline}`, `  - ${verdict.detail}`);

  if (audit.flipMargin) {
    lines.push(`  - Priority flip check: ${audit.flipMargin.plainSummary}`);
  }

  return lines.join('\n');
}
