import { X } from 'lucide-react';
import { SAMPLE_SCENARIOS } from '../lib/sampleScenarios.ts';
import type { AuditApiResponse, SampleScenario } from '../lib/types.ts';
import type { ActiveSection } from './TopBar.tsx';

interface UtilityModalProps {
  section: Exclude<ActiveSection, 'auditor' | 'rules'>;
  onClose: () => void;
  onSelectScenario: (scenario: SampleScenario) => void;
  history: Array<{
    id: string;
    label: string;
    timestamp: string;
    response: AuditApiResponse;
    clientMessage: string;
    csvSnippet: string;
    strictHipaaMode: boolean;
  }>;
  onRestoreHistory: (entryId: string) => void;
  onClearHistory: () => void;
}

export function UtilityPanel({
  section,
  onClose,
  onSelectScenario,
  history,
  onRestoreHistory,
  onClearHistory,
}: UtilityModalProps) {
  return (
    <div className="bg-white border border-slate-200 rounded-lg p-6">
      <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            {section === 'samples' && 'Sample Consulting Briefs'}
            {section === 'history' && 'In-Memory Session History'}
            {section === 'guardrails' && 'Privacy & Security Architecture'}
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            {section === 'samples' &&
              'Load pre-built scenarios to verify CSV hygiene detection, HIPAA Tier 1 blocking, empty-CSV overrides, and data engineering deliverables.'}
            {section === 'history' &&
              'Audits remain strictly in browser memory for this session and are never persisted to disk or remote databases.'}
            {section === 'guardrails' &&
              'How Galenson Consulting enforces local-first profiling, two-tier PII/PHI protection, and post-LLM anti-hallucination guarantees.'}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Return to Scope Auditor"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
          Back to Auditor
        </button>
      </div>

      {section === 'samples' && (
        <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4">
          {SAMPLE_SCENARIOS.map((scenario) => (
            <div
              key={scenario.id}
              className="border border-slate-200 rounded-md p-4 flex flex-col justify-between gap-4"
            >
              <div>
                <h3 className="text-sm font-bold text-slate-900">{scenario.label}</h3>
                <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{scenario.summary}</p>
                <div className="mt-3 text-xs text-slate-500 font-mono">
                  {scenario.csv_snippet.trim()
                    ? `${scenario.csv_snippet.trim().split('\n').length - 1} sample data rows included`
                    : 'No CSV attached (tests UNVERIFIED override)'}
                </div>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => {
                    onSelectScenario(scenario);
                    onClose();
                  }}
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Load into Auditor
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {section === 'history' && (
        <div className="mt-5">
          {history.length === 0 ? (
            <div className="py-12 text-center border border-dashed border-slate-200 rounded-md">
              <p className="text-sm font-semibold text-slate-800">No audits run in this session yet</p>
              <p className="text-xs text-slate-500 mt-1">
                Run an audit from the workbench to compare scopes side by side during your session.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-600 font-mono tabular-nums">
                  {history.length} session audit(s)
                </span>
                <button
                  type="button"
                  onClick={onClearHistory}
                  className="text-xs font-semibold text-red-700 hover:underline cursor-pointer"
                >
                  Clear Session Memory
                </button>
              </div>
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-md">
                {history.map((item) => {
                  const risk =
                    item.response.llm_audit?.card_2_hygiene_and_pricing_audit.pricing_risk_level ??
                    item.response.csv_profile.deterministic_risk_estimate;
                  return (
                    <div
                      key={item.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 truncate">
                          {item.label}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
                          <span>{new Date(item.timestamp).toLocaleTimeString()}</span>
                          <span aria-hidden="true">·</span>
                          <span>Risk: {risk}</span>
                          <span aria-hidden="true">·</span>
                          <span>Status: {item.response.llm_status}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {item.response.csv_profile.csv_provided
                              ? `${item.response.csv_profile.total_rows_profiled} CSV rows`
                              : 'No CSV'}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onRestoreHistory(item.id);
                          onClose();
                        }}
                        className="px-3.5 py-1.5 text-xs font-semibold text-slate-900 border border-slate-300 rounded-md hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Open Report
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {section === 'guardrails' && (
        <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-6 text-sm text-slate-700 leading-relaxed">
          <div className="border border-slate-200 rounded-md p-4">
            <h3 className="text-sm font-bold text-slate-900">1. Tier 1 — Regulated HIPAA / PHI Gate</h3>
            <p className="mt-2 text-xs text-slate-600 leading-relaxed">
              Scans both the client message and every pasted CSV row for Social Security Numbers
              (standard and labeled 9-digit patterns) and CMS 11-character Medicare Beneficiary
              Identifiers (MBIs). When Strict Mode is ON, any detection hard-blocks the external
              LLM call while still running local deterministic profiling.
            </p>
          </div>
          <div className="border border-slate-200 rounded-md p-4">
            <h3 className="text-sm font-bold text-slate-900">
              2. Tier 2 — Cardinality-Preserving Masking
            </h3>
            <p className="mt-2 text-xs text-slate-600 leading-relaxed">
              Names, emails, phone numbers, street addresses, and DOBs are deterministically mapped
              to consistent anonymous tokens (<span className="font-mono">[NAME_1]</span>,{' '}
              <span className="font-mono">[EMAIL_1]</span>) before leaving the server. Identical
              entities receive identical tokens while nulls and sentinels stay untouched, preserving
              duplicate and missingness patterns.
            </p>
          </div>
          <div className="border border-slate-200 rounded-md p-4">
            <h3 className="text-sm font-bold text-slate-900">
              3. Deterministic Profiling &amp; 20-Row Cap
            </h3>
            <p className="mt-2 text-xs text-slate-600 leading-relaxed">
              All pasted rows are profiled locally for duplicate rows, sentinel strings, PK grain
              violations, mixed/ambiguous dates, numeric/currency inconsistency, casing drift, and
              Excel artifacts. Only the first 20 scrubbed rows plus the deterministic summary are
              ever forwarded to the model.
            </p>
          </div>
          <div className="border border-slate-200 rounded-md p-4">
            <h3 className="text-sm font-bold text-slate-900">
              4. Post-LLM Programmatic Overrides &amp; Offline Fallback
            </h3>
            <p className="mt-2 text-xs text-slate-600 leading-relaxed">
              When no CSV is provided, code enforces{' '}
              <span className="font-mono">pricing_risk_level = UNVERIFIED</span> and{' '}
              <span className="font-mono">observed_hygiene_red_flags = []</span>. When a CSV is
              provided, <span className="font-mono">data_request_checklist</span> is forced empty.
              If no server API key is configured, local profiling still completes cleanly.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
