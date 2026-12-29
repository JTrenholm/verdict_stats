import type { SimCaseData, SimGoalDirection, SimMode, SimUnit, SimVariable } from '../types';

export const SIM_ITERATIONS = 5000;
export const SIM_DEFAULT_SEED = 133742;
export const SIM_HISTOGRAM_BINS = 24;

export type HitStatus = 'likely-hit' | 'coin-flip' | 'likely-miss';

export interface SimHistogramBin {
  x0: number;
  x1: number;
  count: number;
  pct: number;
  meetsGoal: boolean;
}

export interface SimRiskDriver {
  id: string;
  label: string;
  locked: boolean;
  hasRange: boolean;
  /** Spearman rank correlation in [-1, 1] */
  rho: number;
  /** Normalized share of total risk (0..100), summing to ~100 across active drivers */
  sharePct: number;
  direction: 'pushes-up' | 'pushes-down';
}

export interface SimTopRiskImpact {
  variableId: string;
  label: string;
  sharePct: number;
  hitRateIfLocked: number;
  p50IfLocked: number;
  spreadBefore: number;
  spreadAfter: number;
  spreadReductionPct: number;
}

export interface SimAuditResult {
  isReady: boolean;
  readyCount: number;
  hasGoal: boolean;
  title: string;
  mode: SimMode;
  unit: SimUnit;
  goalValue: number;
  goalDirection: SimGoalDirection;
  seed: number;
  iterations: number;
  p01: number;
  p10: number;
  p50: number;
  p90: number;
  p99: number;
  mean: number;
  /** Naive single-point estimate using each variable's likely value only */
  napkinGuess: number;
  /** Safe buffer: p90 for 'under' goals, p10 for 'over' goals */
  safeBuffer: number;
  /** Percentage of runs (0..100) satisfying goalDirection vs goalValue */
  hitRate: number;
  hitStatus: HitStatus;
  hitBadgeLabel: string;
  bins: SimHistogramBin[];
  riskDrivers: SimRiskDriver[];
  topRiskImpact: SimTopRiskImpact | null;
}

interface NormalizedVariable {
  id: string;
  label: string;
  min: number;
  mode: number;
  max: number;
  sign: '+' | '-';
  role: 'top' | 'bottom';
  locked: boolean;
  hasRange: boolean;
  alpha: number;
  beta: number;
}

function safeNum(val: number | null | undefined, fallback = 0): number {
  return typeof val === 'number' && Number.isFinite(val) ? val : fallback;
}

export function isSimVariableComplete(v: SimVariable): boolean {
  if (v.locked) {
    return typeof v.likely === 'number' && Number.isFinite(v.likely);
  }
  return (
    typeof v.low === 'number' &&
    Number.isFinite(v.low) &&
    typeof v.likely === 'number' &&
    Number.isFinite(v.likely) &&
    typeof v.high === 'number' &&
    Number.isFinite(v.high)
  );
}

export function normalizeSimVariable(v: SimVariable, idx: number): NormalizedVariable {
  const rawLow = safeNum(v.low, safeNum(v.likely, 0));
  const rawLikely = safeNum(v.likely, rawLow);
  const rawHigh = safeNum(v.high, rawLikely);

  const min = Math.min(rawLow, rawLikely, rawHigh);
  const max = Math.max(rawLow, rawLikely, rawHigh);
  const mode = Math.min(max, Math.max(min, rawLikely));
  const span = max - min;
  const locked = Boolean(v.locked);
  const hasRange = !locked && span > 1e-9;

  // Modified PERT-Beta with lambda = 4
  const alpha = hasRange ? 1 + 4 * ((mode - min) / span) : 1;
  const beta = hasRange ? 1 + 4 * ((max - mode) / span) : 1;

  return {
    id: v.id,
    label: v.label.trim() || `Factor ${idx + 1}`,
    min,
    mode,
    max,
    sign: v.sign === '-' ? '-' : '+',
    role: v.role === 'bottom' ? 'bottom' : 'top',
    locked,
    hasRange,
    alpha,
    beta,
  };
}

