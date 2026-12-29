import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DRAFTS_STORAGE_KEY,
  LEGACY_STORAGE_KEY,
  STORAGE_KEY,
  computeCalibrationStats,
  formatBackupFilename,
  loadCasesFromStorage,
  loadDraftsFromStorage,
  mergeCasesById,
  parseAndValidateCasesJson,
  saveDraftsToStorage,
  serializeCasesBackup,
} from './storage';
import type { BayesCaseRecord, CaseRecord } from '../types';
import { createBlankBayesData } from '../data/bayesPresets';
import { createBlankWeightsData } from '../data/weightsPresets';
import { createBlankSimData } from '../data/simPresets';
import { createBlankDoeData } from '../data/doePresets';

const sampleCase: BayesCaseRecord = {
  id: 'case-1',
  module: 'bayes',
  title: 'Test belief',
  headlineResult: '50% -> 24%',
  verdictSummary: 'BELOW 70% ACTION LINE · 3 ACTIVE',
  createdAt: '2026-12-28T10:00:00.000Z',
  updatedAt: '2026-12-28T10:00:00.000Z',
  payload: {
    hypothesis: 'Test belief',
    prior: 0.5,
    threshold: 0.7,
    evidence: [
      {
        id: 'ev-1',
        label: 'Clue A',
        pGivenTrue: 0.75,
        pGivenFalse: 0.25,
        muted: false,
      },
    ],
  },
};

test('formatBackupFilename matches verdict-backup-YYYY-MM-DD.json', () => {
  const filename = formatBackupFilename(new Date(2026, 11, 5));
  assert.equal(filename, 'verdict-backup-2026-12-05.json');
});

test('serializeCasesBackup and parseAndValidateCasesJson round-trip cleanly', () => {
  const json = serializeCasesBackup([sampleCase]);
  const parsed = parseAndValidateCasesJson(json);

  assert.equal(parsed.ok, true);
  assert.equal(parsed.validCases.length, 1);
  assert.equal(parsed.validCases[0].id, 'case-1');
  assert.equal(parsed.skippedCount, 0);
});

test('parseAndValidateCasesJson rejects corrupt JSON and malformed structures without crashing', () => {
  const badSyntax = parseAndValidateCasesJson('{not-valid-json');
  assert.equal(badSyntax.ok, false);
  assert.ok(badSyntax.error);

  const wrongShape = parseAndValidateCasesJson('{"hello":"world"}');
  assert.equal(wrongShape.ok, false);

  const mixedArray = parseAndValidateCasesJson(
    JSON.stringify([sampleCase, { id: 'bad', module: 'unknown' }, null])
  );
  assert.equal(mixedArray.ok, true);
  assert.equal(mixedArray.validCases.length, 1);
  assert.equal(mixedArray.skippedCount, 2);
});

test('mergeCasesById merges by ID keeping newer updatedAt and sorts newest first', () => {
  const olderUpdate: BayesCaseRecord = {
    ...sampleCase,
    title: 'Stale title',
    updatedAt: '2026-12-28T09:00:00.000Z',
  };
  const newerSecond: BayesCaseRecord = {
    ...sampleCase,
    id: 'case-2',
    title: 'Second case',
    updatedAt: '2026-12-28T12:00:00.000Z',
  };

  const merged = mergeCasesById([sampleCase], [olderUpdate, newerSecond]);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].id, 'case-2');
  assert.equal(merged[1].id, 'case-1');
  assert.equal(merged[1].title, 'Test belief');
});

test('WEIGHTS case records validate and round-trip through JSON backup cleanly', () => {
  const weightsCase = {
    id: 'weights-1',
    module: 'weights' as const,
    title: 'What matters right now',
    headlineResult: 'FREE TIME 38%',
    verdictSummary: 'CLASH · FLIPPABLE LEAD',
    createdAt: '2026-12-28T10:00:00.000Z',
    updatedAt: '2026-12-28T10:00:00.000Z',
    payload: {
      title: 'What matters right now',
      items: [
        { id: 'a', label: 'Free Time' },
        { id: 'b', label: 'More Money' },
        { id: 'c', label: 'Low Stress' },
      ],
      comparisons: {
        a__b: -2,
        a__c: -3,
        b__c: -1,
      },
    },
  };

  const json = serializeCasesBackup([sampleCase, weightsCase]);
  const parsed = parseAndValidateCasesJson(json);

  assert.equal(parsed.ok, true);
  assert.equal(parsed.validCases.length, 2);
  const restored = parsed.validCases.find((c) => c.id === 'weights-1');
  assert.ok(restored && restored.module === 'weights');
  assert.equal(restored.payload.items.length, 3);
  assert.equal(restored.payload.comparisons['a__b'], -2);
});

