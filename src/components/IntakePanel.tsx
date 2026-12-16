import { useMemo, useRef, type ChangeEvent, type RefObject } from 'react';
import { AlertTriangle, FileUp, Loader2, ShieldAlert, ShieldCheck, Trash2 } from 'lucide-react';
import { detectDelimiter } from '../lib/csvProfiler.ts';
import { scanRecurringTriggers } from '../lib/recurringScanner.ts';
import { SAMPLE_SCENARIOS } from '../lib/sampleScenarios.ts';
import { runTwoTierPiiScrubber } from '../lib/scrubber.ts';
import type { SampleScenario } from '../lib/types.ts';

interface IntakePanelProps {
  clientMessage: string;
  onClientMessageChange: (value: string) => void;
  csvSnippet: string;
  onCsvSnippetChange: (value: string) => void;
  strictHipaaMode: boolean;
  onStrictHipaaModeChange: (value: boolean) => void;
  activeScenarioId: string | null;
  onLoadScenario: (scenario: SampleScenario) => void;
  onRunAudit: () => void;
  isLoading: boolean;
  messageInputRef: RefObject<HTMLTextAreaElement | null>;
}

const DELIMITER_NAMES: Record<string, string> = {
  ',': 'Comma',
  '\t': 'Tab',
  ';': 'Semicolon',
  '|': 'Pipe',
};

