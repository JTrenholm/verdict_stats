import type { WeightsCaseData, WeightsPreset } from '../types';
import { makePairKey } from '../utils/weightsMath';

export const WEIGHTS_PRESETS: WeightsPreset[] = [
  {
    id: 'tough-trade-off',
    name: 'Tough Trade-Off',
    tagline: 'Includes a built-in contradiction & circular loop to catch live',
    data: {
      title: 'What I Actually Care About Right Now',
      items: [
        { id: 'ft', label: 'Free Time' },
        { id: 'mm', label: 'More Money' },
        { id: 'rc', label: 'Real Challenge' },
        { id: 'ls', label: 'Low Stress' },
      ],
      comparisons: {
        [makePairKey('ft', 'mm')]: -1, // Free Time slightly beats More Money (3)
        [makePairKey('ft', 'rc')]: 2, // Real Challenge clearly beats Free Time (1/5) -> sharp circular loop!
        [makePairKey('ft', 'ls')]: -3, // Free Time beats Low Stress by a lot (7)
        [makePairKey('mm', 'rc')]: -2, // More Money clearly beats Real Challenge (5)
        [makePairKey('mm', 'ls')]: -2, // More Money clearly beats Low Stress (5)
        [makePairKey('rc', 'ls')]: -1, // Real Challenge slightly beats Low Stress (3)
      },
    },
  },
  {
    id: 'decode-someone-else',
    name: 'Decode Someone Else',
    tagline: 'Plug in what their real actions choose over what',
    data: {
      title: 'What are they ACTUALLY optimizing for?',
      items: [
        { id: 'ego', label: 'Looking Right / Ego' },
        { id: 'conf', label: 'Avoiding Conflict' },
        { id: 'ctrl', label: 'Control' },
        { id: 'conv', label: 'Convenience / Speed' },
      ],
      comparisons: {
        [makePairKey('ego', 'conf')]: -1,
        [makePairKey('ego', 'ctrl')]: 1,
        [makePairKey('ego', 'conv')]: -2,
        [makePairKey('conf', 'ctrl')]: 2,
        [makePairKey('conf', 'conv')]: -1,
        [makePairKey('ctrl', 'conv')]: -3,
      },
    },
  },
  {
    id: 'big-purchase-filter',
    name: 'Big Purchase Filter',
    tagline: 'Separate real long-term value from impulse noise',
    data: {
      title: 'What matters most on this big purchase?',
      items: [
        { id: 'price', label: 'Upfront Price' },
        { id: 'rel', label: 'Long-Term Reliability' },
        { id: 'util', label: 'Space / Utility' },
        { id: 'joy', label: 'Daily Enjoyment' },
      ],
      comparisons: {
        [makePairKey('price', 'rel')]: 2,
        [makePairKey('price', 'util')]: 1,
        [makePairKey('price', 'joy')]: -1,
        [makePairKey('rel', 'util')]: -1,
        [makePairKey('rel', 'joy')]: -2,
        [makePairKey('util', 'joy')]: -1,
      },
      compareEnabled: true,
      options: [
        {
          id: 'opt-minivan',
          label: 'Used Minivan',
          ratings: {
            price: 2,
            rel: 4,
            util: 5,
            joy: 3,
          },
        },
        {
          id: 'opt-current',
          label: 'Keep Current Car',
          ratings: {
            price: 5,
            rel: 3,
            util: 3,
            joy: 3,
          },
        },
      ],
    },
  },
  {
    id: 'blank-trade-off',
    name: 'Blank Trade-Off',
    tagline: '4 editable options, all sliders centered at TIED',
    data: {
      title: '',
      items: [
        { id: 'opt-a', label: 'Option A' },
        { id: 'opt-b', label: 'Option B' },
        { id: 'opt-c', label: 'Option C' },
        { id: 'opt-d', label: 'Option D' },
      ],
      comparisons: {},
    },
  },
];

export function cloneWeightsData(data: WeightsCaseData): WeightsCaseData {
  return {
    title: data.title,
    items: data.items.map((item) => ({ ...item })),
    comparisons: { ...data.comparisons },
    ...(typeof data.compareEnabled === 'boolean'
      ? { compareEnabled: data.compareEnabled }
      : {}),
    ...(Array.isArray(data.options)
      ? {
          options: data.options.map((opt) => ({
            id: opt.id,
            label: opt.label,
            ratings: { ...opt.ratings },
          })),
        }
      : {}),
  };
}

export function createBlankWeightsData(enableCompare = false): WeightsCaseData {
  const stamp = Date.now().toString(36);
  const f1 = `p-${stamp}-1`;
  const f2 = `p-${stamp}-2`;
  const f3 = `p-${stamp}-3`;
  const neutralRatings = { [f1]: 3, [f2]: 3, [f3]: 3 };
  return {
    title: '',
    items: [
      { id: f1, label: '' },
      { id: f2, label: '' },
      { id: f3, label: '' },
    ],
    comparisons: {},
    compareEnabled: enableCompare,
    options: [
      { id: `opt-${stamp}-a`, label: '', ratings: { ...neutralRatings } },
      { id: `opt-${stamp}-b`, label: '', ratings: { ...neutralRatings } },
    ],
  };
}

export function getDefaultWeightsData(): WeightsCaseData {
  return cloneWeightsData(WEIGHTS_PRESETS[0].data);
}
