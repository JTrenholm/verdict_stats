import type { ModuleId } from '../types';

export type UndoEase = 'easy' | 'messy' | 'locked';
export type DownsideSeverity = 'annoying' | 'week' | 'months';
export type TripUpTopic = 'tradeoffs' | 'hunch' | 'numbers' | 'routine';
export type FastCallTier = 'two-way-door' | 'quick-check' | 'high-stakes';

export interface FastCallVerdict {
  tier: FastCallTier;
  targetModule: ModuleId;
  targetToolLabel: string;
  bannerLabel: string;
  callout: string;
  primaryCta: string;
  secondaryCta: string | null;
}

const TOPIC_TO_MODULE: Record<
  TripUpTopic,
  { module: ModuleId; label: string; quickTrap: string; highStakesWhy: string }
> = {
  tradeoffs: {
    module: 'weights',
    label: 'WEIGHTS',
    quickTrap:
      'Spend 60 seconds forcing head-to-head trade-offs so you catch any hidden contradiction before picking.',
    highStakesWhy:
      'On high-stakes choices, people claim 4 things all matter "9/10" and rationalize their impulse. Force real trade-offs and score your options first.',
  },
  hunch: {
    module: 'bayes',
    label: 'BAYES',
    quickTrap:
      'Check whether your strongest clue actually separates true from false — or just happens either way.',
    highStakesWhy:
      'Under high stakes, noisy clues feel loud and confirmation bias spikes. Test how often each clue happens anyway before acting.',
  },
  numbers: {
    module: 'sim',
    label: 'SIM',
    quickTrap:
      'Stress-test your rough Low / Likely / High numbers so one worst-case tail does not blindside your plan.',
    highStakesWhy:
      'Napkin averages lie badly when delays or costs stack up on the bad side. Run 5,000 futures to see your real odds and #1 risk driver.',
  },
  routine: {
    module: 'doe',
    label: 'DOE',
    quickTrap:
      'Isolate one or two routine variables cleanly instead of changing five habits at once and guessing what worked.',
    highStakesWhy:
      'Changing multiple levers at once hides what actually caused the shift. Structure a clean test before locking in a major routine change.',
  },
};

export function evaluateFastCall(
  undo: UndoEase,
  downside: DownsideSeverity,
  topic: TripUpTopic
): FastCallVerdict {
  const mapped = TOPIC_TO_MODULE[topic];

  // Case A: Easy to undo + low downside -> Two-Way Door
  if (undo === 'easy' && downside === 'annoying') {
    return {
      tier: 'two-way-door',
      targetModule: mapped.module,
      targetToolLabel: mapped.label,
      bannerLabel: 'TWO-WAY DOOR — STOP OVERTHINKING',
      callout:
        'Easy to undo and low downside. Spending 15 minutes analyzing this costs more than just trying it and reversing if it flops.',
      primaryCta: 'CLOSE & JUST ACT',
      secondaryCta: `Run ${mapped.label} anyway ->`,
    };
  }

  // Case B: Easy + week hurt OR Messy + annoying -> Quick Check
  if (
    (undo === 'easy' && downside === 'week') ||
    (undo === 'messy' && downside === 'annoying')
  ) {
    return {
      tier: 'quick-check',
      targetModule: mapped.module,
      targetToolLabel: mapped.label,
      bannerLabel: 'QUICK CHECK — THEN MOVE',
      callout: mapped.quickTrap,
      primaryCta: `OPEN ${mapped.label}`,
      secondaryCta: null,
    };
  }

  // Case C: Locked in OR hurts months+ OR messy + week hurt -> High Stakes
  return {
    tier: 'high-stakes',
    targetModule: mapped.module,
    targetToolLabel: mapped.label,
    bannerLabel: 'HIGH STAKES — RUN THE NUMBERS FIRST',
    callout: mapped.highStakesWhy,
    primaryCta: `OPEN ${mapped.label}`,
    secondaryCta: null,
  };
}
