import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FolderOpen,
  Smartphone,
  Trash2,
  Upload,
} from 'lucide-react';
import type { CaseOutcome, CaseRecord, ModuleId } from '../types';
import { formatBayesPlainTextBrief } from '../utils/bayesMath';
import { formatWeightsPlainTextBrief } from '../utils/weightsMath';
import { formatSimPlainTextBrief } from '../utils/simMath';
import { formatDoePlainTextBrief } from '../utils/doeMath';
import {
  computeCalibrationStats,
  exportCasesJsonFile,
  importCasesFromJsonText,
  STORAGE_KEY,
} from '../utils/storage';
import { usePWAInstall } from '../hooks/usePWAInstall';
import VerdictBrandButton from './VerdictBrandButton';
import ClearableInput from './ClearableInput';

type FilterOption = 'all' | ModuleId;

interface CasesArchiveProps {
  cases: CaseRecord[];
  onLoadCase: (record: CaseRecord) => void;
  onDeleteCase: (id: string) => void;
  onUpdateOutcome: (id: string, outcome: CaseOutcome, lesson?: string) => void;
  onCasesReplaced: (nextCases: CaseRecord[]) => void;
  onStartNewAudit: () => void;
  onOpenFastCall: () => void;
}

const FILTER_TABS: Array<{ id: FilterOption; label: string }> = [
  { id: 'all', label: 'ALL' },
  { id: 'bayes', label: 'BAYES' },
  { id: 'weights', label: 'WEIGHTS' },
  { id: 'sim', label: 'SIM' },
  { id: 'doe', label: 'DOE' },
];

const OUTCOME_OPTIONS: Array<{ id: CaseOutcome; label: string }> = [
  { id: 'open', label: 'OPEN' },
  { id: 'held_up', label: 'HELD UP' },
  { id: 'missed', label: 'MISSED' },
];

function formatCaseTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'UNKNOWN DATE';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function buildPlainTextBrief(record: CaseRecord): string {
  let body: string;
  if (record.module === 'bayes') {
    body = formatBayesPlainTextBrief(record.payload, record.updatedAt);
  } else if (record.module === 'weights') {
    body = formatWeightsPlainTextBrief(record.payload, record.updatedAt);
  } else if (record.module === 'sim') {
    body = formatSimPlainTextBrief(record.payload, record.updatedAt);
  } else {
    body = formatDoePlainTextBrief(record.payload, record.updatedAt);
  }

  const outcome = record.outcome ?? 'open';
  if (outcome !== 'open') {
    const outcomeLabel = outcome === 'held_up' ? 'HELD UP' : 'MISSED';
    const extra = ['', `OUTCOME: ${outcomeLabel}`];
    if (record.lesson?.trim()) {
      extra.push(`TAKEAWAY: ${record.lesson.trim()}`);
    }
    return `${body}\n${extra.join('\n')}`;
  }

  return body;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

function LessonInput({
  recordId,
  initialLesson,
  outcome,
  onSave,
}: {
  recordId: string;
  initialLesson: string;
  outcome: CaseOutcome;
  onSave: (id: string, outcome: CaseOutcome, lesson: string) => void;
}) {
  const [draft, setDraft] = useState(initialLesson);
  const timerRef = useRef<number | null>(null);

  React.useEffect(() => {
    setDraft(initialLesson);
  }, [initialLesson]);

  React.useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const commitValue = (rawValue: string) => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const trimmed = rawValue.trim();
    if (trimmed !== initialLesson.trim()) {
      onSave(recordId, outcome, trimmed);
    }
  };

  return (
    <div className="px-3.5 pb-3 pt-1">
      <ClearableInput
        value={draft}
        onChange={(val) => {
          setDraft(val);
          if (timerRef.current !== null) {
            window.clearTimeout(timerRef.current);
          }
          timerRef.current = window.setTimeout(() => {
            commitValue(val);
          }, 300);
        }}
        onBlur={(e) => commitValue(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            commitValue(e.currentTarget.value);
            e.currentTarget.blur();
          }
        }}
        placeholder="1-line takeaway (optional)..."
        ariaLabel="1-line takeaway for this case"
      />
    </div>
  );
}