/** Fast deterministic PRNG (Mulberry32) */
function createMulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Standard normal draw via Box-Muller with cached spare */
function createNormalSampler(rng: () => number): () => number {
  let hasSpare = false;
  let spare = 0;
  return () => {
    if (hasSpare) {
      hasSpare = false;
      return spare;
    }
    let u = 0;
    let v = 0;
    while (u <= 1e-12) u = rng();
    v = rng();
    const mag = Math.sqrt(-2.0 * Math.log(u));
    const angle = 2.0 * Math.PI * v;
    spare = mag * Math.sin(angle);
    hasSpare = true;
    return mag * Math.cos(angle);
  };
}

/** Exact Marsaglia-Tsang Gamma sampler (handles shape >= 1 directly and < 1 via boost) */
function sampleGamma(
  shape: number,
  rng: () => number,
  nextNormal: () => number
): number {
  if (shape < 1) {
    const u = Math.max(1e-12, rng());
    return sampleGamma(shape + 1, rng, nextNormal) * Math.pow(u, 1 / shape);
  }
  const d = shape - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (let attempt = 0; attempt < 64; attempt += 1) {
    let x = nextNormal();
    let v = 1 + c * x;
    while (v <= 0) {
      x = nextNormal();
      v = 1 + c * x;
    }
    v = v * v * v;
    const u = rng();
    const x2 = x * x;
    if (u < 1 - 0.0331 * x2 * x2) {
      return d * v;
    }
    if (Math.log(Math.max(u, 1e-12)) < 0.5 * x2 + d * (1 - v + Math.log(v))) {
      return d * v;
    }
  }
  return d;
}

function samplePertBeta(
  v: NormalizedVariable,
  rng: () => number,
  nextNormal: () => number
): number {
  if (!v.hasRange) return v.mode;
  const x = sampleGamma(v.alpha, rng, nextNormal);
  const y = sampleGamma(v.beta, rng, nextNormal);
  const denom = x + y;
  const b = denom > 0 ? x / denom : 0.5;
  return v.min + b * (v.max - v.min);
}

function evaluateFormula(
  mode: SimMode,
  vars: NormalizedVariable[],
  values: Float64Array | number[]
): number {
  if (vars.length === 0) return 0;

  if (mode === 'sum') {
    let total = 0;
    for (let i = 0; i < vars.length; i += 1) {
      total += values[i];
    }
    return total;
  }

  if (mode === 'net') {
    let net = 0;
    for (let i = 0; i < vars.length; i += 1) {
      net += vars[i].sign === '-' ? -values[i] : values[i];
    }
    return net;
  }

  if (mode === 'multiply') {
    let prod = 1;
    for (let i = 0; i < vars.length; i += 1) {
      prod *= values[i];
    }
    return prod;
  }

  // 'ratio': sum(top) / Math.max(0.0001, sum(bottom))
  let topSum = 0;
  let bottomSum = 0;
  for (let i = 0; i < vars.length; i += 1) {
    if (vars[i].role === 'bottom') {
      bottomSum += values[i];
    } else {
      topSum += values[i];
    }
  }
  return topSum / Math.max(0.0001, bottomSum);
}

function meetsGoalCheck(
  value: number,
  goalValue: number,
  direction: SimGoalDirection
): boolean {
  return direction === 'under' ? value <= goalValue : value >= goalValue;
}

function sortedQuantile(sorted: Float64Array, q: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.max(
    0,
    Math.min(sorted.length - 1, Math.floor(q * (sorted.length - 1)))
  );
  return sorted[idx];
}

function computeAverageRanks(values: Float64Array): Float64Array {
  const n = values.length;
  const order = new Int32Array(n);
  for (let i = 0; i < n; i += 1) order[i] = i;
  order.sort((a, b) => values[a] - values[b]);

  const ranks = new Float64Array(n);
  let i = 0;
  while (i < n) {
    let j = i;
    const val = values[order[i]];
    while (j + 1 < n && values[order[j + 1]] === val) {
      j += 1;
    }
    const avgRank = (i + j) / 2 + 1;
    for (let k = i; k <= j; k += 1) {
      ranks[order[k]] = avgRank;
    }
    i = j + 1;
  }
  return ranks;
}

