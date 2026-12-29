import type {
  DoeCaseData,
  DoeMode,
  DoeTotalTrials,
  DoeTrial,
} from '../types';

export type DoeComboKey = '00' | '10' | '01' | '11';

export type DoeStatus =
  | 'collecting'
  | 'noise'
  | 'synergy'
  | 'clash'
  | 'both'
  | 'single'
  | 'none';

export type DoeLiftSize = 'tiny' | 'noticeable' | 'big';

export interface DoeComboStat {
  key: DoeComboKey;
  aOn: boolean;
  bOn: boolean;
  label: string;
  shortLabel: string;
  count: number;
  mean: number | null;
  scores: number[];
  isBest: boolean;
}

export interface DoeAnalysisResult {
  mode: DoeMode;
  tweakALabel: string;
  tweakBLabel: string;
  metricName: string;
  metricUnit: string;
  higherIsBetter: boolean;
  totalTrials: DoeTotalTrials;
  completedCount: number;
  nextUnloggedIndex: number | null;
  combos: DoeComboStat[];
  comboMap: Record<DoeComboKey, DoeComboStat | null>;
  mean00: number | null;
  mean10: number | null;
  mean01: number | null;
  mean11: number | null;
  /** Positive always means better (accounts for higherIsBetter) */
  mainA: number;
  /** Positive always means better (accounts for higherIsBetter) */
  mainB: number;
  /** Positive = tweaks amplify each other; Negative = tweaks cancel/clash */
  interaction: number;
  /** Empirical chance-of-luck rate from 2,000 deterministic shuffles [0..1], or null if incomplete */
  luckChance: number | null;
  luckConfidenceLabel: string;
  liftSize: DoeLiftSize;
  status: DoeStatus;
  statusBadge: string;
  headline: string;
  bestComboKey: DoeComboKey | null;
  bestComboLabel: string;
  /** Directional average improvement over NEITHER (positive = better) */
  bestVsBaselineDelta: number | null;
  /** Raw signed difference (bestMean - baselineMean) in metric units */
  bestVsBaselineRawDelta: number | null;
  /** Plain-English 2-sentence Cold Truth & next move */
  coldTruthPrimary: string;
  coldTruthSecondary: string;
  /** Plain-English 1-line interpretation of the interaction chart */
  interactionTakeaway: string;
}

export const DOE_SHUFFLE_RUNS = 2000;

