import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SIM_DEFAULT_SEED,
  SIM_HISTOGRAM_BINS,
  buildSimColdTruth,
  formatSimPlainTextBrief,
  formatSimValue,
  runSimAudit,
} from './simMath';
import { SIM_PRESETS, createBlankSimData } from '../data/simPresets';

test('Real Project Time preset exposes Flaw of Averages (~10.5 napkin vs higher middle, <45% hit rate, Debugging dominates risk)', () => {
  // Warm JIT before timing
  runSimAudit(SIM_PRESETS[0].data);
  const start = performance.now();
  const audit = runSimAudit(SIM_PRESETS[0].data);
  const elapsed = performance.now() - start;

  assert.equal(audit.napkinGuess, 10.5);
  assert.ok(audit.p50 > 12, `Expected real middle > 12 hrs, got ${audit.p50}`);
  assert.ok(audit.hitRate >= 15 && audit.hitRate <= 42, `Expected ~28% hit rate, got ${audit.hitRate}`);
  assert.equal(audit.bins.length, SIM_HISTOGRAM_BINS);
  assert.ok(elapsed < 150, `Simulation took too long: ${elapsed}ms`);

  // Risk driver shares sum to ~100% and Debugging & Fixes is #1
  const totalShare = audit.riskDrivers.reduce((acc, d) => acc + d.sharePct, 0);
  assert.ok(Math.abs(totalShare - 100) < 0.01);
  assert.equal(audit.riskDrivers[0].label, 'Debugging & Fixes');
  assert.ok(
    audit.riskDrivers[0].sharePct >= 60,
    `Expected Debugging & Fixes >= 60% of risk, got ${audit.riskDrivers[0].sharePct}`
  );

  // Locking #1 driver improves hit rate and shrinks spread
  assert.ok(audit.topRiskImpact !== null);
  assert.ok(audit.topRiskImpact.hitRateIfLocked > audit.hitRate);
  assert.ok(audit.topRiskImpact.spreadReductionPct > 30);

  const truth = buildSimColdTruth(audit);
  assert.ok(truth.napkinGapLine.includes('10.5 hrs'));
  assert.ok(truth.driverLine.includes('Debugging & Fixes'));
});

test('Seeded PRNG is deterministic for the same seed and shifts cleanly on re-roll', () => {
  const a = runSimAudit(SIM_PRESETS[0].data, SIM_DEFAULT_SEED);
  const b = runSimAudit(SIM_PRESETS[0].data, SIM_DEFAULT_SEED);
  const c = runSimAudit(SIM_PRESETS[0].data, SIM_DEFAULT_SEED + 1);

  assert.equal(a.p50, b.p50);
  assert.equal(a.hitRate, b.hitRate);
  assert.notEqual(a.p50, c.p50);
});

test('All four formula modes (sum, net, multiply, ratio) compute exact napkin values and safe outputs', () => {
  const ratioAudit = runSimAudit(SIM_PRESETS[2].data);
  assert.equal(ratioAudit.napkinGuess, 1800 / (20 + 10 + 6));
  assert.ok(Number.isFinite(ratioAudit.p50) && ratioAudit.p50 > 0);

  const netAudit = runSimAudit(SIM_PRESETS[3].data);
  assert.equal(netAudit.napkinGuess, 6000 + 1500 - 2200 - 1200);
  assert.ok(Number.isFinite(netAudit.p50));

  const multAudit = runSimAudit({
    title: 'Chain odds',
    mode: 'multiply',
    unit: '%',
    goalValue: 25,
    goalDirection: 'over',
    variables: [
      { id: 'm1', label: 'Step 1', low: 0.4, likely: 0.6, high: 0.8 },
      { id: 'm2', label: 'Step 2', low: 40, likely: 50, high: 70 },
    ],
  });
  assert.equal(multAudit.napkinGuess, 30);
  assert.ok(Number.isFinite(multAudit.p50));
});

test('Locking all variables produces zero spread without NaN or broken histogram bins', () => {
  const lockedData = {
    ...SIM_PRESETS[0].data,
    variables: SIM_PRESETS[0].data.variables.map((v) => ({ ...v, locked: true })),
  };
  const audit = runSimAudit(lockedData);

  assert.equal(audit.p10, 10.5);
  assert.equal(audit.p50, 10.5);
  assert.equal(audit.p90, 10.5);
  assert.equal(audit.hitRate, 100);
  assert.equal(audit.topRiskImpact, null);
  assert.equal(audit.bins.length, SIM_HISTOGRAM_BINS);
});

test('Unit formatting and plain-text brief produce clean everyday strings', () => {
  assert.equal(formatSimValue(1500, '$'), '$1,500');
  assert.equal(formatSimValue(-250, '$'), '-$250');
  assert.equal(formatSimValue(10.5, 'hrs'), '10.5 hrs');
  assert.equal(formatSimValue(42.5, '$/hr'), '$42.5/hr');

  const brief = formatSimPlainTextBrief(SIM_PRESETS[0].data);
  assert.ok(brief.includes('VERDICT — SIM'));
  assert.ok(brief.includes('STAY UNDER 12 hrs'));
  assert.ok(brief.includes('Debugging & Fixes'));
});

test('Blank SIM decision safely waits for 2 factors with zero NaN and activates as soon as 2 factors are filled', () => {
  const blank = createBlankSimData();
  assert.equal(blank.title, '');
  assert.equal(blank.goalValue, null);
  assert.equal(blank.variables.length, 3);
  assert.equal(blank.variables[0].label, '');
  assert.equal(blank.variables[0].low, null);

  const emptyAudit = runSimAudit(blank);
  assert.equal(emptyAudit.isReady, false);
  assert.equal(emptyAudit.readyCount, 0);
  assert.equal(emptyAudit.hasGoal, false);
  assert.ok(Number.isFinite(emptyAudit.p50));
  assert.ok(Number.isFinite(emptyAudit.hitRate));

  const emptyBrief = formatSimPlainTextBrief(blank);
  assert.ok(emptyBrief.includes('Enter at least 2 factors'));

  // Fill 2 factors -> immediately ready even with goalValue still null
  const twoFilled = {
    ...blank,
    variables: [
      { ...blank.variables[0], label: 'Parts', low: 100, likely: 150, high: 300 },
      { ...blank.variables[1], label: 'Labor', low: 80, likely: 120, high: 250 },
      blank.variables[2],
    ],
  };
  const readyAudit = runSimAudit(twoFilled);
  assert.equal(readyAudit.isReady, true);
  assert.equal(readyAudit.readyCount, 2);
  assert.equal(readyAudit.hasGoal, false);
  assert.equal(readyAudit.napkinGuess, 270);
  assert.ok(readyAudit.p50 > 270);
  assert.equal(readyAudit.bins.length, SIM_HISTOGRAM_BINS);
});