function pearsonOnRanks(rx: Float64Array, ry: Float64Array): number {
  const n = rx.length;
  if (n < 2) return 0;
  const mean = (n + 1) / 2;
  let num = 0;
  let dx2 = 0;
  let dy2 = 0;
  for (let i = 0; i < n; i += 1) {
    const dx = rx[i] - mean;
    const dy = ry[i] - mean;
    num += dx * dy;
    dx2 += dx * dx;
    dy2 += dy * dy;
  }
  const denom = Math.sqrt(dx2 * dy2);
  if (denom < 1e-12) return 0;
  return Math.max(-1, Math.min(1, num / denom));
}

function runCoreSimulation(
  mode: SimMode,
  vars: NormalizedVariable[],
  goalValue: number,
  goalDirection: SimGoalDirection,
  seed: number,
  iterations: number,
  captureSamples: boolean
): {
  outputs: Float64Array;
  sorted: Float64Array;
  sampleMatrix: Float64Array[];
  mean: number;
  hitRate: number;
} {
  const rng = createMulberry32(seed);
  const nextNormal = createNormalSampler(rng);
  const outputs = new Float64Array(iterations);
  const varCount = vars.length;
  const sampleMatrix: Float64Array[] = captureSamples
    ? vars.map(() => new Float64Array(iterations))
    : [];
  const rowVals = new Float64Array(varCount);

  let sumOut = 0;
  let hits = 0;

  for (let run = 0; run < iterations; run += 1) {
    for (let i = 0; i < varCount; i += 1) {
      const draw = samplePertBeta(vars[i], rng, nextNormal);
      rowVals[i] = draw;
      if (captureSamples) {
        sampleMatrix[i][run] = draw;
      }
    }
    const out = evaluateFormula(mode, vars, rowVals);
    const safeOut = Number.isFinite(out) ? out : 0;
    outputs[run] = safeOut;
    sumOut += safeOut;
    if (meetsGoalCheck(safeOut, goalValue, goalDirection)) {
      hits += 1;
    }
  }

  const sorted = new Float64Array(outputs);
  sorted.sort();

  return {
    outputs,
    sorted,
    sampleMatrix,
    mean: iterations > 0 ? sumOut / iterations : 0,
    hitRate: iterations > 0 ? (hits / iterations) * 100 : 0,
  };
}

