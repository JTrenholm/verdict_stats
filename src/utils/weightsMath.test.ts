import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWeightsVerdict,
  formatStepPill,
  formatWeightsPlainTextBrief,
  makePairKey,
  runWeightsAudit,
  scoreOptions,
} from './weightsMath';
import { WEIGHTS_PRESETS } from '../data/weightsPresets';

test('Tough Trade-Off default preset triggers self-contradiction, circular loop, and pinpoints Free Time vs Real Challenge', () => {
  const tough = WEIGHTS_PRESETS[0].data;
  const audit = runWeightsAudit(tough);

  assert.equal(audit.itemCount, 4);
  assert.equal(audit.pairs.length, 6);
  const sumWeights = audit.ranked.reduce((s, r) => s + r.weight, 0);
  assert.ok(Math.abs(sumWeights - 1) < 1e-9);

  assert.ok(audit.cr > 0.2, `Expected CR > 0.20, got ${audit.cr}`);
  assert.equal(audit.logicStatus, 'clash');
  assert.equal(audit.logicBadgeLabel, 'SELF-CONTRADICTION');

  assert.ok(audit.circularLoop !== null);
  assert.ok(audit.circularLoop.sentence.includes('Circular loop:'));
  assert.ok(audit.biggestClash !== null);
  assert.equal(audit.biggestClash.pairKey, makePairKey('ft', 'rc'));

  // Fixing the single clashing pair resolves contradiction and removes circular loop
  const fixed = {
    ...tough,
    comparisons: {
      ...tough.comparisons,
      [makePairKey('ft', 'rc')]: -2,
    },
  };
  const fixedAudit = runWeightsAudit(fixed);
  assert.equal(fixedAudit.circularLoop, null);
  assert.equal(fixedAudit.logicStatus, 'solid');
  assert.ok(fixedAudit.cr <= 0.1, `Expected fixed CR <= 0.10, got ${fixedAudit.cr}`);
});

test('Decode Someone Else and Big Purchase Filter presets produce clean LOGIC SOLID rankings', () => {
  const decode = runWeightsAudit(WEIGHTS_PRESETS[1].data);
  assert.equal(decode.logicStatus, 'solid');
  assert.equal(decode.ranked[0].label, 'Control');
  assert.equal(decode.circularLoop, null);

  const purchase = runWeightsAudit(WEIGHTS_PRESETS[2].data);
  assert.equal(purchase.logicStatus, 'solid');
  assert.equal(purchase.ranked[0].label, 'Long-Term Reliability');
});

test('Flip-margin solver accurately computes clicks needed to overturn #1 and flips winner when applied', () => {
  const tough = WEIGHTS_PRESETS[0].data;
  const audit = runWeightsAudit(tough);
  assert.ok(audit.flipMargin !== null);
  assert.ok(
    audit.flipMargin.clicksToFlip !== null &&
      audit.flipMargin.clicksToFlip >= 1 &&
      audit.flipMargin.clicksToFlip <= 3
  );
  assert.ok(audit.flipMargin.flipTargetStep !== null);

  const flipped = {
    ...tough,
    comparisons: {
      ...tough.comparisons,
      [audit.flipMargin.pairKey]: audit.flipMargin.flipTargetStep,
    },
  };
  const flippedAudit = runWeightsAudit(flipped);
  assert.equal(flippedAudit.ranked[0].id, audit.flipMargin.runnerUpId);
});

test('Blank Trade-Off yields exact equal weights and TIED pill formatting', () => {
  const blank = runWeightsAudit(WEIGHTS_PRESETS[3].data);
  assert.equal(blank.logicStatus, 'solid');
  assert.equal(blank.cr, 0);
  blank.ranked.forEach((item) => {
    assert.equal(item.pct, 25);
  });
  assert.equal(formatStepPill(0), 'TIED');
  assert.equal(formatStepPill(-2), '<- CLEARLY');
  assert.equal(formatStepPill(4), 'MASSIVELY ->');

  const verdict = buildWeightsVerdict(blank);
  assert.equal(verdict.hasIssue, false);
  assert.ok(verdict.headline.includes('tied'));
});

test('Plain-text brief for WEIGHTS includes title, ranking, option scores when enabled, and cold truth', () => {
  const brief = formatWeightsPlainTextBrief(WEIGHTS_PRESETS[1].data);
  assert.ok(brief.includes('VERDICT — WEIGHTS'));
  assert.ok(brief.includes('What are they ACTUALLY optimizing for?'));
  assert.ok(brief.includes('#1 Control'));
  assert.ok(brief.includes('LOGIC SOLID'));

  const purchaseBrief = formatWeightsPlainTextBrief(WEIGHTS_PRESETS[2].data);
  assert.ok(purchaseBrief.includes('OPTION SCORES:'));
  assert.ok(purchaseBrief.includes('Used Minivan'));
  assert.ok(purchaseBrief.includes('[WINNER]'));
});

test('Stage 2 option scorer computes exact 20..100 scores and single-change flip checks (tie, flippable, locked)', () => {
  // Big Purchase Filter preset starts with compareEnabled = true
  const purchase = runWeightsAudit(WEIGHTS_PRESETS[2].data);
  assert.ok(purchase.optionsScore !== null);
  assert.equal(purchase.optionsScore.winner.label, 'Used Minivan');
  assert.equal(purchase.optionsScore.runnerUp.label, 'Keep Current Car');
  assert.ok(purchase.optionsScore.winner.totalScore > purchase.optionsScore.runnerUp.totalScore);
  assert.equal(purchase.optionsScore.optionFlipCheck.kind, 'flippable');
  assert.ok(
    purchase.optionsScore.optionFlipCheck.pointsNeeded !== null &&
      purchase.optionsScore.optionFlipCheck.pointsNeeded >= 1 &&
      purchase.optionsScore.optionFlipCheck.pointsNeeded <= 4
  );

  // Dead heat tie
  const rankedEqual = [
    { id: 'a', label: 'Speed', rank: 1, weight: 0.6, pct: 60, originalIndex: 0 },
    { id: 'b', label: 'Cost', rank: 2, weight: 0.4, pct: 40, originalIndex: 1 },
  ];
  const tieScore = scoreOptions(rankedEqual, [
    { id: 'o1', label: 'Alpha', ratings: { a: 3, b: 3 } },
    { id: 'o2', label: 'Beta', ratings: { a: 3, b: 3 } },
  ]);
  assert.ok(tieScore !== null);
  assert.equal(tieScore.winner.totalScore, 60);
  assert.equal(tieScore.optionFlipCheck.kind, 'tie');
  assert.equal(tieScore.optionFlipCheck.badgeLabel, 'DEAD HEAT — TRUE COIN FLIP');

  // Locked winner (Alpha = 100, Beta = 20 -> gap = 80, max single factor change on 60% weight is 4*12=48 < 80)
  const lockedScore = scoreOptions(rankedEqual, [
    { id: 'o1', label: 'Alpha', ratings: { a: 5, b: 5 } },
    { id: 'o2', label: 'Beta', ratings: { a: 1, b: 1 } },
  ]);
  assert.ok(lockedScore !== null);
  assert.equal(lockedScore.winner.totalScore, 100);
  assert.equal(lockedScore.runnerUp.totalScore, 20);
  assert.equal(lockedScore.optionFlipCheck.kind, 'locked');
  assert.equal(lockedScore.optionFlipCheck.flippable, false);
  assert.ok(lockedScore.optionFlipCheck.actionText.includes('Locked winner'));
});
