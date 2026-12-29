import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateFastCall } from './fastCall';

test('Fast Call Case A triggers Two-Way Door for easy undo + just annoying', () => {
  const verdict = evaluateFastCall('easy', 'annoying', 'tradeoffs');
  assert.equal(verdict.tier, 'two-way-door');
  assert.equal(verdict.bannerLabel, 'TWO-WAY DOOR — STOP OVERTHINKING');
  assert.equal(verdict.targetModule, 'weights');
  assert.equal(verdict.primaryCta, 'CLOSE & JUST ACT');
  assert.equal(verdict.secondaryCta, 'Run WEIGHTS anyway ->');
});

test('Fast Call Case B triggers Quick Check for easy+week and messy+annoying', () => {
  const v1 = evaluateFastCall('easy', 'week', 'hunch');
  assert.equal(v1.tier, 'quick-check');
  assert.equal(v1.bannerLabel, 'QUICK CHECK — THEN MOVE');
  assert.equal(v1.targetModule, 'bayes');
  assert.equal(v1.primaryCta, 'OPEN BAYES');

  const v2 = evaluateFastCall('messy', 'annoying', 'numbers');
  assert.equal(v2.tier, 'quick-check');
  assert.equal(v2.targetModule, 'sim');
  assert.equal(v2.primaryCta, 'OPEN SIM');
});

test('Fast Call Case C triggers High Stakes for locked, months+, or messy+week', () => {
  const locked = evaluateFastCall('locked', 'annoying', 'routine');
  assert.equal(locked.tier, 'high-stakes');
  assert.equal(locked.bannerLabel, 'HIGH STAKES — RUN THE NUMBERS FIRST');
  assert.equal(locked.targetModule, 'doe');
  assert.equal(locked.primaryCta, 'OPEN DOE');

  const months = evaluateFastCall('easy', 'months', 'numbers');
  assert.equal(months.tier, 'high-stakes');
  assert.equal(months.targetModule, 'sim');

  const messyWeek = evaluateFastCall('messy', 'week', 'tradeoffs');
  assert.equal(messyWeek.tier, 'high-stakes');
  assert.equal(messyWeek.targetModule, 'weights');
});