export function runSimAudit(
  input: SimCaseData,
  seed: number = SIM_DEFAULT_SEED,
  iterations: number = SIM_ITERATIONS
): SimAuditResult {
  const goalDirection: SimGoalDirection =
    input.goalDirection === 'over' ? 'over' : 'under';
  const hasGoal =
    typeof input.goalValue === 'number' && Number.isFinite(input.goalValue);

  const completeEntries = input.variables
    .map((v, idx) => ({ v, idx }))
    .filter(({ v }) => isSimVariableComplete(v));
  const readyCount = completeEntries.length;

  if (readyCount < 2) {
    return {
      isReady: false,
      readyCount,
      hasGoal,
      title: input.title,
      mode: input.mode,
      unit: input.unit,
      goalValue: hasGoal ? (input.goalValue as number) : 0,
      goalDirection,
      seed,
      iterations,
      p01: 0,
      p10: 0,
      p50: 0,
      p90: 0,
      p99: 0,
      mean: 0,
      napkinGuess: 0,
      safeBuffer: 0,
      hitRate: 0,
      hitStatus: 'coin-flip',
      hitBadgeLabel: 'WAITING FOR NUMBERS',
      bins: [],
      riskDrivers: [],
      topRiskImpact: null,
    };
  }

  const vars = completeEntries.map(({ v, idx }) => normalizeSimVariable(v, idx));

  const napkinGuess = evaluateFormula(
    input.mode,
    vars,
    vars.map((v) => v.mode)
  );
  const safeNapkin = Number.isFinite(napkinGuess) ? napkinGuess : 0;
  const goalValue = hasGoal ? (input.goalValue as number) : safeNapkin;

  const core = runCoreSimulation(
    input.mode,
    vars,
    goalValue,
    goalDirection,
    seed,
    iterations,
    true
  );

  const p01 = sortedQuantile(core.sorted, 0.01);
  const p10 = sortedQuantile(core.sorted, 0.1);
  const p50 = sortedQuantile(core.sorted, 0.5);
  const p90 = sortedQuantile(core.sorted, 0.9);
  const p99 = sortedQuantile(core.sorted, 0.99);
  const safeBuffer = goalDirection === 'under' ? p90 : p10;

  let hitStatus: HitStatus;
  let hitBadgeLabel: string;
  if (core.hitRate >= 65) {
    hitStatus = 'likely-hit';
    hitBadgeLabel = 'LIKELY TO HIT';
  } else if (core.hitRate >= 35) {
    hitStatus = 'coin-flip';
    hitBadgeLabel = 'COIN FLIP';
  } else {
    hitStatus = 'likely-miss';
    hitBadgeLabel = 'LIKELY TO MISS';
  }

  // Build 24 equal-width histogram bins from 1st to 99th percentile
  const span = p99 - p01;
  const minEdge =
    span > 1e-9 ? p01 : p50 - Math.max(1, Math.abs(p50) * 0.1);
  const maxEdge =
    span > 1e-9 ? p99 : p50 + Math.max(1, Math.abs(p50) * 0.1);
  const binWidth = (maxEdge - minEdge) / SIM_HISTOGRAM_BINS;

  const counts = new Int32Array(SIM_HISTOGRAM_BINS);
  let binnedTotal = 0;

  for (let i = 0; i < core.sorted.length; i += 1) {
    const val = core.sorted[i];
    if (span > 1e-9 && (val < minEdge || val > maxEdge)) continue;
    let binIdx = Math.floor((val - minEdge) / binWidth);
    if (binIdx < 0) binIdx = 0;
    if (binIdx >= SIM_HISTOGRAM_BINS) binIdx = SIM_HISTOGRAM_BINS - 1;
    counts[binIdx] += 1;
    binnedTotal += 1;
  }

  const bins: SimHistogramBin[] = Array.from(
    { length: SIM_HISTOGRAM_BINS },
    (_, idx) => {
      const x0 = minEdge + idx * binWidth;
      const x1 = x0 + binWidth;
      const center = (x0 + x1) / 2;
      const count = counts[idx];
      return {
        x0,
        x1,
        count,
        pct: binnedTotal > 0 ? (count / binnedTotal) * 100 : 0,
        meetsGoal: meetsGoalCheck(center, goalValue, goalDirection),
      };
    }
  );

  // Spearman Rank Correlation for each unlocked variable
  const outputRanks = computeAverageRanks(core.outputs);
  const rawDrivers = vars.map((v, idx) => {
    if (!v.hasRange) {
      return {
        id: v.id,
        label: v.label,
        locked: v.locked,
        hasRange: false,
        rho: 0,
        rho2: 0,
        direction: 'pushes-up' as const,
      };
    }
    const varRanks = computeAverageRanks(core.sampleMatrix[idx]);
    const rho = pearsonOnRanks(varRanks, outputRanks);
    return {
      id: v.id,
      label: v.label,
      locked: v.locked,
      hasRange: true,
      rho,
      rho2: rho * rho,
      direction: (rho >= 0 ? 'pushes-up' : 'pushes-down') as
        | 'pushes-up'
        | 'pushes-down',
    };
  });

  const totalRho2 = rawDrivers.reduce((acc, d) => acc + d.rho2, 0);
  const rawShares = rawDrivers.map((d) =>
    d.hasRange && totalRho2 > 1e-12 ? (d.rho2 / totalRho2) * 100 : 0
  );
  const roundedShares = new Array<number>(rawDrivers.length).fill(0);
  if (totalRho2 > 1e-12) {
    const activeIndices: number[] = [];
    let floorSum = 0;
    rawDrivers.forEach((d, idx) => {
      if (d.hasRange) {
        const floored = Math.floor(rawShares[idx]);
        roundedShares[idx] = floored;
        floorSum += floored;
        activeIndices.push(idx);
      }
    });
    const remainderSlots = Math.max(0, 100 - floorSum);
    activeIndices
      .sort(
        (a, b) =>
          rawShares[b] - Math.floor(rawShares[b]) -
          (rawShares[a] - Math.floor(rawShares[a]))
      )
      .slice(0, remainderSlots)
      .forEach((idx) => {
        roundedShares[idx] += 1;
      });
  }

  const riskDrivers: SimRiskDriver[] = rawDrivers
    .map((d, idx) => ({
      id: d.id,
      label: d.label,
      locked: d.locked,
      hasRange: d.hasRange,
      rho: d.rho,
      sharePct: roundedShares[idx],
      direction: d.direction,
    }))
    .sort((a, b) => {
      if (a.locked !== b.locked) return a.locked ? 1 : -1;
      return b.sharePct - a.sharePct;
    });

  // Steelman / What-If: lock ONLY the #1 highest-risk unlocked variable
  let topRiskImpact: SimTopRiskImpact | null = null;
  const topDriver = riskDrivers.find((d) => !d.locked && d.hasRange);
  if (topDriver) {
    const lockedVars = vars.map((v) =>
      v.id === topDriver.id ? { ...v, locked: true, hasRange: false } : v
    );
    const whatIf = runCoreSimulation(
      input.mode,
      lockedVars,
      goalValue,
      goalDirection,
      seed,
      iterations,
      false
    );
    const lockedP10 = sortedQuantile(whatIf.sorted, 0.1);
    const lockedP50 = sortedQuantile(whatIf.sorted, 0.5);
    const lockedP90 = sortedQuantile(whatIf.sorted, 0.9);
    const spreadBefore = Math.max(0, p90 - p10);
    const spreadAfter = Math.max(0, lockedP90 - lockedP10);
    const spreadReductionPct =
      spreadBefore > 1e-9
        ? Math.max(0, ((spreadBefore - spreadAfter) / spreadBefore) * 100)
        : 0;

    topRiskImpact = {
      variableId: topDriver.id,
      label: topDriver.label,
      sharePct: topDriver.sharePct,
      hitRateIfLocked: whatIf.hitRate,
      p50IfLocked: lockedP50,
      spreadBefore,
      spreadAfter,
      spreadReductionPct,
    };
  }

  return {
    isReady: true,
    readyCount,
    hasGoal,
    title: input.title,
    mode: input.mode,
    unit: input.unit,
    goalValue,
    goalDirection,
    seed,
    iterations,
    p01,
    p10,
    p50,
    p90,
    p99,
    mean: core.mean,
    napkinGuess: safeNapkin,
    safeBuffer,
    hitRate: core.hitRate,
    hitStatus,
    hitBadgeLabel,
    bins,
    riskDrivers,
    topRiskImpact,
  };
}