test('SIM case records validate and round-trip through JSON backup cleanly', () => {
  const simCase = {
    id: 'sim-1',
    module: 'sim' as const,
    title: 'Real Project Time',
    headlineResult: '28% CHANCE',
    verdictSummary: 'MIDDLE 13.8 hrs · LIKELY TO MISS',
    createdAt: '2026-12-28T10:00:00.000Z',
    updatedAt: '2026-12-28T10:00:00.000Z',
    payload: {
      title: 'Real Project Time',
      mode: 'sum' as const,
      unit: 'hrs' as const,
      goalValue: 12,
      goalDirection: 'under' as const,
      variables: [
        { id: 'v1', label: 'Setup', low: 1, likely: 1.5, high: 3, locked: false },
        { id: 'v2', label: 'Core Work', low: 4, likely: 5, high: 8, locked: true },
      ],
    },
  };

  const json = serializeCasesBackup([sampleCase, simCase]);
  const parsed = parseAndValidateCasesJson(json);

  assert.equal(parsed.ok, true);
  assert.equal(parsed.validCases.length, 2);
  const restored = parsed.validCases.find((c) => c.id === 'sim-1');
  assert.ok(restored && restored.module === 'sim');
  assert.equal(restored.payload.mode, 'sum');
  assert.equal(restored.payload.unit, 'hrs');
  assert.equal(restored.payload.variables.length, 2);
  assert.equal(restored.payload.variables[1].locked, true);
});

test('loadCasesFromStorage safely migrates legacy axiom_cases_v1 into verdict_cases_v1', () => {
  const store = new Map<string, string>();
  store.set(LEGACY_STORAGE_KEY, JSON.stringify([sampleCase]));
  const fakeStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
  };

  const loaded = loadCasesFromStorage(fakeStorage);
  assert.equal(loaded.length, 1);
  assert.equal(loaded[0].id, 'case-1');
  assert.equal(loaded[0].outcome, 'open');
  assert.ok(store.has(STORAGE_KEY), 'Expected migrated cases written to verdict_cases_v1');
});

test('Outcome stamps, 1-line takeaways, Stage 2 weights options, and calibration stats round-trip cleanly', () => {
  const stampedBayes: CaseRecord = {
    ...sampleCase,
    outcome: 'held_up',
    lesson: 'Waiting 24 hours saved an awkward confrontation.',
  };
  const stampedWeights: CaseRecord = {
    id: 'weights-stage2',
    module: 'weights',
    title: 'Big Purchase Filter',
    headlineResult: 'USED MINIVAN 77/100',
    verdictSummary: '#1 LONG-TERM RELIABILITY (45%) · SOLID',
    createdAt: '2026-12-28T10:00:00.000Z',
    updatedAt: '2026-12-28T11:00:00.000Z',
    outcome: 'missed',
    lesson: 'Underestimated insurance jump.',
    payload: {
      title: 'Big Purchase Filter',
      items: [
        { id: 'price', label: 'Upfront Price' },
        { id: 'rel', label: 'Long-Term Reliability' },
        { id: 'util', label: 'Space / Utility' },
      ],
      comparisons: { price__rel: 2 },
      compareEnabled: true,
      options: [
        { id: 'o1', label: 'Used Minivan', ratings: { price: 2, rel: 4, util: 5 } },
        { id: 'o2', label: 'Keep Current Car', ratings: { price: 5, rel: 3, util: 3 } },
      ],
    },
  };
  const openBayes: CaseRecord = {
    ...sampleCase,
    id: 'case-open',
  };

  const json = serializeCasesBackup([stampedBayes, stampedWeights, openBayes]);
  const parsed = parseAndValidateCasesJson(json);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.validCases.length, 3);

  const wRestored = parsed.validCases.find((c) => c.id === 'weights-stage2');
  assert.ok(wRestored && wRestored.module === 'weights');
  assert.equal(wRestored.outcome, 'missed');
  assert.equal(wRestored.lesson, 'Underestimated insurance jump.');
  assert.equal(wRestored.payload.compareEnabled, true);
  assert.equal(wRestored.payload.options?.length, 2);

  const stats = computeCalibrationStats(parsed.validCases);
  assert.equal(stats.total, 3);
  assert.equal(stats.heldUp, 1);
  assert.equal(stats.missed, 1);
  assert.equal(stats.open, 1);
  assert.equal(stats.resolvedCount, 2);
  assert.equal(stats.hitRate, 50);
  assert.equal(stats.perModule.length, 2);
  assert.deepEqual(stats.perModule[0], { module: 'bayes', heldUp: 1, resolved: 1 });
  assert.deepEqual(stats.perModule[1], { module: 'weights', heldUp: 0, resolved: 1 });
});

