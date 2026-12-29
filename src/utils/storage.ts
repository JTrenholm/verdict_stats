import type {
  BayesCaseData,
  BayesEvidence,
  CaseOutcome,
  CaseRecord,
  DoeCaseData,
  DoeMode,
  DoeTrial,
  ModuleId,
  NavTab,
  SimCaseData,
  SimGoalDirection,
  SimMode,
  SimUnit,
  SimVariable,
  VerdictDraftsSnapshot,
  WeightsCaseData,
  WeightsItem,
  WeightsOption,
} from '../types';
import {
  EVIDENCE_PROB_MAX,
  EVIDENCE_PROB_MIN,
  PRIOR_MAX,
  PRIOR_MIN,
  THRESHOLD_MAX,
  THRESHOLD_MIN,
  clamp,
} from './bayesMath';
import { clampOptionRating, clampStep } from './weightsMath';
import { generateFairSchedule, sanitizeTotalTrials } from './doeMath';

export const STORAGE_KEY = 'verdict_cases_v1';
export const LEGACY_STORAGE_KEY = 'axiom_cases_v1';
export const DRAFTS_STORAGE_KEY = 'verdict_drafts_v1';

const VALID_OUTCOMES: ReadonlySet<string> = new Set<CaseOutcome>([
  'open',
  'held_up',
  'missed',
]);