export function formatSimValue(value: number, unit: SimUnit): string {
  if (!Number.isFinite(value)) return '0';
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';

  const formatNum = (n: number, maxDecimals: number) =>
    n.toLocaleString(undefined, {
      minimumFractionDigits: 0,
      maximumFractionDigits: maxDecimals,
    });

  if (unit === '$') {
    const decimals = abs >= 100 ? 0 : abs >= 10 ? 1 : 2;
    return `${sign}$${formatNum(abs, decimals)}`;
  }
  if (unit === '$/hr') {
    const decimals = abs >= 100 ? 0 : 1;
    return `${sign}$${formatNum(abs, decimals)}/hr`;
  }
  if (unit === 'hrs') {
    const decimals = abs >= 100 ? 0 : 1;
    return `${sign}${formatNum(abs, decimals)} hrs`;
  }
  if (unit === '%') {
    const decimals = abs >= 10 ? 0 : 1;
    return `${sign}${formatNum(abs, decimals)}%`;
  }
  const decimals = abs >= 100 ? 0 : abs >= 10 ? 1 : 2;
  return `${sign}${formatNum(abs, decimals)}`;
}

export function buildSimColdTruth(audit: SimAuditResult): {
  napkinGapLine: string;
  driverLine: string;
} {
  const napkinStr = formatSimValue(audit.napkinGuess, audit.unit);
  const middleStr = formatSimValue(audit.p50, audit.unit);
  const bufferStr = formatSimValue(audit.safeBuffer, audit.unit);
  const scale = Math.max(1, Math.abs(audit.p50), Math.abs(audit.napkinGuess));
  const diffRatio = Math.abs(audit.p50 - audit.napkinGuess) / scale;

  let napkinGapLine: string;
  if (audit.goalDirection === 'under') {
    if (diffRatio >= 0.06) {
      napkinGapLine = `Your napkin math says ${napkinStr}, but stacked uncertainty pushes the real middle to ${middleStr}. Plan for ${bufferStr} to be 90% safe.`;
    } else {
      napkinGapLine = `Your real middle sits at ${middleStr}. Plan for ${bufferStr} to stay safe in 9 out of 10 runs.`;
    }
  } else if (diffRatio >= 0.06) {
    napkinGapLine = `Your napkin math says ${napkinStr}, but stacked uncertainty shifts the real middle to ${middleStr}. Expect at least ${bufferStr} in 9 out of 10 runs.`;
  } else {
    napkinGapLine = `Your real middle sits at ${middleStr}. Your downside floor (90% safe) is ${bufferStr}.`;
  }

  const top = audit.topRiskImpact;
  let driverLine: string;
  if (top) {
    const shareRounded = Math.round(top.sharePct);
    driverLine = `One factor — "${top.label}" — causes ${shareRounded}% of your risk. Ignore the small stuff and nail down this number first.`;
  } else {
    driverLine =
      'All factors are currently locked to fixed numbers. Unlock a range to see where surprises can hit you.';
  }

  return { napkinGapLine, driverLine };
}

