import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeDoe,
  formatDoePlainTextBrief,
  generateFairSchedule,
} from './doeMath';
import { DOE_PRESETS, cloneDoeData } from '../data/doePresets';

test('generateFairSchedule creates balanced randomized blocks for two_tweaks and one_tweak', () => {
  const twoBlock = generateFairSchedule('two_tweaks', 12, 555);
  assert.equal(twoBlock.length, 12);

  // Every block of 4 must contain all 4 combinations exactly once
  for (let b = 0; b < 3; b += 1) {
    const slice = twoBlock.slice(b * 4, b * 4 + 4);
    const keys = new Set(slice.map((t) => `${t.aOn ? 1 : 0}${t.bOn ? 1 : 0}`));
    assert.equal(keys.size, 4);
  }

  const oneBlock = generateFairSchedule('one_tweak', 8, 555);
  assert.equal(oneBlock.length, 8);
  for (let p = 0; p < 4; p += 1) {
    const slice = oneBlock.slice(p * 2, p * 2 + 2);
    const aFlags = new Set(slice.map((t) => t.aOn));
    assert.equal(aFlags.size, 2);
  }
});

test('Afternoon Energy Crash default preset detects hidden Team-Up synergy with low luck chance', () => {
  const preset = cloneDoeData(DOE_PRESETS[0].data);
  const analysis = analyzeDoe(preset);

  assert.equal(analysis.completedCount, 8);
  assert.equal(analysis.nextUnloggedIndex, null);
  assert.equal(analysis.status, 'synergy');
  assert.equal(analysis.statusBadge, 'THEY TEAM UP — USE BOTH');
  assert.equal(analysis.bestComboKey, '11');
  assert.ok(analysis.interaction > 1.5);
  assert.ok(analysis.luckChance !== null && analysis.luckChance <= 0.08);
  assert.ok((analysis.bestVsBaselineDelta ?? 0) > 2.4);
});

test('Blank preset classifies as NEED MORE DAYS and highlights Day 1 as next unlogged', () => {
  const blank = cloneDoeData(DOE_PRESETS[1].data);
  const analysis = analyzeDoe(blank);

  assert.equal(analysis.completedCount, 0);
  assert.equal(analysis.nextUnloggedIndex, 1);
  assert.equal(analysis.status, 'collecting');
  assert.equal(analysis.statusBadge, 'NEED MORE DAYS');
  assert.equal(analysis.luckChance, null);
});

test('Clash scenario detects negative interaction and picks single best tweak', () => {
  const base = cloneDoeData(DOE_PRESETS[1].data);
  // 00: 40,42; 10: 78,82; 01: 76,80; 11: 42,44 (doing both cancels out!)
  const queues: Record<string, number[]> = {
    '00': [40, 42],
    '10': [78, 82],
    '01': [76, 80],
    '11': [42, 44],
  };
  base.trials = base.trials.map((t) => {
    const key = `${t.aOn ? '1' : '0'}${t.bOn ? '1' : '0'}`;
    return { ...t, score: queues[key].shift() ?? null };
  });

  const analysis = analyzeDoe(base);
  assert.equal(analysis.status, 'clash');
  assert.equal(analysis.statusBadge, 'THEY CLASH — PICK JUST ONE');
  assert.ok(analysis.interaction < -50);
  assert.equal(analysis.bestComboKey, '10');
});

test('Single-tweak mode respects lower-is-better direction', () => {
  const single = cloneDoeData(DOE_PRESETS[3].data);
  single.metricName = 'Time to Fall Asleep';
  single.metricUnit = 'mins';
  single.higherIsBetter = false;

  const queues: Record<string, number[]> = {
    '0': [42, 46, 44, 48],
    '1': [18, 20, 19, 21],
  };
  single.trials = single.trials.map((t) => ({
    ...t,
    score: queues[t.aOn ? '1' : '0'].shift() ?? null,
  }));

  const analysis = analyzeDoe(single);
  assert.equal(analysis.status, 'single');
  assert.equal(analysis.statusBadge, 'TWEAK WORKS');
  assert.equal(analysis.bestComboKey, '10');
  assert.ok(analysis.mainA > 20);
  assert.ok(analysis.luckChance !== null && analysis.luckChance <= 0.05);
});

test('Plain-text DOE brief uses VERDICT header and avoids statistical jargon', () => {
  const brief = formatDoePlainTextBrief(DOE_PRESETS[0].data);
  assert.ok(brief.includes('VERDICT — DOE'));
  assert.ok(brief.includes('Afternoon Energy Crash Test'));
  assert.ok(brief.includes('THEY TEAM UP — USE BOTH'));
  assert.ok(!/ANOVA|p-value|Cohen|Factorial|Permutation/i.test(brief));
});