const VALID_MODULES: ReadonlySet<string> = new Set<ModuleId>([
  'bayes',
  'weights',
  'sim',
  'doe',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitizeBayesEvidence(raw: unknown, fallbackIndex: number): BayesEvidence | null {
  if (!isRecord(raw)) return null;
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id : `ev_${fallbackIndex}`;
  const label = typeof raw.label === 'string' ? raw.label : '';
  const pGivenTrue =
    typeof raw.pGivenTrue === 'number'
      ? clamp(raw.pGivenTrue, EVIDENCE_PROB_MIN, EVIDENCE_PROB_MAX)
      : 0.5;
  const pGivenFalse =
    typeof raw.pGivenFalse === 'number'
      ? clamp(raw.pGivenFalse, EVIDENCE_PROB_MIN, EVIDENCE_PROB_MAX)
      : 0.5;
  const muted = Boolean(raw.muted);

  return { id, label, pGivenTrue, pGivenFalse, muted };
}

function sanitizeBayesPayload(raw: unknown): BayesCaseData | null {
  if (!isRecord(raw)) return null;
  const hypothesis = typeof raw.hypothesis === 'string' ? raw.hypothesis : '';
  const prior =
    typeof raw.prior === 'number' ? clamp(raw.prior, PRIOR_MIN, PRIOR_MAX) : 0.5;
  const threshold =
    typeof raw.threshold === 'number'
      ? clamp(raw.threshold, THRESHOLD_MIN, THRESHOLD_MAX)
      : 0.7;

  const rawEvidence = Array.isArray(raw.evidence) ? raw.evidence : [];
  const evidence: BayesEvidence[] = [];
  rawEvidence.forEach((item, idx) => {
    const clean = sanitizeBayesEvidence(item, idx + 1);
    if (clean) evidence.push(clean);
  });

  return {
    hypothesis,
    prior,
    threshold,
    evidence,
  };
}

function sanitizeWeightsPayload(raw: unknown): WeightsCaseData | null {
  if (!isRecord(raw)) return null;
  const title = typeof raw.title === 'string' ? raw.title : '';
  const rawItems = Array.isArray(raw.items) ? raw.items : [];
  const items: WeightsItem[] = [];

  rawItems.forEach((entry, idx) => {
    if (!isRecord(entry)) return;
    const id =
      typeof entry.id === 'string' && entry.id.trim()
        ? entry.id.trim()
        : `item_${idx + 1}`;
    const label = typeof entry.label === 'string' ? entry.label : `Option ${idx + 1}`;
    items.push({ id, label });
  });

  if (items.length < 3) return null;

  const comparisons: Record<string, number> = {};
  if (isRecord(raw.comparisons)) {
    for (const [key, val] of Object.entries(raw.comparisons)) {
      if (typeof val === 'number' && Number.isFinite(val)) {
        comparisons[key] = clampStep(val);
      }
    }
  }

  const cleanItems = items.slice(0, 6);

  const compareEnabled =
    typeof raw.compareEnabled === 'boolean' ? raw.compareEnabled : undefined;

  let options: WeightsOption[] | undefined;
  if (Array.isArray(raw.options)) {
    const parsedOptions: WeightsOption[] = [];
    raw.options.slice(0, 4).forEach((entry, idx) => {
      if (!isRecord(entry)) return;
      const id =
        typeof entry.id === 'string' && entry.id.trim()
          ? entry.id.trim()
          : `opt_${idx + 1}`;
      const label =
        typeof entry.label === 'string'
          ? entry.label
          : `Choice ${String.fromCharCode(65 + idx)}`;
      const ratings: Record<string, number> = {};
      if (isRecord(entry.ratings)) {
        for (const [itemId, val] of Object.entries(entry.ratings)) {
          ratings[itemId] = clampOptionRating(val);
        }
      }
      parsedOptions.push({ id, label, ratings });
    });
    if (parsedOptions.length >= 2) {
      options = parsedOptions;
    }
  }

  return {
    title,
    items: cleanItems,
    comparisons,
    ...(compareEnabled !== undefined ? { compareEnabled } : {}),
    ...(options ? { options } : {}),
  };
}

const VALID_SIM_MODES: ReadonlySet<string> = new Set<SimMode>([
  'sum',
  'net',
  'multiply',
  'ratio',
]);

const VALID_SIM_UNITS: ReadonlySet<string> = new Set<SimUnit>([
  '$',
  'hrs',
  '$/hr',
  '%',
  '',
]);

function sanitizeSimVariable(
  raw: unknown,
  fallbackIndex: number
): SimVariable | null {
  if (!isRecord(raw)) return null;
  const id =
    typeof raw.id === 'string' && raw.id.trim()
      ? raw.id.trim()
      : `var_${fallbackIndex}`;
  const label = typeof raw.label === 'string' ? raw.label : '';

  const rawLow =
    typeof raw.low === 'number' && Number.isFinite(raw.low) ? raw.low : null;
  const rawLikely =
    typeof raw.likely === 'number' && Number.isFinite(raw.likely)
      ? raw.likely
      : null;
  const rawHigh =
    typeof raw.high === 'number' && Number.isFinite(raw.high) ? raw.high : null;

  let low = rawLow;
  let likely = rawLikely;
  let high = rawHigh;

  if (low !== null && high !== null) {
    const minVal = Math.min(low, high);
    const maxVal = Math.max(low, high);
    low = minVal;
    high = maxVal;
    if (likely !== null) {
      likely = Math.min(maxVal, Math.max(minVal, likely));
    }
  }

  const variable: SimVariable = {
    id,
    label,
    low,
    likely,
    high,
    locked: Boolean(raw.locked),
  };

  if (raw.sign === '+' || raw.sign === '-') {
    variable.sign = raw.sign;
  }
  if (raw.role === 'top' || raw.role === 'bottom') {
    variable.role = raw.role;
  }

  return variable;
}

function sanitizeSimPayload(raw: unknown): SimCaseData | null {
  if (!isRecord(raw)) return null;
  const title = typeof raw.title === 'string' ? raw.title : '';
  const mode: SimMode =
    typeof raw.mode === 'string' && VALID_SIM_MODES.has(raw.mode)
      ? (raw.mode as SimMode)
      : 'sum';
  const unit: SimUnit =
    typeof raw.unit === 'string' && VALID_SIM_UNITS.has(raw.unit)
      ? (raw.unit as SimUnit)
      : '';
  const goalDirection: SimGoalDirection =
    raw.goalDirection === 'under' || raw.goalDirection === 'over'
      ? raw.goalDirection
      : mode === 'sum'
      ? 'under'
      : 'over';
  const goalValue =
    raw.goalValue === null
      ? null
      : typeof raw.goalValue === 'number' && Number.isFinite(raw.goalValue)
      ? raw.goalValue
      : null;

  const rawVariables = Array.isArray(raw.variables) ? raw.variables : [];
  const variables: SimVariable[] = [];
  rawVariables.forEach((entry, idx) => {
    const clean = sanitizeSimVariable(entry, idx + 1);
    if (clean) variables.push(clean);
  });

  if (variables.length < 2) return null;

  return {
    title,
    mode,
    unit,
    goalValue,
    goalDirection,
    variables: variables.slice(0, 7),
  };
}

function sanitizeDoePayload(raw: unknown): DoeCaseData | null {
  if (!isRecord(raw)) return null;
  const title = typeof raw.title === 'string' ? raw.title : '';
  const mode: DoeMode = raw.mode === 'one_tweak' ? 'one_tweak' : 'two_tweaks';
  const tweakA = typeof raw.tweakA === 'string' ? raw.tweakA : 'Tweak A';
  const tweakB = typeof raw.tweakB === 'string' ? raw.tweakB : 'Tweak B';
  const metricName =
    typeof raw.metricName === 'string' ? raw.metricName : 'Daily Score';
  const metricUnit = typeof raw.metricUnit === 'string' ? raw.metricUnit : '';
  const higherIsBetter = raw.higherIsBetter !== false;
  const totalTrials = sanitizeTotalTrials(raw.totalTrials);
  const seed =
    typeof raw.seed === 'number' && Number.isFinite(raw.seed) ? raw.seed : 101;

  const rawTrials = Array.isArray(raw.trials) ? raw.trials : [];
  const trials: DoeTrial[] = [];
  rawTrials.slice(0, totalTrials).forEach((entry, idx) => {
    if (!isRecord(entry)) return;
    const score =
      typeof entry.score === 'number' && Number.isFinite(entry.score)
        ? entry.score
        : null;
    trials.push({
      index: idx + 1,
      aOn: Boolean(entry.aOn),
      bOn: mode === 'two_tweaks' ? Boolean(entry.bOn) : false,
      score,
    });
  });

  const finalTrials =
    trials.length === totalTrials
      ? trials
      : generateFairSchedule(mode, totalTrials, seed);

  return {
    title,
    mode,
    tweakA,
    tweakB,
    metricName,
    metricUnit,
    higherIsBetter,
    totalTrials,
    seed,
    trials: finalTrials,
  };
}

export function validateCaseRecord(raw: unknown): CaseRecord | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== 'string' || !raw.id.trim()) return null;
  if (typeof raw.module !== 'string' || !VALID_MODULES.has(raw.module)) return null;

  const module = raw.module as ModuleId;
  const title = typeof raw.title === 'string' ? raw.title : 'Untitled Case';
  const headlineResult =
    typeof raw.headlineResult === 'string' ? raw.headlineResult : '';
  const verdictSummary =
    typeof raw.verdictSummary === 'string' ? raw.verdictSummary : '';
  const nowIso = new Date().toISOString();
  const createdAt =
    typeof raw.createdAt === 'string' && !Number.isNaN(Date.parse(raw.createdAt))
      ? raw.createdAt
      : nowIso;
  const updatedAt =
    typeof raw.updatedAt === 'string' && !Number.isNaN(Date.parse(raw.updatedAt))
      ? raw.updatedAt
      : createdAt;
  const outcome: CaseOutcome =
    typeof raw.outcome === 'string' && VALID_OUTCOMES.has(raw.outcome)
      ? (raw.outcome as CaseOutcome)
      : 'open';
  const lesson =
    typeof raw.lesson === 'string' && raw.lesson.length > 0
      ? raw.lesson.slice(0, 240)
      : undefined;

  const outcomeFields = {
    outcome,
    ...(lesson !== undefined ? { lesson } : {}),
  };

  if (module === 'bayes') {
    const payload = sanitizeBayesPayload(raw.payload);
    if (!payload) return null;
    return {
      id: raw.id.trim(),
      module: 'bayes',
      title,
      headlineResult,
      verdictSummary,
      createdAt,
      updatedAt,
      ...outcomeFields,
      payload,
    };
  }

  if (module === 'weights') {
    const payload = sanitizeWeightsPayload(raw.payload);
    if (!payload) return null;
    return {
      id: raw.id.trim(),
      module: 'weights',
      title,
      headlineResult,
      verdictSummary,
      createdAt,
      updatedAt,
      ...outcomeFields,
      payload,
    };
  }

  if (module === 'sim') {
    const payload = sanitizeSimPayload(raw.payload);
    if (!payload) return null;
    return {
      id: raw.id.trim(),
      module: 'sim',
      title,
      headlineResult,
      verdictSummary,
      createdAt,
      updatedAt,
      ...outcomeFields,
      payload,
    };
  }

  if (module === 'doe') {
    const payload = sanitizeDoePayload(raw.payload);
    if (!payload) return null;
    return {
      id: raw.id.trim(),
      module: 'doe',
      title,
      headlineResult,
      verdictSummary,
      createdAt,
      updatedAt,
      ...outcomeFields,
      payload,
    };
  }

  return null;
}

