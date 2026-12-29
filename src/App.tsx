import React, { useEffect, useRef, useState } from 'react';
import type {
  BayesCaseData,
  BayesCaseRecord,
  CaseOutcome,
  CaseRecord,
  DoeCaseData,
  DoeCaseRecord,
  ModuleId,
  NavTab,
  SimCaseData,
  SimCaseRecord,
  VerdictDraftsSnapshot,
  WeightsCaseData,
  WeightsCaseRecord,
} from './types';
import {
  BAYES_PRESETS,
  cloneBayesData,
  createBlankBayesData,
  getDefaultBayesData,
} from './data/bayesPresets';
import {
  WEIGHTS_PRESETS,
  cloneWeightsData,
  createBlankWeightsData,
  getDefaultWeightsData,
} from './data/weightsPresets';
import {
  SIM_PRESETS,
  cloneSimData,
  createBlankSimData,
  getDefaultSimData,
} from './data/simPresets';
import {
  DOE_PRESETS,
  cloneDoeData,
  createBlankDoeData,
  getDefaultDoeData,
} from './data/doePresets';
import type { BayesAuditResult } from './utils/bayesMath';
import {
  createDefaultOptions,
  type WeightsAuditResult,
} from './utils/weightsMath';
import { formatSimValue, type SimAuditResult } from './utils/simMath';
import type { DoeAnalysisResult } from './utils/doeMath';
import {
  deleteCase,
  loadCases,
  loadDrafts,
  saveCase,
  saveDrafts,
  updateCaseOutcome,
} from './utils/storage';
import { installScrollStopGuard } from './utils/scrollGuard';
import BottomNav from './components/BottomNav';
import BayesWorkbench from './components/BayesWorkbench';
import WeightsWorkbench from './components/WeightsWorkbench';
import SimWorkbench from './components/SimWorkbench';
import DoeWorkbench from './components/DoeWorkbench';
import CasesArchive from './components/CasesArchive';
import FastCallDrawer from './components/FastCallDrawer';

