export type ModuleId = 'bayes' | 'weights' | 'sim' | 'doe';
export type NavTab = ModuleId | 'cases';

export interface BayesEvidence {
  id: string;
  label: string;
  /** Probability of observing this clue if the hypothesis is TRUE [0.02, 0.98] */
  pGivenTrue: number;
  /** Probability of observing this clue if the hypothesis is FALSE [0.02, 0.98] */
  pGivenFalse: number;
  /** When true, clue is dimmed and excluded from sequential updating */
  muted: boolean;
}

export interface BayesCaseData {
  hypothesis: string;
  /** Base rate / prior probability [0.01, 0.99] */
  prior: number;
  /** Action threshold probability [0.10, 0.95], default 0.70 */
  threshold: number;
  evidence: BayesEvidence[];
}

export interface BayesPreset {
  id: string;
  name: string;
  tagline: string;
  data: BayesCaseData;
}

export interface WeightsItem {
  id: string;
  label: string;
}

export interface WeightsOption {
  id: string;
  label: string;
  /** Integer rating 1..5 for each priority itemId (default 3) */
  ratings: Record<string, number>;
}

export interface WeightsCaseData {
  title: string;
  /** 3 to 6 priority items */
  items: WeightsItem[];
  /** Map keyed by "${idA}__${idB}" storing integer step -4..+4 */
  comparisons: Record<string, number>;
  /** Stage 2 optional real-options comparison */
  compareEnabled?: boolean;
  /** 2 to 4 real choices rated 1..5 per priority item */
  options?: WeightsOption[];
}

export interface WeightsPreset {
  id: string;
  name: string;
  tagline: string;
  data: WeightsCaseData;
}

export type SimMode = 'sum' | 'net' | 'multiply' | 'ratio';
export type SimGoalDirection = 'under' | 'over';
export type SimUnit = '$' | 'hrs' | '$/hr' | '%' | '';

export interface SimVariable {
  id: string;
  label: string;
  low: number | null;
  likely: number | null;
  high: number | null;
  /** Used in 'net' mode */
  sign?: '+' | '-';
  /** Used in 'ratio' mode */
  role?: 'top' | 'bottom';
  /** When true, locks this variable to its likely value to remove uncertainty */
  locked?: boolean;
}

export interface SimCaseData {
  title: string;
  mode: SimMode;
  unit: SimUnit;
  goalValue: number | null;
  goalDirection: SimGoalDirection;
  variables: SimVariable[];
}

export interface SimPreset {
  id: string;
  name: string;
  tagline: string;
  data: SimCaseData;
}

export interface VerdictDraftsSnapshot {
  bayes?: BayesCaseData;
  weights?: WeightsCaseData;
  sim?: SimCaseData;
  doe?: DoeCaseData;
  activeTab?: NavTab;
}

export type DoeMode = 'two_tweaks' | 'one_tweak';
export type DoeTotalTrials = 8 | 12 | 16;

export interface DoeTrial {
  /** 1-based day/trial index */
  index: number;
  aOn: boolean;
  bOn: boolean;
  score: number | null;
}

export interface DoeCaseData {
  title: string;
  mode: DoeMode;
  tweakA: string;
  tweakB: string;
  metricName: string;
  metricUnit: string;
  higherIsBetter: boolean;
  totalTrials: DoeTotalTrials;
  seed: number;
  trials: DoeTrial[];
}

export interface DoePreset {
  id: string;
  name: string;
  tagline: string;
  data: DoeCaseData;
}

export type CaseOutcome = 'open' | 'held_up' | 'missed';

export interface BaseCaseRecord {
  id: string;
  module: ModuleId;
  title: string;
  /** Concise numeric summary, e.g. "50% -> 24%" or "FREE TIME 44%" */
  headlineResult: string;
  /** Short verdict badge or note */
  verdictSummary: string;
  createdAt: string;
  updatedAt: string;
  /** Optional 1-tap retrospective outcome stamp */
  outcome?: CaseOutcome;
  /** Optional 1-line lesson learned once stamped */
  lesson?: string;
}

export interface BayesCaseRecord extends BaseCaseRecord {
  module: 'bayes';
  payload: BayesCaseData;
}

export interface WeightsCaseRecord extends BaseCaseRecord {
  module: 'weights';
  payload: WeightsCaseData;
}

export interface SimCaseRecord extends BaseCaseRecord {
  module: 'sim';
  payload: SimCaseData;
}

export interface DoeCaseRecord extends BaseCaseRecord {
  module: 'doe';
  payload: DoeCaseData;
}

export type CaseRecord =
  | BayesCaseRecord
  | WeightsCaseRecord
  | SimCaseRecord
  | DoeCaseRecord;