test('DOE case records validate, round-trip through JSON backup, and roll into calibration stats', () => {
  const doeCase: CaseRecord = {
    id: 'doe-1',
    module: 'doe',
    title: 'Afternoon Energy Crash Test',
    headlineResult: 'BOTH ON (8/8D)',
    verdictSummary: 'THEY TEAM UP — USE BOTH · VERY LOW CHANCE OF LUCK',
    createdAt: '2026-12-28T10:00:00.000Z',
    updatedAt: '2026-12-28T12:00:00.000Z',
    outcome: 'held_up',
    lesson: 'Lighter lunch plus later caffeine killed the 3 PM slump.',
    payload: {
      title: 'Afternoon Energy Crash Test',
      mode: 'two_tweaks',
      tweakA: 'Lighter Lunch',
      tweakB: 'Later Caffeine',
      metricName: '3 PM Energy Score',
      metricUnit: '/10',
      higherIsBetter: true,
      totalTrials: 8,
      seed: 4107,
      trials: [
        { index: 1, aOn: false, bOn: false, score: 5.1 },
        { index: 2, aOn: true, bOn: false, score: 5.5 },
        { index: 3, aOn: false, bOn: true, score: 5.4 },
        { index: 4, aOn: true, bOn: true, score: 7.7 },
        { index: 5, aOn: false, bOn: false, score: 5.3 },
        { index: 6, aOn: true, bOn: false, score: 5.7 },
        { index: 7, aOn: false, bOn: true, score: 5.6 },
        { index: 8, aOn: true, bOn: true, score: 8.1 },
      ],
    },
  };

  const json = serializeCasesBackup([sampleCase, doeCase]);
  const parsed = parseAndValidateCasesJson(json);

  assert.equal(parsed.ok, true);
  assert.equal(parsed.validCases.length, 2);
  const restored = parsed.validCases.find((c) => c.id === 'doe-1');
  assert.ok(restored && restored.module === 'doe');
  assert.equal(restored.payload.trials.length, 8);
  assert.equal(restored.payload.trials[7].score, 8.1);
  assert.equal(restored.outcome, 'held_up');

  const stats = computeCalibrationStats(parsed.validCases);
  assert.equal(stats.heldUp, 1);
  assert.deepEqual(stats.perModule, [{ module: 'doe', heldUp: 1, resolved: 1 }]);
});

test('Auto-saved drafts persist under verdict_drafts_v1 preserving blank inputs and nullable SIM factors', () => {
  const store = new Map<string, string>();
  const fakeStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
  };

  const blankBayes = createBlankBayesData();
  blankBayes.hypothesis = 'Half-typed hunch';
  const blankWeights = createBlankWeightsData(true);
  const blankSim = createBlankSimData();
  const blankDoe = createBlankDoeData(101);

  saveDraftsToStorage(fakeStorage, {
    activeTab: 'sim',
    bayes: blankBayes,
    weights: blankWeights,
    sim: blankSim,
    doe: blankDoe,
  });

  assert.ok(store.has(DRAFTS_STORAGE_KEY));
  assert.equal(store.has(STORAGE_KEY), false);

  const restored = loadDraftsFromStorage(fakeStorage);
  assert.ok(restored);
  assert.equal(restored.activeTab, 'sim');
  assert.equal(restored.bayes?.hypothesis, 'Half-typed hunch');
  assert.equal(restored.bayes?.evidence[0].label, '');
  assert.equal(restored.weights?.compareEnabled, true);
  assert.equal(restored.weights?.items[0].label, '');
  assert.equal(restored.weights?.options?.[0].label, '');
  assert.equal(restored.sim?.goalValue, null);
  assert.equal(restored.sim?.variables[0].low, null);
  assert.equal(restored.doe?.tweakA, '');
  assert.equal(restored.doe?.trials.length, 8);
});


