import type { BayesCaseData, BayesPreset } from '../types';

export const BAYES_PRESETS: BayesPreset[] = [
  {
    id: 'mixed-signal',
    name: 'Mixed Signal Check',
    tagline: '2 classic 1:1 noise traps + 1 real signal',
    data: {
      hypothesis: 'They are genuinely upset with me, not just stressed',
      prior: 0.5,
      threshold: 0.7,
      evidence: [
        {
          id: 'ms-1',
          label: 'Short one-word text replies today',
          pGivenTrue: 0.75,
          pGivenFalse: 0.65,
          muted: false,
        },
        {
          id: 'ms-2',
          label: 'Cancelled dinner citing a heavy deadline',
          pGivenTrue: 0.55,
          pGivenFalse: 0.5,
          muted: false,
        },
        {
          id: 'ms-3',
          label: 'Still sent an unprompted meme & checked in later',
          pGivenTrue: 0.15,
          pGivenFalse: 0.6,
          muted: false,
        },
      ],
    },
  },
  {
    id: 'opportunity-gut-check',
    name: 'Opportunity / Deal Gut-Check',
    tagline: 'Weigh upside against a concrete red flag',
    data: {
      hypothesis: 'This offer is genuinely better than my current path',
      prior: 0.4,
      threshold: 0.7,
      evidence: [
        {
          id: 'od-1',
          label: 'Base pay + equity beats 2-year internal upside',
          pGivenTrue: 0.85,
          pGivenFalse: 0.25,
          muted: false,
        },
        {
          id: 'od-2',
          label: 'Hiring manager dodged direct questions on churn',
          pGivenTrue: 0.28,
          pGivenFalse: 0.7,
          muted: false,
        },
        {
          id: 'od-3',
          label: 'Role scope gives direct ownership of core roadmap',
          pGivenTrue: 0.78,
          pGivenFalse: 0.22,
          muted: false,
        },
      ],
    },
  },
  {
    id: 'burnout-vs-boredom',
    name: 'Burnout vs. Boredom',
    tagline: 'Separate nervous-system depletion from low challenge',
    data: {
      hypothesis: "I'm actually burned out rather than just unchallenged",
      prior: 0.45,
      threshold: 0.7,
      evidence: [
        {
          id: 'bb-1',
          label: 'Full weekend rest fails to restore baseline energy',
          pGivenTrue: 0.84,
          pGivenFalse: 0.2,
          muted: false,
        },
        {
          id: 'bb-2',
          label: 'A fresh side-project sounds draining, not exciting',
          pGivenTrue: 0.8,
          pGivenFalse: 0.18,
          muted: false,
        },
        {
          id: 'bb-3',
          label: 'Procrastinating on routine admin tasks',
          pGivenTrue: 0.72,
          pGivenFalse: 0.68,
          muted: false,
        },
      ],
    },
  },
  {
    id: 'blank-audit',
    name: 'Blank Audit',
    tagline: '50% starting gut feeling, 70% act line, 1 empty clue',
    data: {
      hypothesis: '',
      prior: 0.5,
      threshold: 0.7,
      evidence: [
        {
          id: 'blank-1',
          label: '',
          pGivenTrue: 0.5,
          pGivenFalse: 0.5,
          muted: false,
        },
      ],
    },
  },
];

export function cloneBayesData(data: BayesCaseData): BayesCaseData {
  return {
    hypothesis: data.hypothesis,
    prior: data.prior,
    threshold: data.threshold,
    evidence: data.evidence.map((item) => ({ ...item })),
  };
}

export function createBlankBayesData(): BayesCaseData {
  return {
    hypothesis: '',
    prior: 0.5,
    threshold: 0.7,
    evidence: [
      {
        id: `ev-${Date.now()}-1`,
        label: '',
        pGivenTrue: 0.5,
        pGivenFalse: 0.5,
        muted: false,
      },
    ],
  };
}

export function getDefaultBayesData(): BayesCaseData {
  return cloneBayesData(BAYES_PRESETS[0].data);
}