export default function App() {
  const initialDraftsRef = useRef<VerdictDraftsSnapshot | null | undefined>(
    undefined
  );
  if (initialDraftsRef.current === undefined) {
    initialDraftsRef.current = loadDrafts();
  }
  const initialDrafts = initialDraftsRef.current;

  const [activeTab, setActiveTab] = useState<NavTab>(
    () => initialDrafts?.activeTab ?? 'bayes'
  );
  const [fastCallOpen, setFastCallOpen] = useState(false);

  // BAYES state
  const [bayesData, setBayesData] = useState<BayesCaseData>(
    () => initialDrafts?.bayes ?? getDefaultBayesData()
  );
  const [activeBayesPresetId, setActiveBayesPresetId] = useState<string | null>(
    () => (initialDrafts?.bayes ? null : BAYES_PRESETS[0].id)
  );
  const [activeBayesCaseId, setActiveBayesCaseId] = useState<string | null>(
    null
  );
  const [bayesNewFocusTrigger, setBayesNewFocusTrigger] = useState(0);

  // WEIGHTS state
  const [weightsData, setWeightsData] = useState<WeightsCaseData>(
    () => initialDrafts?.weights ?? getDefaultWeightsData()
  );
  const [activeWeightsPresetId, setActiveWeightsPresetId] = useState<
    string | null
  >(() => (initialDrafts?.weights ? null : WEIGHTS_PRESETS[0].id));
  const [activeWeightsCaseId, setActiveWeightsCaseId] = useState<string | null>(
    null
  );
  const [weightsNewFocusTrigger, setWeightsNewFocusTrigger] = useState(0);

  // SIM state
  const [simData, setSimData] = useState<SimCaseData>(
    () => initialDrafts?.sim ?? getDefaultSimData()
  );
  const [activeSimPresetId, setActiveSimPresetId] = useState<string | null>(
    () => (initialDrafts?.sim ? null : SIM_PRESETS[0].id)
  );
  const [activeSimCaseId, setActiveSimCaseId] = useState<string | null>(null);
  const [simNewFocusTrigger, setSimNewFocusTrigger] = useState(0);

  // DOE state
  const [doeData, setDoeData] = useState<DoeCaseData>(
    () => initialDrafts?.doe ?? getDefaultDoeData()
  );
  const [activeDoePresetId, setActiveDoePresetId] = useState<string | null>(
    () => (initialDrafts?.doe ? null : DOE_PRESETS[0].id)
  );
  const [activeDoeCaseId, setActiveDoeCaseId] = useState<string | null>(null);
  const [doeNewFocusTrigger, setDoeNewFocusTrigger] = useState(0);

  // Shared persistent CASES archive
  const [cases, setCases] = useState<CaseRecord[]>(() => loadCases());

  // Keep latest drafts in a ref for instant flush on pagehide
  const latestDraftsRef = useRef<VerdictDraftsSnapshot>({
    activeTab,
    bayes: bayesData,
    weights: weightsData,
    sim: simData,
    doe: doeData,
  });

  useEffect(() => {
    const snapshot: VerdictDraftsSnapshot = {
      activeTab,
      bayes: bayesData,
      weights: weightsData,
      sim: simData,
      doe: doeData,
    };
    latestDraftsRef.current = snapshot;

    const timer = window.setTimeout(() => {
      saveDrafts(snapshot);
    }, 200);

    return () => {
      window.clearTimeout(timer);
    };
  }, [activeTab, bayesData, weightsData, simData, doeData]);

  useEffect(() => {
    const flushDrafts = () => {
      saveDrafts(latestDraftsRef.current);
    };
    window.addEventListener('pagehide', flushDrafts);
    const uninstallScrollGuard = installScrollStopGuard();
    return () => {
      window.removeEventListener('pagehide', flushDrafts);
      uninstallScrollGuard();
    };
  }, []);

  const handleSelectBayesPreset = (presetId: string, nextData: BayesCaseData) => {
    setBayesData(nextData);
    setActiveBayesPresetId(presetId);
    setActiveBayesCaseId(null);
  };

  const handleNewBayes = () => {
    setBayesData(createBlankBayesData());
    setActiveBayesPresetId(null);
    setActiveBayesCaseId(null);
    setBayesNewFocusTrigger((prev) => prev + 1);
  };

  const handleSaveBayesCase = (audit: BayesAuditResult) => {
    const now = new Date().toISOString();
    const priorPct = Math.round(audit.prior * 100);
    const finalPct = Math.round(audit.finalProb * 100);
    const thresholdPct = Math.round(audit.threshold * 100);
    const existingRecord = activeBayesCaseId
      ? cases.find((c) => c.id === activeBayesCaseId)
      : undefined;

    const recordId =
      existingRecord?.id ??
      `case-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    const record: BayesCaseRecord = {
      id: recordId,
      module: 'bayes',
      title: bayesData.hypothesis.trim() || 'Untitled hunch audit',
      headlineResult: `${priorPct}% -> ${finalPct}%`,
      verdictSummary: audit.isAboveThreshold
        ? `ABOVE ${thresholdPct}% ACT LINE · ${audit.activeCount} ACTIVE`
        : `BELOW ${thresholdPct}% ACT LINE · ${audit.activeCount} ACTIVE`,
      createdAt: existingRecord?.createdAt ?? now,
      updatedAt: now,
      outcome: existingRecord?.outcome ?? 'open',
      ...(existingRecord?.lesson ? { lesson: existingRecord.lesson } : {}),
      payload: cloneBayesData(bayesData),
    };

    const updated = saveCase(record);
    setCases(updated);
    setActiveBayesCaseId(record.id);
  };

  const handleSelectWeightsPreset = (
    presetId: string,
    nextData: WeightsCaseData
  ) => {
    setWeightsData(nextData);
    setActiveWeightsPresetId(presetId);
    setActiveWeightsCaseId(null);
  };

  const handleNewWeights = (enableCompare = false) => {
    setWeightsData(createBlankWeightsData(enableCompare));
    setActiveWeightsPresetId(null);
    setActiveWeightsCaseId(null);
    setWeightsNewFocusTrigger((prev) => prev + 1);
  };

  const handleSaveWeightsCase = (audit: WeightsAuditResult) => {
    const now = new Date().toISOString();
    const leader = audit.ranked[0];
    const existingRecord = activeWeightsCaseId
      ? cases.find((c) => c.id === activeWeightsCaseId)
      : undefined;

    const recordId =
      existingRecord?.id ??
      `weights-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    const statusTag =
      audit.logicStatus === 'solid'
        ? 'SOLID'
        : audit.logicStatus === 'drift'
        ? 'SLIGHT CLASH'
        : 'CLASH';

    const winnerOpt = audit.optionsScore?.winner;
    const headlineResult = winnerOpt
      ? `${winnerOpt.label.toUpperCase()} ${Math.round(winnerOpt.totalScore)}/100`
      : `${leader.label.toUpperCase()} ${leader.pct}%`;
    const verdictSummary = winnerOpt
      ? `#1 ${leader.label.toUpperCase()} (${leader.pct}%) · ${statusTag}`
      : `${statusTag} · ${
          audit.flipMargin?.leadBadgeLabel ?? `${audit.itemCount} ITEMS`
        }`;

    const record: WeightsCaseRecord = {
      id: recordId,
      module: 'weights',
      title: weightsData.title.trim() || 'Untitled priority trade-off',
      headlineResult,
      verdictSummary,
      createdAt: existingRecord?.createdAt ?? now,
      updatedAt: now,
      outcome: existingRecord?.outcome ?? 'open',
      ...(existingRecord?.lesson ? { lesson: existingRecord.lesson } : {}),
      payload: cloneWeightsData(weightsData),
    };

    const updated = saveCase(record);
    setCases(updated);
    setActiveWeightsCaseId(record.id);
  };

  const handleSelectSimPreset = (presetId: string, nextData: SimCaseData) => {
    setSimData(nextData);
    setActiveSimPresetId(presetId);
    setActiveSimCaseId(null);
  };

  const handleNewSim = () => {
    setSimData(createBlankSimData());
    setActiveSimPresetId(null);
    setActiveSimCaseId(null);
    setSimNewFocusTrigger((prev) => prev + 1);
  };

  const handleSaveSimCase = (audit: SimAuditResult) => {
    const now = new Date().toISOString();
    const existingRecord = activeSimCaseId
      ? cases.find((c) => c.id === activeSimCaseId)
      : undefined;

    const recordId =
      existingRecord?.id ??
      `sim-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    const record: SimCaseRecord = {
      id: recordId,
      module: 'sim',
      title: simData.title.trim() || 'Untitled reality stress-test',
      headlineResult: audit.isReady
        ? `${Math.round(audit.hitRate)}% CHANCE`
        : 'DRAFT · NEEDS FACTORS',
      verdictSummary: audit.isReady
        ? `MIDDLE ${formatSimValue(audit.p50, audit.unit)} · ${
            audit.hitBadgeLabel
          }`
        : `${audit.readyCount}/2 FACTORS ENTERED`,
      createdAt: existingRecord?.createdAt ?? now,
      updatedAt: now,
      outcome: existingRecord?.outcome ?? 'open',
      ...(existingRecord?.lesson ? { lesson: existingRecord.lesson } : {}),
      payload: cloneSimData(simData),
    };

    const updated = saveCase(record);
    setCases(updated);
    setActiveSimCaseId(record.id);
  };

  const handleSelectDoePreset = (presetId: string, nextData: DoeCaseData) => {
    setDoeData(nextData);
    setActiveDoePresetId(presetId);
    setActiveDoeCaseId(null);
  };

  const handleNewDoe = () => {
    setDoeData(createBlankDoeData(Math.floor(Date.now() % 100000)));
    setActiveDoePresetId(null);
    setActiveDoeCaseId(null);
    setDoeNewFocusTrigger((prev) => prev + 1);
  };

  const handleSaveDoeCase = (analysis: DoeAnalysisResult) => {
    const now = new Date().toISOString();
    const existingRecord = activeDoeCaseId
      ? cases.find((c) => c.id === activeDoeCaseId)
      : undefined;

    const recordId =
      existingRecord?.id ??
      `doe-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    const headlineResult =
      analysis.completedCount === 0
        ? `0/${analysis.totalTrials} DAYS`
        : `${analysis.bestComboLabel} (${analysis.completedCount}/${analysis.totalTrials}D)`;

    const record: DoeCaseRecord = {
      id: recordId,
      module: 'doe',
      title: doeData.title.trim() || 'Untitled self-experiment',
      headlineResult,
      verdictSummary: `${analysis.statusBadge} · ${analysis.luckConfidenceLabel}`,
      createdAt: existingRecord?.createdAt ?? now,
      updatedAt: now,
      outcome: existingRecord?.outcome ?? 'open',
      ...(existingRecord?.lesson ? { lesson: existingRecord.lesson } : {}),
      payload: cloneDoeData(doeData),
    };

    const updated = saveCase(record);
    setCases(updated);
    setActiveDoeCaseId(record.id);
  };

  const handleLoadCase = (record: CaseRecord) => {
    if (record.module === 'bayes') {
      setBayesData(cloneBayesData(record.payload));
      setActiveBayesCaseId(record.id);
      setActiveBayesPresetId(null);
      setActiveTab('bayes');
      window.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }
    if (record.module === 'weights') {
      setWeightsData(cloneWeightsData(record.payload));
      setActiveWeightsCaseId(record.id);
      setActiveWeightsPresetId(null);
      setActiveTab('weights');
      window.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }
    if (record.module === 'sim') {
      setSimData(cloneSimData(record.payload));
      setActiveSimCaseId(record.id);
      setActiveSimPresetId(null);
      setActiveTab('sim');
      window.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }
    if (record.module === 'doe') {
      setDoeData(cloneDoeData(record.payload));
      setActiveDoeCaseId(record.id);
      setActiveDoePresetId(null);
      setActiveTab('doe');
      window.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }
  };

  const handleDeleteCase = (id: string) => {
    const updated = deleteCase(id);
    setCases(updated);
    if (activeBayesCaseId === id) {
      setActiveBayesCaseId(null);
    }
    if (activeWeightsCaseId === id) {
      setActiveWeightsCaseId(null);
    }
    if (activeSimCaseId === id) {
      setActiveSimCaseId(null);
    }
    if (activeDoeCaseId === id) {
      setActiveDoeCaseId(null);
    }
  };

  const handleUpdateCaseOutcome = (
    id: string,
    outcome: CaseOutcome,
    lesson?: string
  ) => {
    const updated = updateCaseOutcome(id, outcome, lesson);
    setCases(updated);
  };

  const handleStartNewAudit = () => {
    handleNewBayes();
    setActiveTab('bayes');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleFastCallNavigate = (
    module: ModuleId,
    options?: { startBlank?: boolean; enableWeightsCompare?: boolean }
  ) => {
    const startBlank = options?.startBlank ?? true;
    if (startBlank) {
      if (module === 'bayes') {
        handleNewBayes();
      } else if (module === 'weights') {
        handleNewWeights(Boolean(options?.enableWeightsCompare));
      } else if (module === 'sim') {
        handleNewSim();
      } else if (module === 'doe') {
        handleNewDoe();
      }
    } else if (module === 'weights' && options?.enableWeightsCompare) {
      setWeightsData((prev) => ({
        ...prev,
        compareEnabled: true,
        options:
          prev.options && prev.options.length >= 2
            ? prev.options
            : createDefaultOptions(prev.items),
      }));
    }
    setActiveTab(module);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  return (
    <div className="min-h-[100dvh] bg-black text-white overflow-x-hidden">
      <div className="max-w-md mx-auto min-h-[100dvh] bg-black text-white md:border-x md:border-[#262626] relative">
        <main className="pb-28">
          {activeTab === 'bayes' && (
            <BayesWorkbench
              data={bayesData}
              activeCaseId={activeBayesCaseId}
              activePresetId={activeBayesPresetId}
              newFocusTrigger={bayesNewFocusTrigger}
              onChange={setBayesData}
              onSelectPreset={handleSelectBayesPreset}
              onNew={handleNewBayes}
              onSaveToCases={handleSaveBayesCase}
              onOpenFastCall={() => setFastCallOpen(true)}
            />
          )}

          {activeTab === 'weights' && (
            <WeightsWorkbench
              data={weightsData}
              activeCaseId={activeWeightsCaseId}
              activePresetId={activeWeightsPresetId}
              newFocusTrigger={weightsNewFocusTrigger}
              onChange={setWeightsData}
              onSelectPreset={handleSelectWeightsPreset}
              onNew={() => handleNewWeights(false)}
              onSaveToCases={handleSaveWeightsCase}
              onOpenFastCall={() => setFastCallOpen(true)}
            />
          )}

          {activeTab === 'sim' && (
            <SimWorkbench
              data={simData}
              activeCaseId={activeSimCaseId}
              activePresetId={activeSimPresetId}
              newFocusTrigger={simNewFocusTrigger}
              onChange={setSimData}
              onSelectPreset={handleSelectSimPreset}
              onNew={handleNewSim}
              onSaveToCases={handleSaveSimCase}
              onOpenFastCall={() => setFastCallOpen(true)}
            />
          )}

          {activeTab === 'doe' && (
            <DoeWorkbench
              data={doeData}
              activeCaseId={activeDoeCaseId}
              activePresetId={activeDoePresetId}
              newFocusTrigger={doeNewFocusTrigger}
              onChange={setDoeData}
              onSelectPreset={handleSelectDoePreset}
              onNew={handleNewDoe}
              onSaveToCases={handleSaveDoeCase}
              onOpenFastCall={() => setFastCallOpen(true)}
            />
          )}

          {activeTab === 'cases' && (
            <CasesArchive
              cases={cases}
              onLoadCase={handleLoadCase}
              onDeleteCase={handleDeleteCase}
              onUpdateOutcome={handleUpdateCaseOutcome}
              onCasesReplaced={(nextCases) => setCases(nextCases)}
              onStartNewAudit={handleStartNewAudit}
              onOpenFastCall={() => setFastCallOpen(true)}
            />
          )}
        </main>

        <BottomNav
          activeTab={activeTab}
          casesCount={cases.length}
          onSelectTab={(tab) => {
            setActiveTab(tab);
            window.scrollTo({ top: 0, behavior: 'auto' });
          }}
        />

        <FastCallDrawer
          open={fastCallOpen}
          onClose={() => setFastCallOpen(false)}
          onNavigateToModule={handleFastCallNavigate}
        />
      </div>
    </div>
  );
}