export function IntakePanel({
  clientMessage,
  onClientMessageChange,
  csvSnippet,
  onCsvSnippetChange,
  strictHipaaMode,
  onStrictHipaaModeChange,
  activeScenarioId,
  onLoadScenario,
  onRunAudit,
  isLoading,
  messageInputRef,
}: IntakePanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Local instant pre-flight inspection (runs strictly in browser memory)
  const localPreflight = useMemo(() => {
    const recurring = scanRecurringTriggers(clientMessage);
    const trimmedCsv = csvSnippet.trim();
    const lines = trimmedCsv
      ? trimmedCsv.split(/\r?\n/).filter((l) => l.trim().length > 0)
      : [];
    const delim = trimmedCsv ? detectDelimiter(trimmedCsv) : null;
    const scrubPreview =
      clientMessage.trim() || trimmedCsv
        ? runTwoTierPiiScrubber(clientMessage, csvSnippet, strictHipaaMode)
        : null;

    return {
      recurring,
      csvLineCount: lines.length,
      delimiterName: delim ? DELIMITER_NAMES[delim] : null,
      tier1Count: scrubPreview
        ? scrubPreview.tier1_counts.ssn + scrubPreview.tier1_counts.mbi
        : 0,
      tier2Count: scrubPreview
        ? scrubPreview.tier2_counts.name +
          scrubPreview.tier2_counts.email +
          scrubPreview.tier2_counts.phone +
          scrubPreview.tier2_counts.address +
          scrubPreview.tier2_counts.dob
        : 0,
    };
  }, [clientMessage, csvSnippet, strictHipaaMode]);

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onCsvSnippetChange(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <section
      aria-label="Audit intake"
      className="bg-white border border-slate-200 rounded-lg p-5 sm:p-6 flex flex-col gap-6"
    >
      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 text-balance">
          Client Scope &amp; Risk Auditor
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
          Audit vague client briefs and sample data exports locally before quoting fixed-price SQL,
          Python, or BI engagements.
        </p>
      </div>

      {/* Quick Scenario Loader */}
      <div>
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="text-xs font-semibold text-slate-700">Load sample engagement</span>
          <span className="text-xs text-slate-500">4 realistic scenarios</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {SAMPLE_SCENARIOS.map((scenario) => {
            const isSelected = activeScenarioId === scenario.id;
            return (
              <button
                key={scenario.id}
                type="button"
                onClick={() => onLoadScenario(scenario)}
                className={`text-left px-3 py-2 rounded-md border text-xs transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                  isSelected
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100 hover:border-slate-300'
                }`}
              >
                <div className="font-semibold truncate">{scenario.label}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Input 1: Client Message */}
      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-4">
          <label htmlFor="client-message-input" className="text-sm font-semibold text-slate-900">
            1. Client Message <span className="text-red-700 font-normal">(Required)</span>
          </label>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            {clientMessage.length.toLocaleString()} chars
          </span>
        </div>
        <textarea
          ref={messageInputRef}
          id="client-message-input"
          rows={7}
          value={clientMessage}
          onChange={(e) => onClientMessageChange(e.target.value)}
          placeholder="Paste the raw client email, Slack thread, or Upwork brief here..."
          className="w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 leading-relaxed focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15 resize-y"
        />
        {localPreflight.recurring.detected && (
          <div className="flex items-center justify-between gap-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
            <span>
              <strong className="font-semibold">Recurring triggers spotted locally:</strong>{' '}
              {localPreflight.recurring.matched_keywords.join(', ')} — Phase 1 / Phase 2 split will
              be enforced.
            </span>
          </div>
        )}
      </div>

      {/* Prominent Privacy Warning Banner + Strict HIPAA/PHI Toggle directly above csv_snippet */}
      <div
        role="region"
        aria-label="Privacy and HIPAA pre-flight notice"
        className="rounded-md border border-amber-300 bg-amber-50 p-4 flex flex-col gap-3"
      >
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="text-xs text-amber-950 leading-relaxed">
            <p className="font-semibold text-amber-950">
              Privacy Warning — Strip PII / PHI Before Pasting Sample Data
            </p>
            <p className="mt-1 text-amber-900">
              Remove real customer names, email addresses, Social Security Numbers (SSNs), and
              11-character Medicare IDs (MBIs) before pasting. All profiling and two-tier scrubbing
              execute locally on the server before any external AI request.
            </p>
          </div>
        </div>

        <div className="pt-3 border-t border-amber-200 flex items-center justify-between gap-4">
          <div className="flex items-start gap-2">
            {strictHipaaMode ? (
              <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <div>
              <div className="text-xs font-semibold text-slate-900">
                Strict HIPAA / PHI Mode: {strictHipaaMode ? 'ON (Block Tier 1)' : 'OFF (Mask & Proceed)'}
              </div>
              <p className="text-xs text-slate-600 mt-0.5">
                {strictHipaaMode
                  ? 'Blocks external LLM calls if SSNs or Medicare MBIs are detected in either input.'
                  : 'Deterministically masks detected SSNs and Medicare MBIs into [SSN_1] / [MBI_1] before LLM call.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={strictHipaaMode}
            aria-label="Toggle Strict HIPAA and PHI Mode"
            onClick={() => onStrictHipaaModeChange(!strictHipaaMode)}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
              strictHipaaMode ? 'bg-slate-900' : 'bg-slate-300'
            }`}
          >
            <span
              aria-hidden="true"
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                strictHipaaMode ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </div>

      {/* Input 2: CSV Snippet */}
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="csv-snippet-input" className="text-sm font-semibold text-slate-900">
            2. Sample Data Snippet <span className="text-slate-500 font-normal">(Optional)</span>
          </label>
          <div className="flex items-center gap-3 text-xs">
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.tsv,.txt"
              onChange={handleFileUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 text-slate-700 hover:text-slate-950 font-medium cursor-pointer whitespace-nowrap"
            >
              <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
              Import file
            </button>
            {csvSnippet.trim().length > 0 && (
              <button
                type="button"
                onClick={() => onCsvSnippetChange('')}
                className="inline-flex items-center gap-1 text-slate-500 hover:text-red-700 font-medium cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                Clear
              </button>
            )}
          </div>
        </div>
        <textarea
          id="csv-snippet-input"
          rows={8}
          value={csvSnippet}
          onChange={(e) => onCsvSnippetChange(e.target.value)}
          spellCheck={false}
          placeholder="Paste 10–20 sample rows here (comma, tab, semicolon, or pipe delimited). Leave blank to generate a pre-quote data request checklist."
          className="w-full rounded-md border border-slate-300 bg-slate-50/70 px-3.5 py-2.5 text-xs font-mono text-slate-900 placeholder:text-slate-400 leading-relaxed focus:bg-white focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15 resize-y whitespace-pre overflow-x-auto"
        />

        {/* Quiet unboxed pre-flight metadata strip */}
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 font-mono tabular-nums">
          <span>
            {localPreflight.csvLineCount > 0
              ? `${localPreflight.csvLineCount} lines · ${localPreflight.delimiterName} delimited`
              : 'No CSV attached (will flag UNVERIFIED)'}
          </span>
          <span aria-hidden="true">·</span>
          <span
            className={
              localPreflight.tier1Count > 0 ? 'text-red-700 font-semibold' : 'text-slate-500'
            }
          >
            Tier 1 PHI: {localPreflight.tier1Count}
          </span>
          <span aria-hidden="true">·</span>
          <span>Tier 2 PII to mask: {localPreflight.tier2Count}</span>
        </div>
      </div>

      {/* Primary Action */}
      <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-4">
        <p className="text-xs text-slate-500">
          {localPreflight.csvLineCount > 21
            ? 'All rows profiled locally; max 20 scrubbed rows sent to AI.'
            : 'Deterministic checks always run locally first.'}
        </p>
        <button
          type="button"
          onClick={onRunAudit}
          disabled={isLoading || !clientMessage.trim()}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
        >
          {isLoading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              Auditing Scope…
            </>
          ) : (
            'Run Scope & Risk Audit'
          )}
        </button>
      </div>
    </section>
  );
}