function sortCasesNewestFirst(cases: CaseRecord[]): CaseRecord[] {
  return [...cases].sort(
    (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)
  );
}

export function mergeCasesById(
  existing: CaseRecord[],
  incoming: CaseRecord[]
): CaseRecord[] {
  const map = new Map<string, CaseRecord>();
  for (const item of existing) {
    map.set(item.id, item);
  }
  for (const item of incoming) {
    const prev = map.get(item.id);
    if (!prev || Date.parse(item.updatedAt) >= Date.parse(prev.updatedAt)) {
      map.set(item.id, item);
    }
  }
  return sortCasesNewestFirst(Array.from(map.values()));
}

export interface ImportParseResult {
  ok: boolean;
  validCases: CaseRecord[];
  skippedCount: number;
  error?: string;
}

export function parseAndValidateCasesJson(jsonText: string): ImportParseResult {
  if (!jsonText.trim()) {
    return {
      ok: false,
      validCases: [],
      skippedCount: 0,
      error: 'Backup file is empty.',
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return {
      ok: false,
      validCases: [],
      skippedCount: 0,
      error: 'Invalid JSON syntax. Select a VERDICT backup file.',
    };
  }

  const rawList = Array.isArray(parsed)
    ? parsed
    : isRecord(parsed) && Array.isArray(parsed.cases)
    ? parsed.cases
    : null;

  if (!rawList) {
    return {
      ok: false,
      validCases: [],
      skippedCount: 0,
      error: 'Expected a JSON array of cases or a backup object with a "cases" array.',
    };
  }

  const validCases: CaseRecord[] = [];
  let skippedCount = 0;

  for (const entry of rawList) {
    const validated = validateCaseRecord(entry);
    if (validated) {
      validCases.push(validated);
    } else {
      skippedCount += 1;
    }
  }

  if (validCases.length === 0 && rawList.length > 0) {
    return {
      ok: false,
      validCases: [],
      skippedCount,
      error: 'No valid case records found in file.',
    };
  }

  return {
    ok: true,
    validCases,
    skippedCount,
  };
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function loadCasesFromStorage(storage: StorageLike | null): CaseRecord[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (raw !== null) {
      const parsed = parseAndValidateCasesJson(raw);
      return parsed.ok ? sortCasesNewestFirst(parsed.validCases) : [];
    }

    // Automatic safe migration from legacy 'axiom_cases_v1' key
    const legacyRaw = storage.getItem(LEGACY_STORAGE_KEY);
    if (legacyRaw !== null) {
      const parsed = parseAndValidateCasesJson(legacyRaw);
      const migrated = parsed.ok ? sortCasesNewestFirst(parsed.validCases) : [];
      try {
        storage.setItem(STORAGE_KEY, JSON.stringify(migrated));
      } catch {
        // Ignore quota errors gracefully
      }
      return migrated;
    }

    return [];
  } catch {
    return [];
  }
}

export function loadCases(): CaseRecord[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  return loadCasesFromStorage(window.localStorage);
}

function persistCases(cases: CaseRecord[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cases));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function saveCase(record: CaseRecord): CaseRecord[] {
  const existing = loadCases();
  const next = mergeCasesById(existing, [record]);
  persistCases(next);
  return next;
}

export function updateCaseOutcome(
  id: string,
  outcome: CaseOutcome,
  lesson?: string
): CaseRecord[] {
  const existing = loadCases();
  const next = existing.map((item) => {
    if (item.id !== id) return item;
    const cleanLesson =
      lesson !== undefined ? lesson.trim().slice(0, 240) : item.lesson;
    const updated: CaseRecord = {
      ...item,
      outcome,
      ...(cleanLesson ? { lesson: cleanLesson } : {}),
    };
    if (!cleanLesson && 'lesson' in updated) {
      delete updated.lesson;
    }
    return updated;
  });
  persistCases(next);
  return next;
}

export function deleteCase(id: string): CaseRecord[] {
  const existing = loadCases();
  const next = existing.filter((c) => c.id !== id);
  persistCases(next);
  return next;
}

export interface ModuleCalibrationBreakdown {
  module: ModuleId;
  heldUp: number;
  resolved: number;
}

export interface CalibrationStats {
  total: number;
  open: number;
  heldUp: number;
  missed: number;
  resolvedCount: number;
  hitRate: number;
  perModule: ModuleCalibrationBreakdown[];
}

const MODULE_ORDER: ModuleId[] = ['bayes', 'weights', 'sim', 'doe'];

export function computeCalibrationStats(cases: CaseRecord[]): CalibrationStats {
  let open = 0;
  let heldUp = 0;
  let missed = 0;
  const byMod: Record<ModuleId, { heldUp: number; resolved: number }> = {
    bayes: { heldUp: 0, resolved: 0 },
    weights: { heldUp: 0, resolved: 0 },
    sim: { heldUp: 0, resolved: 0 },
    doe: { heldUp: 0, resolved: 0 },
  };

  for (const c of cases) {
    const out = c.outcome ?? 'open';
    if (out === 'held_up') {
      heldUp += 1;
      byMod[c.module].heldUp += 1;
      byMod[c.module].resolved += 1;
    } else if (out === 'missed') {
      missed += 1;
      byMod[c.module].resolved += 1;
    } else {
      open += 1;
    }
  }

  const resolvedCount = heldUp + missed;
  const hitRate =
    resolvedCount > 0 ? Math.round((heldUp / resolvedCount) * 100) : 0;

  const perModule: ModuleCalibrationBreakdown[] = MODULE_ORDER.filter(
    (m) => byMod[m].resolved > 0
  ).map((m) => ({
    module: m,
    heldUp: byMod[m].heldUp,
    resolved: byMod[m].resolved,
  }));

  return {
    total: cases.length,
    open,
    heldUp,
    missed,
    resolvedCount,
    hitRate,
    perModule,
  };
}

export function formatBackupFilename(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `verdict-backup-${year}-${month}-${day}.json`;
}

export function serializeCasesBackup(cases: CaseRecord[]): string {
  return JSON.stringify(
    {
      schema: STORAGE_KEY,
      exportedAt: new Date().toISOString(),
      cases,
    },
    null,
    2
  );
}

export function exportCasesJsonFile(cases: CaseRecord[]): string {
  const filename = formatBackupFilename();
  const content = serializeCasesBackup(cases);
  const blob = new Blob([content], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
  return filename;
}

export interface ImportExecutionResult {
  ok: boolean;
  cases: CaseRecord[];
  importedCount: number;
  skippedCount: number;
  error?: string;
}

export function importCasesFromJsonText(jsonText: string): ImportExecutionResult {
  const parsed = parseAndValidateCasesJson(jsonText);
  if (!parsed.ok) {
    return {
      ok: false,
      cases: loadCases(),
      importedCount: 0,
      skippedCount: parsed.skippedCount,
      error: parsed.error,
    };
  }

  const existing = loadCases();
  const merged = mergeCasesById(existing, parsed.validCases);
  persistCases(merged);

  return {
    ok: true,
    cases: merged,
    importedCount: parsed.validCases.length,
    skippedCount: parsed.skippedCount,
  };
}

const VALID_NAV_TABS: ReadonlySet<string> = new Set<NavTab>([
  'bayes',
  'weights',
  'sim',
  'doe',
  'cases',
]);

export function loadDraftsFromStorage(
  storage: StorageLike | null
): VerdictDraftsSnapshot {
  if (!storage) return {};
  try {
    const raw = storage.getItem(DRAFTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return {};

    const result: VerdictDraftsSnapshot = {};
    const bayes = sanitizeBayesPayload(parsed.bayes);
    if (bayes) result.bayes = bayes;

    const weights = sanitizeWeightsPayload(parsed.weights);
    if (weights) result.weights = weights;

    const sim = sanitizeSimPayload(parsed.sim);
    if (sim) result.sim = sim;

    const doe = sanitizeDoePayload(parsed.doe);
    if (doe) result.doe = doe;

    if (typeof parsed.activeTab === 'string' && VALID_NAV_TABS.has(parsed.activeTab)) {
      result.activeTab = parsed.activeTab as NavTab;
    }

    return result;
  } catch {
    return {};
  }
}

export function loadDrafts(): VerdictDraftsSnapshot {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  return loadDraftsFromStorage(window.localStorage);
}

export function saveDraftsToStorage(
  storage: StorageLike | null,
  drafts: VerdictDraftsSnapshot
): void {
  if (!storage) return;
  try {
    storage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(drafts));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function saveDrafts(drafts: VerdictDraftsSnapshot): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  saveDraftsToStorage(window.localStorage, drafts);
}