export function formatSimPlainTextBrief(
  data: SimCaseData,
  timestamp?: string
): string {
  const audit = runSimAudit(data);
  if (!audit.isReady) {
    return [
      'VERDICT — SIM',
      timestamp ? `SAVED: ${new Date(timestamp).toLocaleString()}` : '',
      `SCENARIO: ${data.title.trim() || 'Untitled reality stress-test'}`,
      'STATUS: Enter at least 2 factors with numbers to run 5,000 futures.',
    ]
      .filter((line, idx) => !(idx === 1 && line === ''))
      .join('\n');
  }
  const { napkinGapLine, driverLine } = buildSimColdTruth(audit);
  const hitRounded = Math.round(audit.hitRate);
  const goalPrefix = data.goalDirection === 'under' ? 'STAY UNDER' : 'BEAT';

  const lines: string[] = [
    'VERDICT — SIM',
    timestamp ? `SAVED: ${new Date(timestamp).toLocaleString()}` : '',
    `SCENARIO: ${data.title.trim() || 'Untitled reality stress-test'}`,
    `GOAL: ${goalPrefix} ${formatSimValue(audit.goalValue, data.unit)} · ${hitRounded}% CHANCE (${audit.hitBadgeLabel})`,
    `NUMBERS: Napkin ${formatSimValue(audit.napkinGuess, data.unit)} | Real Middle ${formatSimValue(
      audit.p50,
      data.unit
    )} | Safe Buffer ${formatSimValue(audit.safeBuffer, data.unit)}`,
    '',
    'RISK DRIVERS:',
  ].filter((line, idx) => !(idx === 1 && line === ''));

  audit.riskDrivers.forEach((d, idx) => {
    lines.push(
      `  ${idx + 1}. ${d.label} — ${
        d.locked ? 'LOCKED (0%)' : `${Math.round(d.sharePct)}% of risk`
      }`
    );
  });

  lines.push('', 'COLD TRUTH:', `  - ${napkinGapLine}`, `  - ${driverLine}`);

  return lines.join('\n');
}