export default function CasesArchive({
  cases,
  onLoadCase,
  onDeleteCase,
  onUpdateOutcome,
  onCasesReplaced,
  onStartNewAudit,
  onOpenFastCall,
}: CasesArchiveProps) {
  const [activeFilter, setActiveFilter] = useState<FilterOption>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [transferNotice, setTransferNotice] = useState<{
    kind: 'ok' | 'error';
    text: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { canInstall, isStandalone, isIOS, promptInstall } = usePWAInstall();

  const stats = useMemo(() => computeCalibrationStats(cases), [cases]);

  const filteredCases = useMemo(() => {
    if (activeFilter === 'all') return cases;
    return cases.filter((c) => c.module === activeFilter);
  }, [cases, activeFilter]);

  const handleCopyBrief = async (record: CaseRecord) => {
    const brief = buildPlainTextBrief(record);
    const copied = await copyTextToClipboard(brief);
    if (copied) {
      setCopiedId(record.id);
      window.setTimeout(() => {
        setCopiedId((current) => (current === record.id ? null : current));
      }, 1800);
    } else {
      setTransferNotice({
        kind: 'error',
        text: 'Clipboard access blocked by browser.',
      });
    }
  };

  const handleExport = () => {
    const filename = exportCasesJsonFile(cases);
    setTransferNotice({
      kind: 'ok',
      text: `Exported ${cases.length} case${cases.length === 1 ? '' : 's'} to ${filename}.`,
    });
  };

  const handleImportFileChange = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const result = importCasesFromJsonText(text);
      if (!result.ok) {
        setTransferNotice({
          kind: 'error',
          text: result.error ?? 'Failed to import JSON backup.',
        });
        return;
      }

      onCasesReplaced(result.cases);
      const skippedSuffix =
        result.skippedCount > 0 ? ` (${result.skippedCount} skipped)` : '';
      setTransferNotice({
        kind: 'ok',
        text: `Imported ${result.importedCount} case${
          result.importedCount === 1 ? '' : 's'
        }${skippedSuffix}. Archive now holds ${result.cases.length}.`,
      });
    } catch {
      setTransferNotice({
        kind: 'error',
        text: 'Unable to read the selected file.',
      });
    }
  };

  const heldWidth =
    stats.resolvedCount > 0
      ? Math.round((stats.heldUp / stats.resolvedCount) * 352)
      : 0;

  return (
    <div className="flex flex-col">
      {/* Header */}
      <header className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-[#262626] bg-black">
        <div className="min-w-0">
          <h1 className="leading-none">
            <VerdictBrandButton
              moduleLabel="CASES"
              onOpenFastCall={onOpenFastCall}
            />
          </h1>
          <p className="text-[10px] font-mono text-[#A3A3A3] -mt-1 tabular-nums">
            LOCAL VAULT · {cases.length} SAVED
          </p>
        </div>

        <button
          type="button"
          onClick={onStartNewAudit}
          className="min-h-[44px] px-3 text-[11px] font-mono font-semibold uppercase tracking-[0.08em] bg-[#0A0A0A] text-white border border-[#262626] hover:border-white transition-colors whitespace-nowrap"
        >
          NEW AUDIT
        </button>
      </header>

      <div className="px-4 pt-4 space-y-4">
        {/* Calibration / Track Record Strip */}
        <section
          aria-label="Decision Track Record Calibration Strip"
          data-testid="cases-calibration-strip"
          className="bg-[#0A0A0A] border border-[#262626] p-3.5 space-y-2.5"
        >
          {stats.resolvedCount === 0 ? (
            <>
              <div className="text-[10px] font-mono font-semibold uppercase tracking-[0.12em] text-white">
                TRACK RECORD · NO OUTCOMES STAMPED YET
              </div>
              <p className="text-xs text-[#A3A3A3] leading-relaxed">
                Weeks later, tap HELD UP or MISSED on any saved case to spot where your gut drifts.
              </p>
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                <div className="text-lg font-mono font-bold tabular-nums text-white tracking-tight whitespace-nowrap">
                  {stats.hitRate}% HELD UP
                </div>
                <div className="text-[10px] font-mono tabular-nums text-[#A3A3A3] whitespace-nowrap">
                  {stats.heldUp} HELD UP · {stats.missed} MISSED · {stats.open} OPEN
                </div>
              </div>

              {/* Pure-SVG 1-Bar Monochrome Calibration Strip */}
              <svg
                width="100%"
                viewBox="0 0 352 14"
                role="img"
                aria-label={`${stats.hitRate}% held up across ${stats.resolvedCount} stamped cases (${stats.heldUp} held up, ${stats.missed} missed).`}
                className="block select-none"
              >
                <defs>
                  <pattern
                    id="cases-missed-hatch"
                    width="5"
                    height="5"
                    patternUnits="userSpaceOnUse"
                    patternTransform="rotate(45)"
                  >
                    <line
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="5"
                      stroke="#737373"
                      strokeOpacity="0.65"
                      strokeWidth="1.2"
                    />
                  </pattern>
                </defs>
                {/* Hatched missed background */}
                <rect
                  x="0.5"
                  y="0.5"
                  width="351"
                  height="13"
                  fill="url(#cases-missed-hatch)"
                  stroke="#737373"
                  strokeWidth="1"
                />
                {/* Solid white held-up portion */}
                {heldWidth > 0 && (
                  <rect
                    x="0"
                    y="0"
                    width={heldWidth}
                    height="14"
                    fill="#FFFFFF"
                  />
                )}
              </svg>

              {/* Per-module breakdown (only modules with resolved cases) */}
              {stats.perModule.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] font-mono uppercase tracking-[0.08em] text-[#A3A3A3] tabular-nums">
                  {stats.perModule.map((entry, idx) => (
                    <React.Fragment key={entry.module}>
                      {idx > 0 && (
                        <span className="text-[#525252]" aria-hidden="true">
                          ·
                        </span>
                      )}
                      <span>
                        <span className="text-white font-semibold">
                          {entry.module.toUpperCase()}
                        </span>{' '}
                        {entry.heldUp}/{entry.resolved}
                      </span>
                    </React.Fragment>
                  ))}
                </div>
              )}
            </>
          )}
        </section>

        {/* Filter Segmented Bar */}
        <div
          role="tablist"
          aria-label="Filter cases by module"
          className="grid grid-cols-5 border border-[#262626] bg-[#0A0A0A]"
        >
          {FILTER_TABS.map((tab) => {
            const isSelected = activeFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveFilter(tab.id)}
                className={`min-h-[44px] text-[10px] font-mono uppercase tracking-[0.06em] transition-colors whitespace-nowrap ${
                  isSelected
                    ? 'bg-white text-black font-bold'
                    : 'text-[#A3A3A3] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Status / Transfer Notice */}
        {transferNotice && (
          <div
            role="status"
            className={`px-3 py-2.5 text-xs font-mono border ${
              transferNotice.kind === 'error'
                ? 'bg-black text-white border-dashed border-white'
                : 'bg-[#0A0A0A] text-white border-white'
            }`}
          >
            {transferNotice.text}
          </div>
        )}

        {/* Case Ledger */}
        {filteredCases.length === 0 ? (
          <section className="bg-[#0A0A0A] border border-dashed border-[#262626] p-6 text-center space-y-3">
            <FolderOpen
              className="w-6 h-6 mx-auto text-[#666666]"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <div className="space-y-1">
              <p className="text-xs font-mono uppercase tracking-[0.1em] text-white">
                {cases.length === 0
                  ? 'No Archived Cases Yet'
                  : `No ${activeFilter.toUpperCase()} Cases Found`}
              </p>
              <p className="text-xs text-[#A3A3A3] leading-relaxed">
                {cases.length === 0
                  ? 'Run an audit in BAYES, WEIGHTS, SIM, or DOE and tap SAVE TO CASES to build your offline decision ledger.'
                  : 'Switch filter tabs or save a case from that module.'}
              </p>
            </div>
            {cases.length === 0 && (
              <button
                type="button"
                onClick={onStartNewAudit}
                className="min-h-[44px] px-4 bg-white text-black text-xs font-mono font-bold uppercase tracking-[0.08em]"
              >
                OPEN BAYES AUDITOR
              </button>
            )}
          </section>
        ) : (
          <ul className="space-y-3" aria-label="Saved case ledger">
            {filteredCases.map((record) => {
              const isCopied = copiedId === record.id;
              const currentOutcome: CaseOutcome = record.outcome ?? 'open';
              const isResolved = currentOutcome !== 'open';
              return (
                <li
                  key={record.id}
                  data-testid={`case-card-${record.id}`}
                  className="bg-[#0A0A0A] border border-[#262626] hover:border-[#666666] transition-colors"
                >
                  {/* Primary tappable body to load case directly back into workbench */}
                  <button
                    type="button"
                    onClick={() => onLoadCase(record)}
                    aria-label={`Open saved ${record.module} case: ${record.title}`}
                    className="w-full text-left p-3.5 block focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-white"
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-[#A3A3A3]">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-white font-bold uppercase tracking-[0.1em] shrink-0">
                          {record.module}
                        </span>
                        <span aria-hidden="true" className="shrink-0">·</span>
                        <span className="truncate">
                          {formatCaseTimestamp(record.updatedAt)}
                        </span>
                      </div>
                      <span className="text-white font-bold tabular-nums whitespace-nowrap shrink-0">
                        {record.headlineResult}
                      </span>
                    </div>

                    <div className="mt-2 text-sm font-semibold text-white leading-snug break-words">
                      {record.title || 'Untitled case'}
                    </div>

                    {record.verdictSummary && (
                      <div className="mt-1.5 text-[11px] font-mono text-[#A3A3A3]">
                        {record.verdictSummary}
                      </div>
                    )}
                  </button>

                  {/* 1-Tap Retrospective Outcome Stamp Row */}
                  <div className="px-3.5 pb-2.5">
                    <div
                      role="group"
                      aria-label={`Outcome stamp for ${record.title}`}
                      className="grid grid-cols-3 border border-[#262626] bg-black"
                    >
                      {OUTCOME_OPTIONS.map((opt, idx) => {
                        const active = currentOutcome === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() =>
                              onUpdateOutcome(record.id, opt.id, record.lesson)
                            }
                            className={`min-h-[38px] text-[10px] font-mono uppercase tracking-[0.08em] transition-colors whitespace-nowrap ${
                              idx > 0 ? 'border-l border-[#262626]' : ''
                            } ${
                              active
                                ? 'bg-white text-black font-bold'
                                : 'text-[#A3A3A3] hover:text-white'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Optional 1-line Takeaway Input once stamped HELD UP or MISSED */}
                  {isResolved && (
                    <LessonInput
                      recordId={record.id}
                      initialLesson={record.lesson ?? ''}
                      outcome={currentOutcome}
                      onSave={onUpdateOutcome}
                    />
                  )}

                  {/* Per-case action strip */}
                  <div className="grid grid-cols-2 border-t border-[#262626]">
                    <button
                      type="button"
                      onClick={() => handleCopyBrief(record)}
                      aria-label={`Copy brief for ${record.title}`}
                      className="min-h-[44px] px-3 inline-flex items-center justify-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.08em] text-[#A3A3A3] hover:text-white border-r border-[#262626] transition-colors whitespace-nowrap"
                    >
                      {isCopied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-white" strokeWidth={2} aria-hidden="true" />
                          <span className="text-white font-semibold">COPIED</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                          COPY BRIEF
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteCase(record.id)}
                      aria-label={`Delete case ${record.title}`}
                      className="min-h-[44px] px-3 inline-flex items-center justify-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.08em] text-[#666666] hover:text-white transition-colors whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                      DELETE
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {/* Bottom Local Backup Utility Bar */}
        <section
          aria-label="Local JSON backup utilities"
          className="pt-2 border-t border-[#262626] space-y-2.5"
        >
          <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-[0.12em] text-[#666666]">
            <span>Zero-Cloud Backup</span>
            <span>KEY: {STORAGE_KEY}</span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleExport}
              className="min-h-[46px] px-3 inline-flex items-center justify-center gap-1.5 bg-[#0A0A0A] text-white border border-[#262626] hover:border-white text-[11px] font-mono font-semibold uppercase tracking-[0.08em] transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              EXPORT JSON
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[46px] px-3 inline-flex items-center justify-center gap-1.5 bg-[#0A0A0A] text-white border border-[#262626] hover:border-white text-[11px] font-mono font-semibold uppercase tracking-[0.08em] transition-colors whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              IMPORT JSON
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportFileChange}
              aria-label="Import cases JSON backup file"
              className="hidden"
            />
          </div>

          {canInstall && (
            <button
              type="button"
              onClick={() => {
                void promptInstall();
              }}
              className="w-full min-h-[46px] px-3 inline-flex items-center justify-center gap-2 bg-white text-black border border-white text-[11px] font-mono font-bold uppercase tracking-[0.08em] hover:bg-[#E5E5E5] active:scale-[0.99] transition-transform"
            >
              <Smartphone className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
              INSTALL OFFLINE APP
            </button>
          )}

          {!canInstall && !isStandalone && isIOS && (
            <p className="text-[11px] font-mono text-[#A3A3A3] border border-dashed border-[#262626] px-3 py-2 leading-relaxed">
              OFFLINE APP: Tap Share -&gt; Add to Home Screen in Safari to run full-screen offline.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
