import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildColdTruthLines,
  classifyLikelihoodRatio,
  formatBayesPlainTextBrief,
  runBayesAudit,
} from './bayesMath';
import { BAYES_PRESETS } from '../data/bayesPresets';

test('Mixed Signal Check preset produces exact 50% -> 24% with 2 noise traps and 1 load-bearing opposing clue', () => {
  const mixed = BAYES_PRESETS[0].data;
  const audit = runBayesAudit(mixed);

  assert.equal(Math.round(audit.prior * 100), 50);
  assert.equal(Math.round(audit.finalProb * 100), 24);
  assert.equal(audit.noiseCount, 2);
  assert.equal(audit.activeCount, 3);
  assert.equal(audit.isAboveThreshold, false);
  assert.ok(audit.requiredLrToCross !== null && audit.requiredLrToCross > 7 && audit.requiredLrToCross < 8);
  assert.equal(audit.requiredLrToOverturn, null);

  assert.ok(audit.loadBearing !== null);
  assert.equal(audit.loadBearing.step.id, 'ms-3');
  assert.equal(Math.round(audit.loadBearing.probWithoutLoadBearer * 100), 56);

  const lines = buildColdTruthLines(audit);
  assert.ok(lines.noiseWarning?.includes('2 clues are noise'));
  assert.ok(lines.actionGuidance.includes('Hold off.'));
});

test('Likelihood ratio classification boundaries match exact specification', () => {
  assert.equal(classifyLikelihoodRatio(0.75).status, 'noise');
  assert.equal(classifyLikelihoodRatio(1.0).status, 'noise');
  assert.equal(classifyLikelihoodRatio(1.33).status, 'noise');
  assert.equal(classifyLikelihoodRatio(1.33).badgeLabel, 'NOISE · HAPPENS EITHER WAY');

  assert.equal(classifyLikelihoodRatio(1.34).status, 'for');
  assert.equal(classifyLikelihoodRatio(2.5).badgeLabel, '2.5x SUPPORTS');

  assert.equal(classifyLikelihoodRatio(0.74).status, 'against');
  assert.equal(classifyLikelihoodRatio(0.25).badgeLabel, '4.0x WEAKENS');
});

test('Muting a clue excludes it from sequential posterior updating without deleting it', () => {
  const base = BAYES_PRESETS[0].data;
  const withMutedLoadBearer = {
    ...base,
    evidence: base.evidence.map((ev) =>
      ev.id === 'ms-3' ? { ...ev, muted: true } : ev
    ),
  };
  const audit = runBayesAudit(withMutedLoadBearer);

  assert.equal(audit.activeCount, 2);
  assert.equal(audit.mutedCount, 1);
  assert.equal(Math.round(audit.finalProb * 100), 56);
  assert.ok(audit.allEvidenceMetrics['ms-3']);
  assert.equal(audit.allEvidenceMetrics['ms-3'].muted, true);
});

test('Above-threshold audit computes requiredLrToOverturn and identifies decision-flipping load-bearer', () => {
  const deal = BAYES_PRESETS[1].data;
  const audit = runBayesAudit(deal);

  assert.equal(audit.isAboveThreshold, true);
  assert.equal(audit.requiredLrToCross, null);
  assert.ok(audit.requiredLrToOverturn !== null && audit.requiredLrToOverturn > 1);
  assert.ok(audit.loadBearing !== null);
  assert.equal(audit.loadBearing.flipsDecision, true);
});

test('Out-of-range inputs are clamped safely without NaN or Infinity', () => {
  const audit = runBayesAudit({
    hypothesis: 'Extreme boundary test',
    prior: 5,
    threshold: -2,
    evidence: [
      { id: 'e1', label: 'Extreme', pGivenTrue: 1.5, pGivenFalse: 0, muted: false },
      { id: 'e2', label: 'NaN test', pGivenTrue: Number.NaN, pGivenFalse: 0.5, muted: false },
    ],
  });

  assert.equal(audit.prior, 0.99);
  assert.equal(audit.threshold, 0.1);
  assert.ok(Number.isFinite(audit.finalProb));
  assert.ok(audit.finalProb >= 0 && audit.finalProb <= 1);
});

test('Plain-text brief includes hunch, odds shift, and plain-English clue summary', () => {
  const brief = formatBayesPlainTextBrief(BAYES_PRESETS[0].data);
  assert.ok(brief.includes('VERDICT — BAYES'));
  assert.ok(brief.includes('STARTED AT 50% -> NOW 24%'));
  assert.ok(brief.includes('NOISE · HAPPENS EITHER WAY'));
});