/** Deterministic Mulberry32 PRNG */
function createMulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleInPlace<T>(arr: T[], rng: () => number): T[] {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export function sanitizeTotalTrials(raw: unknown): DoeTotalTrials {
  if (raw === 12 || raw === 16) return raw;
  return 8;
}

/**
 * Generates a balanced randomized-block trial schedule so day-of-week
 * trends or fatigue never skew one setup over another.
 */
export function generateFairSchedule(
  mode: DoeMode,
  totalTrials: DoeTotalTrials,
  seed: number
): DoeTrial[] {
  const rng = createMulberry32(seed || 101);
  const trials: DoeTrial[] = [];

  if (mode === 'two_tweaks') {
    const blockCount = Math.max(2, Math.floor(totalTrials / 4));
    for (let b = 0; b < blockCount; b += 1) {
      const block: Array<{ aOn: boolean; bOn: boolean }> = [
        { aOn: false, bOn: false },
        { aOn: true, bOn: false },
        { aOn: false, bOn: true },
        { aOn: true, bOn: true },
      ];
      shuffleInPlace(block, rng);
      for (const cell of block) {
        trials.push({
          index: trials.length + 1,
          aOn: cell.aOn,
          bOn: cell.bOn,
          score: null,
        });
      }
    }
  } else {
    const pairCount = Math.max(4, Math.floor(totalTrials / 2));
    for (let p = 0; p < pairCount; p += 1) {
      const pair: Array<{ aOn: boolean; bOn: boolean }> = [
        { aOn: false, bOn: false },
        { aOn: true, bOn: false },
      ];
      shuffleInPlace(pair, rng);
      for (const cell of pair) {
        trials.push({
          index: trials.length + 1,
          aOn: cell.aOn,
          bOn: false,
          score: null,
        });
      }
    }
  }

  return trials;
}

export function getComboKey(mode: DoeMode, aOn: boolean, bOn: boolean): DoeComboKey {
  if (mode === 'one_tweak') {
    return aOn ? '10' : '00';
  }
  if (!aOn && !bOn) return '00';
  if (aOn && !bOn) return '10';
  if (!aOn && bOn) return '01';
  return '11';
}

export function formatDoeMetric(value: number, unit: string): string {
  if (!Number.isFinite(value)) return '0';
  const rounded = Math.round(value * 10) / 10;
  const numStr = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  const trimmedUnit = unit.trim();
  if (!trimmedUnit) return numStr;
  if (trimmedUnit.startsWith('/') || trimmedUnit === '%') {
    return `${numStr}${trimmedUnit}`;
  }
  return `${numStr} ${trimmedUnit}`;
}

export function formatDoeDelta(delta: number, unit: string): string {
  if (!Number.isFinite(delta)) return '0';
  const rounded = Math.round(delta * 10) / 10;
  const sign = rounded > 0 ? '+' : '';
  const numStr = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  const trimmedUnit = unit.trim();
  if (!trimmedUnit) return `${sign}${numStr}`;
  if (trimmedUnit.startsWith('/') || trimmedUnit === '%') {
    return `${sign}${numStr}${trimmedUnit}`;
  }
  return `${sign}${numStr} ${trimmedUnit}`;
}

function hashObservedForSeed(scores: number[], baseSeed: number): number {
  let h = (baseSeed ^ 0x9e3779b9) >>> 0;
  for (let i = 0; i < scores.length; i += 1) {
    const scaled = Math.round(scores[i] * 100);
    h = Math.imul(h ^ (scaled + i * 31), 0x85ebca6b) >>> 0;
  }
  return h || 4242;
}

/**
 * Between-group signal score: sum_g (sum_g^2 / count_g).
 * Because grand mean and total sum of squares are invariant under permutation,
 * this statistic is strictly equivalent to the exact between-group F-ratio
 * while running in O(N) time and accurately detecting 2-high / 2-low clashes.
 */
function computeBetweenGroupStat(
  scores: number[],
  groupIndices: number[],
  groupCount: number
): number {
  const sums = new Float64Array(groupCount);
  const counts = new Int32Array(groupCount);
  let totalSum = 0;
  for (let i = 0; i < scores.length; i += 1) {
    const g = groupIndices[i];
    sums[g] += scores[i];
    counts[g] += 1;
    totalSum += scores[i];
  }
  const n = scores.length;
  if (n <= 1) return 0;
  let sumSqOverN = 0;
  for (let g = 0; g < groupCount; g += 1) {
    if (counts[g] > 0) {
      sumSqOverN += (sums[g] * sums[g]) / counts[g];
    }
  }
  const ssb = sumSqOverN - (totalSum * totalSum) / n;
  return ssb > 0 ? ssb : 0;
}

function runEmpiricalLuckCheck(
  scores: number[],
  groupIndices: number[],
  groupCount: number,
  seed: number,
  runs: number = DOE_SHUFFLE_RUNS
): number {
  const observed = computeBetweenGroupStat(scores, groupIndices, groupCount);
  if (observed <= 1e-9) return 1;

  const rng = createMulberry32(hashObservedForSeed(scores, seed));
  const work = [...scores];
  let extremeCount = 0;

  for (let r = 0; r < runs; r += 1) {
    shuffleInPlace(work, rng);
    const stat = computeBetweenGroupStat(work, groupIndices, groupCount);
    if (stat >= observed - 1e-9) {
      extremeCount += 1;
    }
  }

  return extremeCount / runs;
}

export function analyzeDoe(
  input: DoeCaseData,
  recheckOffset: number = 0
): DoeAnalysisResult {
  const mode: DoeMode = input.mode === 'one_tweak' ? 'one_tweak' : 'two_tweaks';
  const tweakALabel = input.tweakA.trim() || 'Tweak A';
  const tweakBLabel = input.tweakB.trim() || 'Tweak B';
  const metricName = input.metricName.trim() || 'Daily Score';
  const metricUnit = input.metricUnit.trim();
  const higherIsBetter = input.higherIsBetter !== false;
  const totalTrials = sanitizeTotalTrials(input.totalTrials);
  const dir = higherIsBetter ? 1 : -1;

  const activeKeys: DoeComboKey[] =
    mode === 'two_tweaks' ? ['00', '10', '01', '11'] : ['00', '10'];

  const bucketScores: Record<DoeComboKey, number[]> = {
    '00': [],
    '10': [],
    '01': [],
    '11': [],
  };

  let completedCount = 0;
  let nextUnloggedIndex: number | null = null;

  const observedScores: number[] = [];
  const observedGroupIndices: number[] = [];

  for (const trial of input.trials) {
    if (typeof trial.score === 'number' && Number.isFinite(trial.score)) {
      completedCount += 1;
      const key = getComboKey(mode, trial.aOn, trial.bOn);
      bucketScores[key].push(trial.score);
      const groupIdx = activeKeys.indexOf(key);
      if (groupIdx >= 0) {
        observedScores.push(trial.score);
        observedGroupIndices.push(groupIdx);
      }
    } else if (nextUnloggedIndex === null) {
      nextUnloggedIndex = trial.index;
    }
  }

  const labelForKey = (key: DoeComboKey): { label: string; shortLabel: string } => {
    if (mode === 'one_tweak') {
      return key === '10'
        ? { label: `With ${tweakALabel}`, shortLabel: `${tweakALabel.toUpperCase()} ON` }
        : { label: `Without ${tweakALabel}`, shortLabel: 'NORMAL DAY' };
    }
    if (key === '00') return { label: 'Neither On', shortLabel: 'NEITHER' };
    if (key === '10') return { label: `Only ${tweakALabel}`, shortLabel: `ONLY ${tweakALabel.toUpperCase()}` };
    if (key === '01') return { label: `Only ${tweakBLabel}`, shortLabel: `ONLY ${tweakBLabel.toUpperCase()}` };
    return { label: 'Both On', shortLabel: 'BOTH ON' };
  };

  const meanOf = (vals: number[]): number | null => {
    if (vals.length === 0) return null;
    let sum = 0;
    for (let i = 0; i < vals.length; i += 1) sum += vals[i];
    return sum / vals.length;
  };

  const rawCombos: DoeComboStat[] = activeKeys.map((key) => {
    const scores = bucketScores[key];
    const { label, shortLabel } = labelForKey(key);
    return {
      key,
      aOn: key === '10' || key === '11',
      bOn: key === '01' || key === '11',
      label,
      shortLabel,
      count: scores.length,
      mean: meanOf(scores),
      scores,
      isBest: false,
    };
  });

  // Identify best combo (accounting for higherIsBetter) among combos with >= 1 score
  let bestCombo: DoeComboStat | null = null;
  for (const c of rawCombos) {
    if (c.mean === null) continue;
    if (bestCombo === null || bestCombo.mean === null) {
      bestCombo = c;
    } else if (dir * c.mean > dir * bestCombo.mean + 1e-9) {
      bestCombo = c;
    }
  }

  const combos = rawCombos.map((c) => ({
    ...c,
    isBest: bestCombo !== null && c.key === bestCombo.key,
  }));

  const comboMap: Record<DoeComboKey, DoeComboStat | null> = {
    '00': combos.find((c) => c.key === '00') ?? null,
    '10': combos.find((c) => c.key === '10') ?? null,
    '01': combos.find((c) => c.key === '01') ?? null,
    '11': combos.find((c) => c.key === '11') ?? null,
  };

  const mean00 = comboMap['00']?.mean ?? null;
  const mean10 = comboMap['10']?.mean ?? null;
  const mean01 = comboMap['01']?.mean ?? null;
  const mean11 = comboMap['11']?.mean ?? null;

  const everyComboHasOne = combos.every((c) => c.count >= 1);
  const everyComboHasTwo = combos.every((c) => c.count >= 2);

  // Directional lifts (positive always means better)
  let mainA = 0;
  let mainB = 0;
  let interaction = 0;

  if (mode === 'one_tweak') {
    if (mean00 !== null && mean10 !== null) {
      mainA = dir * (mean10 - mean00);
    }
  } else if (
    mean00 !== null &&
    mean10 !== null &&
    mean01 !== null &&
    mean11 !== null
  ) {
    mainA = dir * (((mean10 - mean00) + (mean11 - mean01)) / 2);
    mainB = dir * (((mean01 - mean00) + (mean11 - mean10)) / 2);
    interaction = dir * ((mean11 - mean01) - (mean10 - mean00));
  }

  // Empirical luck rate (2,000 deterministic shuffles) once every combo has >= 1 logged day
  const luckChance = everyComboHasOne
    ? runEmpiricalLuckCheck(
        observedScores,
        observedGroupIndices,
        activeKeys.length,
        (input.seed || 101) + recheckOffset * 7919
      )
    : null;

  // Pooled within-combo SD for lift-size classification
  let withinSS = 0;
  let withinDf = 0;
  for (const c of combos) {
    if (c.mean !== null && c.scores.length > 1) {
      for (const s of c.scores) {
        const diff = s - c.mean;
        withinSS += diff * diff;
      }
      withinDf += c.scores.length - 1;
    }
  }
  const pooledSd = withinDf > 0 ? Math.sqrt(withinSS / withinDf) : 0;

  const validMeans = combos
    .map((c) => c.mean)
    .filter((m): m is number => m !== null);
  const overallSpread =
    validMeans.length >= 2
      ? Math.max(...validMeans) - Math.min(...validMeans)
      : 0;

  const bestVsBaselineDelta =
    bestCombo !== null && bestCombo.mean !== null && mean00 !== null
      ? dir * (bestCombo.mean - mean00)
      : null;
  const bestVsBaselineRawDelta =
    bestCombo !== null && bestCombo.mean !== null && mean00 !== null
      ? bestCombo.mean - mean00
      : null;

  const standardizedEffect =
    pooledSd > 1e-9
      ? overallSpread / pooledSd
      : overallSpread > 1e-9
      ? 2.0
      : 0;

  const liftSize: DoeLiftSize =
    standardizedEffect < 0.35
      ? 'tiny'
      : standardizedEffect < 0.8
      ? 'noticeable'
      : 'big';

  // Plain-English verdict classification
  let status: DoeStatus;
  let statusBadge: string;
  let headline: string;
  let coldTruthPrimary: string;
  let coldTruthSecondary: string;

  const bestComboLabel = bestCombo ? bestCombo.shortLabel : 'UNDECIDED';
  const luckPct = luckChance !== null ? Math.round(luckChance * 100) : null;
  const luckConfidenceLabel =
    luckChance === null
      ? 'STILL COLLECTING'
      : luckChance <= 0.05
      ? 'VERY LOW CHANCE OF LUCK'
      : luckChance <= 0.15
      ? 'LOW CHANCE OF LUCK'
      : 'HIGH CHANCE OF LUCK';

  if (!everyComboHasTwo) {
    const missingCombos = combos.filter((c) => c.count < 2);
    const daysStillNeeded = missingCombos.reduce(
      (sum, c) => sum + (2 - c.count),
      0
    );
    status = 'collecting';
    statusBadge = 'NEED MORE DAYS';
    headline =
      completedCount === 0
        ? 'LOG DAY 1 TO START'
        : `EARLY LEADER: ${bestComboLabel}`;
    coldTruthPrimary = `Too early to call. You still need at least ${daysStillNeeded} more logged ${
      daysStillNeeded === 1 ? 'day' : 'days'
    } so every setup has at least 2 real trials.`;
    coldTruthSecondary =
      'Follow the scrambled schedule below — skipping ahead or cherry-picking good days fools the math.';
  } else if (luckChance !== null && luckChance > 0.15) {
    status = 'noise';
    statusBadge = 'LOOKS LIKE RANDOM LUCK';
    headline = 'NO CLEAR WINNER YET';
    coldTruthPrimary = `Right now the gap looks like normal day-to-day noise (random luck could easily produce this about ${luckPct}% of the time).`;
    coldTruthSecondary =
      totalTrials < 16
        ? 'Either switch to a 12- or 16-day sprint to get a cleaner signal, or drop these tweaks and test a bolder change.'
        : 'After a full run, the gap is still indistinguishable from random swings — drop these tweaks and try a bigger lever.';
  } else if (mode === 'one_tweak') {
    if (mainA > 0 && liftSize !== 'tiny') {
      status = 'single';
      statusBadge = 'TWEAK WORKS';
      headline = `KEEP: ${tweakALabel.toUpperCase()}`;
      coldTruthPrimary = `${tweakALabel} delivered a ${liftSize} lift of ${formatDoeDelta(
        mainA,
        metricUnit
      )} on ${metricName} compared to normal days.`;
      coldTruthSecondary = `Keep ${tweakALabel} in your routine — random luck only creates a gap this big about ${luckPct}% of the time.`;
    } else {
      status = 'none';
      statusBadge = 'DROP IT — NO REAL LIFT';
      headline = `SKIP: ${tweakALabel.toUpperCase()}`;
      coldTruthPrimary =
        mainA < 0
          ? `${tweakALabel} actually made ${metricName} worse by ${formatDoeDelta(
              mainA,
              metricUnit
            )} compared to normal days.`
          : `${tweakALabel} barely moved ${metricName} at all.`;
      coldTruthSecondary = `Drop ${tweakALabel} and save your willpower for a tweak that actually moves the needle.`;
    }
  } else {
    // Two-tweak classification
    const absInt = Math.abs(interaction);
    const absA = Math.abs(mainA);
    const absB = Math.abs(mainB);
    const maxMain = Math.max(absA, absB, 1e-6);
    const isStrongInteraction =
      absInt >= 0.75 * maxMain && absInt >= 0.3 * Math.max(overallSpread, 1e-6);

    if (isStrongInteraction && interaction > 0 && bestCombo?.key === '11') {
      status = 'synergy';
      statusBadge = 'THEY TEAM UP — USE BOTH';
      headline = 'BEST SETUP: BOTH ON';
      coldTruthPrimary = `Neither ${tweakALabel} nor ${tweakBLabel} does much alone, but combining both adds ${formatDoeDelta(
        bestVsBaselineDelta ?? 0,
        metricUnit
      )} over neither.`;
      coldTruthSecondary = `Keep BOTH together — doing only one misses the hidden team-up effect (only ~${luckPct}% chance this is luck).`;
    } else if (isStrongInteraction && interaction < 0) {
      status = 'clash';
      statusBadge = 'THEY CLASH — PICK JUST ONE';
      headline = `BEST SETUP: ${bestComboLabel}`;
      coldTruthPrimary = `${tweakALabel} and ${tweakBLabel} cancel each other out when stacked together — doing both scores worse than picking the single best one.`;
      coldTruthSecondary = `Stick to ${bestCombo?.label ?? bestComboLabel} alone and drop the extra effort of stacking both.`;
    } else if (
      mainA > 0 &&
      mainB > 0 &&
      Math.min(mainA, mainB) >= 0.35 * maxMain &&
      bestCombo?.key === '11'
    ) {
      status = 'both';
      statusBadge = 'BOTH HELP — KEEP BOTH';
      headline = 'BEST SETUP: BOTH ON';
      coldTruthPrimary = `Both tweaks pull their weight: ${tweakALabel} averages ${formatDoeDelta(
        mainA,
        metricUnit
      )} and ${tweakBLabel} adds ${formatDoeDelta(mainB, metricUnit)}.`;
      coldTruthSecondary = `Keep both habits running together for a combined ${formatDoeDelta(
        bestVsBaselineDelta ?? 0,
        metricUnit
      )} gain over baseline.`;
    } else if (bestCombo && (bestCombo.key === '10' || bestCombo.key === '01' || (bestCombo.key === '11' && (mainA > 0 || mainB > 0)))) {
      const winnerTweak = mainA >= mainB ? tweakALabel : tweakBLabel;
      const loserTweak = mainA >= mainB ? tweakBLabel : tweakALabel;
      const winnerLift = Math.max(mainA, mainB);
      status = 'single';
      statusBadge = 'ONLY ONE ACTUALLY WORKS';
      headline = `KEEP: ${winnerTweak.toUpperCase()}`;
      coldTruthPrimary = `${winnerTweak} is doing the heavy lifting (${formatDoeDelta(
        winnerLift,
        metricUnit
      )} average lift), while ${loserTweak} adds almost nothing.`;
      coldTruthSecondary = `Keep ${winnerTweak} and drop ${loserTweak} — you'll get the upside with half the friction.`;
    } else {
      status = 'none';
      statusBadge = 'DROP BOTH — NO REAL LIFT';
      headline = 'BEST SETUP: NEITHER';
      coldTruthPrimary = `Neither ${tweakALabel} nor ${tweakBLabel} beat your normal baseline on ${metricName}.`;
      coldTruthSecondary =
        'Drop both tweaks immediately — no reason to keep habits that don’t pay off in real life.';
    }
  }

  // Plain-English 1-line explanation for Interaction Chart
  let interactionTakeaway: string;
  if (mode !== 'two_tweaks') {
    interactionTakeaway = '';
  } else if (
    mean00 === null ||
    mean10 === null ||
    mean01 === null ||
    mean11 === null
  ) {
    interactionTakeaway =
      'Log at least one day in all 4 setups to see whether these two tweaks team up or clash.';
  } else {
    const absInt = Math.abs(interaction);
    const threshold = Math.max(0.25 * overallSpread, 0.3);
    if (absInt >= threshold && interaction > 0) {
      interactionTakeaway =
        'Lines split apart sharply — these two tweaks boost each other when used together.';
    } else if (absInt >= threshold && interaction < 0) {
      interactionTakeaway =
        'Lines pinch or cross — these two tweaks clash and cancel each other out.';
    } else {
      interactionTakeaway =
        'Lines run nearly parallel — each tweak acts on its own with no hidden combo effect.';
    }
  }

  return {
    mode,
    tweakALabel,
    tweakBLabel,
    metricName,
    metricUnit,
    higherIsBetter,
    totalTrials,
    completedCount,
    nextUnloggedIndex,
    combos,
    comboMap,
    mean00,
    mean10,
    mean01,
    mean11,
    mainA,
    mainB,
    interaction,
    luckChance,
    luckConfidenceLabel,
    liftSize,
    status,
    statusBadge,
    headline,
    bestComboKey: bestCombo?.key ?? null,
    bestComboLabel,
    bestVsBaselineDelta,
    bestVsBaselineRawDelta,
    coldTruthPrimary,
    coldTruthSecondary,
    interactionTakeaway,
  };
}

export function formatDoePlainTextBrief(
  data: DoeCaseData,
  timestamp?: string
): string {
  const analysis = analyzeDoe(data);
  const lines: string[] = [
    'VERDICT — DOE',
    timestamp ? `SAVED: ${new Date(timestamp).toLocaleString()}` : '',
    `EXPERIMENT: ${data.title.trim() || 'Untitled self-experiment'}`,
    `PROGRESS: ${analysis.completedCount} / ${analysis.totalTrials} DAYS LOGGED`,
    `VERDICT: ${analysis.statusBadge} · ${analysis.headline}`,
    '',
    `AVERAGE ${analysis.metricName.toUpperCase()} BY SETUP:`,
  ].filter((line, idx) => !(idx === 1 && line === ''));

  analysis.combos.forEach((c) => {
    const meanStr =
      c.mean !== null ? formatDoeMetric(c.mean, analysis.metricUnit) : '--';
    const bestTag = c.isBest && c.mean !== null ? ' [BEST]' : '';
    lines.push(`  - ${c.label}: ${meanStr} (n=${c.count})${bestTag}`);
  });

  if (analysis.luckChance !== null) {
    lines.push(
      '',
      `RANDOM LUCK CHECK: ~${Math.round(
        analysis.luckChance * 100
      )}% chance of happening by luck alone (${analysis.luckConfidenceLabel}).`
    );
  }

  lines.push(
    '',
    'COLD TRUTH:',
    `  - ${analysis.coldTruthPrimary}`,
    `  - ${analysis.coldTruthSecondary}`
  );

  return lines.join('\n');
}
