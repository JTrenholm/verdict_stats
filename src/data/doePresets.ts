import type { DoeCaseData, DoePreset } from '../types';
import { generateFairSchedule } from '../utils/doeMath';

function buildAfternoonEnergyPreset(): DoeCaseData {
  const seed = 4107;
  const baseSchedule = generateFairSchedule('two_tweaks', 8, seed);

  // Classic hidden Team-Up synergy:
  // Neither: 5.1, 5.3 (avg 5.2)
  // Lighter Lunch only: 5.5, 5.7 (avg 5.6)
  // Later Caffeine only: 5.4, 5.6 (avg 5.5)
  // Both together: 7.7, 8.1 (avg 7.9 -> +2.7 over Neither, ~3% luck chance)
  const scoreQueues: Record<string, number[]> = {
    '00': [5.1, 5.3],
    '10': [5.5, 5.7],
    '01': [5.4, 5.6],
    '11': [7.7, 8.1],
  };

  const trials = baseSchedule.map((t) => {
    const key = `${t.aOn ? '1' : '0'}${t.bOn ? '1' : '0'}`;
    const score = scoreQueues[key]?.shift() ?? null;
    return { ...t, score };
  });

  return {
    title: 'Afternoon Energy Crash Test',
    mode: 'two_tweaks',
    tweakA: 'Lighter Lunch',
    tweakB: 'Later Caffeine',
    metricName: '3 PM Energy Score',
    metricUnit: '/10',
    higherIsBetter: true,
    totalTrials: 8,
    seed,
    trials,
  };
}

export const DOE_PRESETS: DoePreset[] = [
  {
    id: 'afternoon-energy-crash',
    name: 'Afternoon Energy Crash',
    tagline: '8 completed days showing a hidden team-up between lunch and caffeine.',
    data: buildAfternoonEnergyPreset(),
  },
  {
    id: 'deep-focus-sprint',
    name: 'Deep Focus Sprint',
    tagline: 'Blank 8-day schedule: Phone in Other Room × Instrumental Audio.',
    data: {
      title: 'Deep Focus Sprint',
      mode: 'two_tweaks',
      tweakA: 'Phone in Other Room',
      tweakB: 'Instrumental Audio Only',
      metricName: 'Focused Mins',
      metricUnit: 'mins',
      higherIsBetter: true,
      totalTrials: 8,
      seed: 2209,
      trials: generateFairSchedule('two_tweaks', 8, 2209),
    },
  },
  {
    id: 'sleep-quality-test',
    name: 'Sleep Quality Test',
    tagline: 'Blank 8-day schedule: Cool Room × No Screens 45m Before Bed.',
    data: {
      title: 'Sleep Quality Test',
      mode: 'two_tweaks',
      tweakA: 'Cool Room',
      tweakB: 'No Screens 45m Before Bed',
      metricName: 'Morning Readiness',
      metricUnit: '/10',
      higherIsBetter: true,
      totalTrials: 8,
      seed: 7741,
      trials: generateFairSchedule('two_tweaks', 8, 7741),
    },
  },
  {
    id: 'single-tweak-check',
    name: 'Single Tweak Check',
    tagline: 'Blank 8-day paired test for checking just one routine change.',
    data: {
      title: 'Morning Walk Energy Check',
      mode: 'one_tweak',
      tweakA: '15-Min Morning Walk',
      tweakB: '',
      metricName: 'Midday Focus',
      metricUnit: '/10',
      higherIsBetter: true,
      totalTrials: 8,
      seed: 9031,
      trials: generateFairSchedule('one_tweak', 8, 9031),
    },
  },
];

export function cloneDoeData(data: DoeCaseData): DoeCaseData {
  return {
    ...data,
    trials: data.trials.map((t) => ({ ...t })),
  };
}

export function createBlankDoeData(seedOverride?: number): DoeCaseData {
  const seed =
    typeof seedOverride === 'number' && Number.isFinite(seedOverride)
      ? seedOverride
      : (Date.now() % 89999) + 1000;
  return {
    title: '',
    mode: 'two_tweaks',
    tweakA: '',
    tweakB: '',
    metricName: '',
    metricUnit: '',
    higherIsBetter: true,
    totalTrials: 8,
    seed,
    trials: generateFairSchedule('two_tweaks', 8, seed),
  };
}

export function getDefaultDoeData(): DoeCaseData {
  return cloneDoeData(DOE_PRESETS[0].data);
}
