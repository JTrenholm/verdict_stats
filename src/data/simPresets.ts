import type { SimCaseData, SimPreset } from '../types';

export const SIM_PRESETS: SimPreset[] = [
  {
    id: 'real-project-time',
    name: 'Real Project Time',
    tagline: 'Napkin sum says 10.5 hrs — see why you likely miss 12 hrs',
    data: {
      title: 'Real Time to Finish This Project',
      mode: 'sum',
      unit: 'hrs',
      goalValue: 12,
      goalDirection: 'under',
      variables: [
        {
          id: 'rpt-1',
          label: 'Setup & Prep',
          low: 1,
          likely: 1.5,
          high: 2.5,
          locked: false,
        },
        {
          id: 'rpt-2',
          label: 'Core Build',
          low: 3,
          likely: 4,
          high: 7.5,
          locked: false,
        },
        {
          id: 'rpt-3',
          label: 'Debugging & Fixes',
          low: 1.5,
          likely: 3,
          high: 16.5,
          locked: false,
        },
        {
          id: 'rpt-4',
          label: 'Final Polish & Handoff',
          low: 1.5,
          likely: 2,
          high: 3,
          locked: false,
        },
      ],
    },
  },
  {
    id: 'trip-purchase-budget',
    name: 'Trip / Purchase Budget',
    tagline: 'Spot hidden fees and surprise extras before you commit',
    data: {
      title: 'Real Total Cost of Weekend Trip',
      mode: 'sum',
      unit: '$',
      goalValue: 1500,
      goalDirection: 'under',
      variables: [
        {
          id: 'tpb-1',
          label: 'Main Ticket / Core Cost',
          low: 680,
          likely: 750,
          high: 920,
          locked: false,
        },
        {
          id: 'tpb-2',
          label: 'Hidden Fees & Taxes',
          low: 90,
          likely: 140,
          high: 290,
          locked: false,
        },
        {
          id: 'tpb-3',
          label: 'Food & Fuel',
          low: 220,
          likely: 310,
          high: 480,
          locked: false,
        },
        {
          id: 'tpb-4',
          label: 'Surprise Repairs / Extras',
          low: 40,
          likely: 150,
          high: 650,
          locked: false,
        },
      ],
    },
  },
  {
    id: 'side-project-worth-it',
    name: 'Is This Side-Project Worth It?',
    tagline: 'Divide real payout by all the hidden hours',
    data: {
      title: 'True Hourly Rate on This Side-Project',
      mode: 'ratio',
      unit: '$/hr',
      goalValue: 40,
      goalDirection: 'over',
      variables: [
        {
          id: 'spw-1',
          label: 'Expected Payout',
          low: 1200,
          likely: 1800,
          high: 2400,
          role: 'top',
          locked: false,
        },
        {
          id: 'spw-2',
          label: 'Build Hours',
          low: 14,
          likely: 20,
          high: 34,
          role: 'bottom',
          locked: false,
        },
        {
          id: 'spw-3',
          label: 'Bug-Fix & Polish Hours',
          low: 4,
          likely: 10,
          high: 30,
          role: 'bottom',
          locked: false,
        },
        {
          id: 'spw-4',
          label: 'Admin / Learning Curve Hours',
          low: 3,
          likely: 6,
          high: 16,
          role: 'bottom',
          locked: false,
        },
      ],
    },
  },
  {
    id: 'big-move-net-payoff',
    name: 'Big Move Net Payoff',
    tagline: 'Weigh upside gains against transition costs and downside',
    data: {
      title: 'First-Year Net Gain From Switching',
      mode: 'net',
      unit: '$',
      goalValue: 2000,
      goalDirection: 'over',
      variables: [
        {
          id: 'bmn-1',
          label: 'Base Pay Bump',
          low: 4500,
          likely: 6000,
          high: 7500,
          sign: '+',
          locked: false,
        },
        {
          id: 'bmn-2',
          label: 'Bonus / Side Upside',
          low: 0,
          likely: 1500,
          high: 4000,
          sign: '+',
          locked: false,
        },
        {
          id: 'bmn-3',
          label: 'Moving & Setup Costs',
          low: 1400,
          likely: 2200,
          high: 4800,
          sign: '-',
          locked: false,
        },
        {
          id: 'bmn-4',
          label: 'Unplanned Downtime / Risk',
          low: 300,
          likely: 1200,
          high: 5200,
          sign: '-',
          locked: false,
        },
      ],
    },
  },
  {
    id: 'blank-stress-test',
    name: 'Blank Stress-Test',
    tagline: 'Clean total stack with 3 simple editable factors',
    data: {
      title: '',
      mode: 'sum',
      unit: '',
      goalValue: 100,
      goalDirection: 'under',
      variables: [
        {
          id: 'bst-1',
          label: 'Factor 1',
          low: 15,
          likely: 25,
          high: 45,
          locked: false,
        },
        {
          id: 'bst-2',
          label: 'Factor 2',
          low: 20,
          likely: 30,
          high: 50,
          locked: false,
        },
        {
          id: 'bst-3',
          label: 'Factor 3',
          low: 10,
          likely: 20,
          high: 40,
          locked: false,
        },
      ],
    },
  },
];

export function cloneSimData(data: SimCaseData): SimCaseData {
  return {
    title: data.title,
    mode: data.mode,
    unit: data.unit,
    goalValue: data.goalValue,
    goalDirection: data.goalDirection,
    variables: data.variables.map((v) => ({ ...v })),
  };
}

export function createBlankSimData(): SimCaseData {
  const stamp = Date.now().toString(36);
  return {
    title: '',
    mode: 'sum',
    unit: '',
    goalValue: null,
    goalDirection: 'under',
    variables: [
      { id: `v-${stamp}-1`, label: '', low: null, likely: null, high: null, locked: false },
      { id: `v-${stamp}-2`, label: '', low: null, likely: null, high: null, locked: false },
      { id: `v-${stamp}-3`, label: '', low: null, likely: null, high: null, locked: false },
    ],
  };
}

export function getDefaultSimData(): SimCaseData {
  return cloneSimData(SIM_PRESETS[0].data);
}
