import { useEffect, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  HelpCircle,
  Lock,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type {
  AuditApiResponse,
  PricingRiskLevel,
  SupportStatus,
} from '../lib/types.ts';

type ReportTab = 'executive' | 'deterministic' | 'json';

interface AuditReportViewProps {
  result: AuditApiResponse | null;
  isLoading: boolean;
  requestError: string | null;
  onEditInputs: () => void;
  onDisableStrictAndRerun: () => void;
  onLoadDefaultSample: () => void;
}

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

function RiskLabel({ level }: { level: PricingRiskLevel }) {
  if (level === 'HIGH') {
    return (
      <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-red-700">
        <AlertOctagon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        HIGH RISK
      </span>
    );
  }
  if (level === 'MEDIUM') {
    return (
      <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-amber-700">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        MEDIUM RISK
      </span>
    );
  }
  if (level === 'LOW') {
    return (
      <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-emerald-700">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        LOW RISK
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-amber-800">
      <HelpCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      UNVERIFIED (NO CSV)
    </span>
  );
}

function SupportStatusLabel({ status }: { status: SupportStatus }) {
  if (status === 'SUPPORTED') {
    return (
      <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-emerald-700 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        SUPPORTED
      </span>
    );
  }
  if (status === 'PARTIAL_NEEDS_RULES') {
    return (
      <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-amber-700 whitespace-nowrap">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        PARTIAL
      </span>
    );
  }
  if (status === 'MISSING_REQUIRED_FIELDS') {
    return (
      <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-red-700 whitespace-nowrap">
        <AlertOctagon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        MISSING FIELDS
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-slate-600 whitespace-nowrap">
      <HelpCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      UNVERIFIED
    </span>
  );
}

export function AuditReportView({
  result,
  isLoading,
  requestError,
  onEditInputs,
  onDisableStrictAndRerun,
  onLoadDefaultSample,
}: AuditReportViewProps) {
  const [activeTab, setActiveTab] = useState<ReportTab>('executive');
  const [copiedReply, setCopiedReply] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);
  const [editableReply, setEditableReply] = useState('');

  useEffect(() => {
    setEditableReply(result?.llm_audit?.card_3_discovery_reply.reply_text ?? '');
    setCopiedReply(false);
    setCopiedJson(false);
  }, [result]);

  const handleCopyText = async (text: string, which: 'reply' | 'json') => {
    try {
      await navigator.clipboard.writeText(text);
      if (which === 'reply') {
        setCopiedReply(true);
        setTimeout(() => setCopiedReply(false), 1800);
      } else {
        setCopiedJson(true);
        setTimeout(() => setCopiedJson(false), 1800);
      }
    } catch {
      // Fallback ignored gracefully in restricted iframe contexts
    }
  };

  const handleDownloadJson = () => {
    if (!result) return;
    const payload = result.llm_audit ?? {
      deterministic_only: true,
      llm_status: result.llm_status,
      csv_profile: result.csv_profile,
      recurring_scan: result.recurring_scan,
      scrub_summary: {
        strict_hipaa_mode: result.scrub_report.strict_hipaa_mode,
        tier1_detected: result.scrub_report.tier1_detected,
        tier1_counts: result.scrub_report.tier1_counts,
        tier2_counts: result.scrub_report.tier2_counts,
        total_tokens_masked: result.scrub_report.total_tokens_masked,
      },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `galenson-scope-audit-${result.audit_id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (requestError) {
    return (
      <section className="bg-white border border-red-200 rounded-lg p-6">
        <div className="flex items-start gap-3">
          <AlertOctagon className="w-5 h-5 text-red-700 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <h2 className="text-base font-bold text-slate-900">Audit Request Failed</h2>
            <p className="mt-1 text-sm text-slate-700">{requestError}</p>
          </div>
        </div>
      </section>
    );
  }

  if (isLoading) {
    return (
      <section aria-label="Running scope audit" className="flex flex-col gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-6 animate-pulse">
          <div className="h-4 w-48 bg-slate-200 rounded" />
          <div className="mt-4 h-6 w-3/4 bg-slate-200 rounded" />
          <div className="mt-3 space-y-2">
            <div className="h-3.5 w-full bg-slate-100 rounded" />
            <div className="h-3.5 w-5/6 bg-slate-100 rounded" />
          </div>
          <div className="mt-6 grid grid-cols-3 gap-4">
            <div className="h-16 bg-slate-100 rounded" />
            <div className="h-16 bg-slate-100 rounded" />
            <div className="h-16 bg-slate-100 rounded" />
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-6 animate-pulse">
          <div className="h-4 w-56 bg-slate-200 rounded" />
          <div className="mt-4 space-y-2.5">
            <div className="h-3.5 w-full bg-slate-100 rounded" />
            <div className="h-3.5 w-4/5 bg-slate-100 rounded" />
            <div className="h-3.5 w-2/3 bg-slate-100 rounded" />
          </div>
        </div>
      </section>
    );
  }

  if (!result) {
    return (
      <section
        aria-label="Audit report empty state"
        className="bg-white border border-slate-200 rounded-lg p-8 sm:p-10 flex flex-col justify-between min-h-[540px]"
      >
        <div>
          <p className="text-xs font-mono text-slate-500">Pre-Quote Engagement Diagnostics</p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 text-balance">
            Audit requirements and data hygiene before committing to a fixed price.
          </h2>
          <p className="mt-3 text-sm text-slate-600 leading-relaxed max-w-2xl">
            Paste a client brief and optional CSV snippet on the left. Galenson Consulting&apos;s
            hybrid engine runs local PII/PHI scrubbing, deterministic CSV profiling, and recurring
            work detection before translating vague asks into defensible scope.
          </p>

          <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-6 pt-6 border-t border-slate-200">
            <div>
              <div className="text-xs font-mono font-semibold text-slate-900">01. Reframed Scope</div>
              <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                Extracts the underlying business decision, exact metric formulas or engineering
                acceptance criteria, and enforces Phase 1 vs. Phase 2 retainer splits.
              </p>
            </div>
            <div>
              <div className="text-xs font-mono font-semibold text-slate-900">
                02. Hygiene &amp; Pricing Risk
              </div>
              <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                Detects duplicate rows, broken PK grain, mixed/ambiguous dates, currency drift,
                casing inconsistencies, and Excel corruption locally.
              </p>
            </div>
            <div>
              <div className="text-xs font-mono font-semibold text-slate-900">
                03. Discovery Reply
              </div>
              <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                Generates a tight, under-150-word consultative reply asking the highest-leverage
                clarifying questions before you quote.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-10 pt-5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div className="text-xs text-slate-500">
            Want to see all hygiene checks, PII masking, and Phase 1/2 splitting in action?
          </div>
          <button
            type="button"
            onClick={onLoadDefaultSample}
            className="px-4 py-2 text-xs font-semibold text-slate-900 bg-slate-100 border border-slate-300 rounded-md hover:bg-slate-200 transition-colors cursor-pointer whitespace-nowrap"
          >
            Load E-Commerce Sample
          </button>
        </div>
      </section>
    );
  }

  const { scrub_report, csv_profile, recurring_scan, llm_audit, llm_status, llm_error } = result;
  const effectiveRisk: PricingRiskLevel =
    llm_audit?.card_2_hygiene_and_pricing_audit.pricing_risk_level ??
    csv_profile.deterministic_risk_estimate;
  const replyWordCount = countWords(editableReply);
  const rawJsonText = JSON.stringify(
    llm_audit ?? {
      mode: llm_status,
      csv_profile,
      recurring_scan,
      scrub_report: {
        strict_hipaa_mode: scrub_report.strict_hipaa_mode,
        tier1_detected: scrub_report.tier1_detected,
        blocked_by_strict_hipaa: scrub_report.blocked_by_strict_hipaa,
        tier1_counts: scrub_report.tier1_counts,
        tier2_counts: scrub_report.tier2_counts,
        total_tokens_masked: scrub_report.total_tokens_masked,
      },
    },
    null,
    2,
  );

  return (
    <section aria-label="Audit report" className="flex flex-col gap-6">
      {/* Top Report Header + View Switcher */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums text-slate-600">
            <RiskLabel level={effectiveRisk} />
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span>
              {csv_profile.csv_provided
                ? `${csv_profile.total_rows_profiled} rows profiled (${csv_profile.delimiter_label})`
                : 'No CSV provided'}
            </span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span>{scrub_report.total_tokens_masked} PII masked</span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span>
              {recurring_scan.detected
                ? `Recurring (${recurring_scan.matched_keywords.length} triggers)`
                : 'One-off scope'}
            </span>
          </div>

          <div
            role="tablist"
            aria-label="Report views"
            className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-md"
          >
            {(
              [
                { id: 'executive', label: 'Executive Audit' },
                { id: 'deterministic', label: 'Deterministic Profiler' },
                { id: 'json', label: 'Raw JSON' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* HIPAA Tier 1 Hard-Block Banner */}
      {llm_status === 'BLOCKED_HIPAA' && (
        <div
          role="alert"
          className="bg-red-50 border border-red-300 rounded-lg p-5 sm:p-6 flex flex-col gap-4"
        >
          <div className="flex items-start gap-3">
            <Lock className="w-5 h-5 text-red-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h2 className="text-base font-bold text-red-950">
                External LLM Call Blocked — Tier 1 Regulated PHI Detected
              </h2>
              <p className="mt-1 text-sm text-red-900 leading-relaxed">
                Strict HIPAA / PHI Mode is ON. Detected{' '}
                <strong className="font-semibold font-mono tabular-nums">
                  {scrub_report.tier1_counts.ssn} SSN(s)
                </strong>{' '}
                and{' '}
                <strong className="font-semibold font-mono tabular-nums">
                  {scrub_report.tier1_counts.mbi} Medicare MBI(s)
                </strong>
                . Zero text or CSV rows were transmitted to any external AI API. Local deterministic
                profiling completed below.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto bg-white border border-red-200 rounded-md">
            <table className="w-full text-left text-xs">
              <thead className="bg-red-50/70 border-b border-red-200 text-red-950">
                <tr>
                  <th className="py-2 px-3 font-semibold">Identifier</th>
                  <th className="py-2 px-3 font-semibold">Location</th>
                  <th className="py-2 px-3 font-semibold">Redacted Match</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-red-100 font-mono tabular-nums text-slate-800">
                {scrub_report.tier1_findings.slice(0, 10).map((finding, idx) => (
                  <tr key={`${finding.type}-${finding.location}-${idx}`}>
                    <td className="py-2 px-3 font-semibold text-red-700">{finding.type}</td>
                    <td className="py-2 px-3">{finding.location}</td>
                    <td className="py-2 px-3">{finding.redacted_preview}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onEditInputs}
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Remove Regulated IDs
            </button>
            <button
              type="button"
              onClick={onDisableStrictAndRerun}
              className="px-4 py-2 text-xs font-semibold text-red-900 bg-white border border-red-300 rounded-md hover:bg-red-100 transition-colors cursor-pointer"
            >
              Turn Strict Mode Off, Mask as [SSN_1]/[MBI_1] &amp; Re-Run
            </button>
          </div>
        </div>
      )}

      {/* Portfolio Demo Showcase Notice */}
      {llm_status === 'DEMO_SHOWCASE' && (
        <div className="bg-slate-100 border border-slate-300 rounded-lg p-4 flex items-start gap-3">
          <ShieldCheck className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="text-xs text-slate-800 leading-relaxed">
            <strong className="font-semibold text-slate-900">
              Portfolio Demo Mode — Pre-Recorded Sample Audit (No External AI Call).
            </strong>{' '}
            Local deterministic CSV profiling, recurring-trigger scanning, and two-tier PII/PHI
            scrubbing executed live on the server. Custom briefs run full deterministic checks
            locally or use your own server-side <span className="font-mono">GEMINI_API_KEY</span>{' '}
            for live AI translation.
          </div>
        </div>
      )}

      {/* Offline Fallback or LLM Error Banner */}
      {(llm_status === 'OFFLINE_NO_KEY' || llm_status === 'ERROR') && (
        <div className="bg-amber-50 border border-amber-300 rounded-lg p-5 flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="text-sm text-amber-950">
            <div className="font-bold">
              {llm_status === 'OFFLINE_NO_KEY'
                ? 'Offline Deterministic Mode — No Server LLM Key Configured'
                : 'Deterministic Fallback Active — External LLM Request Failed'}
            </div>
            <p className="mt-1 text-xs text-amber-900 leading-relaxed">
              {llm_status === 'OFFLINE_NO_KEY'
                ? 'Your local deterministic CSV hygiene profiler, recurring-trigger pre-scan, and two-tier PII/PHI scrubber ran cleanly without calling an external model.'
                : llm_error}
            </p>
          </div>
        </div>
      )}

      {/* TAB 1: EXECUTIVE AUDIT */}
      {activeTab === 'executive' && (
        <>
          {llm_audit ? (
            <>
              {/* CARD 1: Reframed Scope & Metric Definitions */}
              <article className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col gap-6">
                <div className="border-b border-slate-200 pb-4 flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <p className="text-xs font-mono text-slate-500">Card 1</p>
                    <h2 className="text-lg font-bold text-slate-900 mt-0.5">
                      Reframed Scope &amp; Metric Definitions
                    </h2>
                  </div>
                  <span className="text-xs font-mono text-slate-500">
                    {llm_audit.card_1_reframed_metrics.phase_split_required
                      ? 'Phase 1 + Phase 2 Retainer Split Required'
                      : 'Single-Phase Scope'}
                  </span>
                </div>

                {/* Underlying Business Decision */}
                <div>
                  <h3 className="text-xs font-semibold text-slate-500">
                    Underlying Business Decision
                  </h3>
                  <p className="mt-1.5 text-sm font-medium text-slate-900 leading-relaxed">
                    {llm_audit.card_1_reframed_metrics.underlying_business_decision}
                  </p>
                </div>

                {/* Reframed Questions */}
                <div className="pt-5 border-t border-slate-200">
                  <h3 className="text-xs font-semibold text-slate-500">
                    Concrete Reframed Questions
                  </h3>
                  <ol className="mt-2.5 space-y-2 list-decimal list-inside text-sm text-slate-800 leading-relaxed">
                    {llm_audit.card_1_reframed_metrics.reframed_questions.map((q, idx) => (
                      <li key={idx}>{q}</li>
                    ))}
                  </ol>
                </div>

                {/* Metric Definitions / Deliverable Acceptance Criteria Table */}
                <div className="pt-5 border-t border-slate-200">
                  <h3 className="text-xs font-semibold text-slate-500 mb-3">
                    Metric Definitions / Deliverable Acceptance Criteria
                  </h3>
                  <div className="overflow-x-auto border border-slate-200 rounded-md">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <tr>
                          <th className="py-2.5 px-3 font-semibold">Metric / Deliverable</th>
                          <th className="py-2.5 px-3 font-semibold">Formula / Acceptance Rule</th>
                          <th className="py-2.5 px-3 font-semibold">Grain</th>
                          <th className="py-2.5 px-3 font-semibold">Required Columns</th>
                          <th className="py-2.5 px-3 font-semibold">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 text-slate-800 align-top">
                        {llm_audit.card_1_reframed_metrics.metric_definitions.map((m, idx) => (
                          <tr key={idx} className="hover:bg-slate-50/70">
                            <td className="py-3 px-3 font-semibold text-slate-900 min-w-[140px]">
                              <div>{m.metric_name}</div>
                              {m.gap_note && (
                                <p className="mt-1 font-normal text-slate-500 leading-snug">
                                  {m.gap_note}
                                </p>
                              )}
                            </td>
                            <td className="py-3 px-3 font-mono text-[11px] text-slate-700 min-w-[180px] leading-relaxed">
                              {m.formula}
                            </td>
                            <td className="py-3 px-3 text-slate-700 whitespace-nowrap">{m.grain}</td>
                            <td className="py-3 px-3 font-mono text-[11px] text-slate-600 min-w-[130px]">
                              {m.required_columns.length > 0
                                ? m.required_columns.join(', ')
                                : 'TBD'}
                            </td>
                            <td className="py-3 px-3">
                              <SupportStatusLabel status={m.support_status} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Phase 1 vs Phase 2 Split */}
                <div className="pt-5 border-t border-slate-200">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
                    <h3 className="text-xs font-semibold text-slate-500">
                      Commercial Scope Boundary
                    </h3>
                    {llm_audit.card_1_reframed_metrics.phase_split_required && (
                      <span className="text-xs font-mono font-semibold text-amber-800">
                        Do not bundle Phase 2 automation into fixed-price Phase 1
                      </span>
                    )}
                  </div>
                  <div
                    className={`grid grid-cols-1 ${
                      llm_audit.card_1_reframed_metrics.phase_split_required
                        ? 'md:grid-cols-2'
                        : ''
                    } gap-4`}
                  >
                    <div className="border border-slate-200 rounded-md p-4 bg-slate-50/50">
                      <div className="text-xs font-mono font-semibold text-slate-900">
                        Phase 1 — One-Time Discovery &amp; Build
                      </div>
                      <p className="mt-2 text-xs text-slate-700 leading-relaxed">
                        {llm_audit.card_1_reframed_metrics.phase_1_scope}
                      </p>
                    </div>
                    {llm_audit.card_1_reframed_metrics.phase_split_required && (
                      <div className="border border-amber-300 rounded-md p-4 bg-amber-50/60">
                        <div className="text-xs font-mono font-semibold text-amber-950">
                          Phase 2 — Separate Ongoing Retainer / ETL
                        </div>
                        <p className="mt-2 text-xs text-amber-950 leading-relaxed">
                          {llm_audit.card_1_reframed_metrics.phase_2_retainer_scope}
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Scope Creep & Missing Context Flags */}
                {llm_audit.card_1_reframed_metrics.scope_creep_and_missing_context_flags.length >
                  0 && (
                  <div className="pt-5 border-t border-slate-200">
                    <h3 className="text-xs font-semibold text-slate-500">
                      Scope Creep &amp; Missing Context Flags
                    </h3>
                    <ul className="mt-2.5 space-y-2 text-sm text-slate-800">
                      {llm_audit.card_1_reframed_metrics.scope_creep_and_missing_context_flags.map(
                        (flag, idx) => (
                          <li key={idx} className="flex items-start gap-2.5 leading-relaxed">
                            <span
                              aria-hidden="true"
                              className="text-amber-700 font-mono text-xs mt-0.5 shrink-0"
                            >
                              —
                            </span>
                            <span>{flag}</span>
                          </li>
                        ),
                      )}
                    </ul>
                  </div>
                )}
              </article>

              {/* CARD 2: Data Hygiene & Pricing Risk Audit */}
              <article className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col gap-6">
                <div className="border-b border-slate-200 pb-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-mono text-slate-500">Card 2</p>
                    <h2 className="text-lg font-bold text-slate-900 mt-0.5">
                      Data Hygiene &amp; Pricing Risk Audit
                    </h2>
                  </div>
                  <RiskLabel level={llm_audit.card_2_hygiene_and_pricing_audit.pricing_risk_level} />
                </div>

                {/* Quote Guardrail */}
                <div className="border border-slate-200 bg-slate-50 rounded-md p-4">
                  <div className="text-xs font-semibold text-slate-600">Quote Guardrail</div>
                  <p className="mt-1.5 text-sm font-medium text-slate-900 leading-relaxed">
                    {llm_audit.card_2_hygiene_and_pricing_audit.quote_guardrail}
                  </p>
                </div>

                {/* Observed Hygiene Red Flags (ONLY when csv_provided === true) */}
                {llm_audit.card_2_hygiene_and_pricing_audit.csv_provided ? (
                  <div className="pt-2">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="text-xs font-semibold text-slate-500">
                        Observed Hygiene Red Flags
                      </h3>
                      <span className="text-xs font-mono tabular-nums text-slate-500">
                        {
                          llm_audit.card_2_hygiene_and_pricing_audit.observed_hygiene_red_flags
                            .length
                        }{' '}
                        finding(s)
                      </span>
                    </div>
                    {llm_audit.card_2_hygiene_and_pricing_audit.observed_hygiene_red_flags.length >
                    0 ? (
                      <ul className="mt-2.5 space-y-2 text-sm text-slate-800">
                        {llm_audit.card_2_hygiene_and_pricing_audit.observed_hygiene_red_flags.map(
                          (flag, idx) => (
                            <li key={idx} className="flex items-start gap-2.5 leading-relaxed">
                              <span
                                aria-hidden="true"
                                className="text-red-700 font-mono text-xs mt-0.5 shrink-0"
                              >
                                !
                              </span>
                              <span>{flag}</span>
                            </li>
                          ),
                        )}
                      </ul>
                    ) : (
                      <p className="mt-2 text-sm text-emerald-700">
                        No deterministic hygiene red flags detected in the pasted sample. Still
                        confirm full-table volume and edge cases before fixed pricing.
                      </p>
                    )}

                    {csv_profile.grain_verification_notes.length > 0 && (
                      <div className="mt-4 pt-4 border-t border-slate-200">
                        <h4 className="text-xs font-semibold text-slate-500">
                          Table Grain Verification Notes
                        </h4>
                        <ul className="mt-2 space-y-1.5 text-xs font-mono text-slate-700">
                          {csv_profile.grain_verification_notes.map((note, idx) => (
                            <li key={idx}>{note}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                ) : (
                  /* Pre-Quote Data Request Checklist (ONLY when csv_provided === false) */
                  <div className="pt-2">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="text-xs font-semibold text-slate-500">
                        Pre-Quote Data Request Checklist (No CSV Provided)
                      </h3>
                      <span className="text-xs font-mono text-amber-800">
                        0 hygiene issues assumed
                      </span>
                    </div>
                    <ul className="mt-2.5 space-y-2 text-sm text-slate-800">
                      {llm_audit.card_2_hygiene_and_pricing_audit.data_request_checklist.map(
                        (item, idx) => (
                          <li key={idx} className="flex items-start gap-2.5 leading-relaxed">
                            <span
                              aria-hidden="true"
                              className="text-slate-400 font-mono text-xs mt-0.5 shrink-0"
                            >
                              [ ]
                            </span>
                            <span>{item}</span>
                          </li>
                        ),
                      )}
                    </ul>
                  </div>
                )}

                {/* Hidden Effort Drivers */}
                {llm_audit.card_2_hygiene_and_pricing_audit.hidden_effort_drivers.length > 0 && (
                  <div className="pt-5 border-t border-slate-200">
                    <h3 className="text-xs font-semibold text-slate-500">
                      Hidden Effort Drivers &amp; Scope Multipliers
                    </h3>
                    <ul className="mt-2.5 space-y-2 text-sm text-slate-800">
                      {llm_audit.card_2_hygiene_and_pricing_audit.hidden_effort_drivers.map(
                        (driver, idx) => (
                          <li key={idx} className="flex items-start gap-2.5 leading-relaxed">
                            <span
                              aria-hidden="true"
                              className="text-slate-400 font-mono text-xs mt-0.5 shrink-0"
                            >
                              —
                            </span>
                            <span>{driver}</span>
                          </li>
                        ),
                      )}
                    </ul>
                  </div>
                )}
              </article>

              {/* CARD 3: Client Discovery Reply */}
              <article className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col gap-4">
                <div className="border-b border-slate-200 pb-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-mono text-slate-500">Card 3</p>
                    <h2 className="text-lg font-bold text-slate-900 mt-0.5">
                      Client Discovery Reply
                    </h2>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={`text-xs font-mono tabular-nums font-semibold ${
                        replyWordCount > 150 ? 'text-red-700' : 'text-slate-600'
                      }`}
                    >
                      {replyWordCount} / 150 words
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyText(editableReply, 'reply')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {copiedReply ? (
                        <>
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          Copy Reply
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <textarea
                  aria-label="Editable client discovery reply"
                  rows={6}
                  value={editableReply}
                  onChange={(e) => setEditableReply(e.target.value)}
                  className="w-full rounded-md border border-slate-200 bg-slate-50/60 px-4 py-3 text-sm text-slate-900 leading-relaxed focus:bg-white focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15 resize-y"
                />
                <p className="text-xs text-slate-500">
                  Ready to paste into email, Slack, or Upwork. Lightly editable above before
                  copying.
                </p>
              </article>
            </>
          ) : (
            /* Deterministic-Only Executive Summary (Offline / Blocked / Error Fallback) */
            <article className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col gap-6">
              <div className="border-b border-slate-200 pb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-mono text-slate-500">Local-First Engine Output</p>
                  <h2 className="text-lg font-bold text-slate-900 mt-0.5">
                    Deterministic Audit Summary
                  </h2>
                </div>
                <RiskLabel level={csv_profile.deterministic_risk_estimate} />
              </div>

              {/* Recurring / Automation Check */}
              <div>
                <h3 className="text-xs font-semibold text-slate-500">
                  Recurring / Automation Pre-Scan
                </h3>
                {recurring_scan.detected ? (
                  <div className="mt-2 border border-amber-300 bg-amber-50 rounded-md p-4 text-xs text-amber-950 leading-relaxed">
                    <div className="font-semibold">
                      Phase 1 vs. Phase 2 Split Required — Keywords detected:{' '}
                      <span className="font-mono">{recurring_scan.matched_keywords.join(', ')}</span>
                    </div>
                    <p className="mt-1">
                      Isolate ongoing refresh, sync, or ETL maintenance into a separate Phase 2
                      retainer rather than bundling into a fixed-price Phase 1 build.
                    </p>
                  </div>
                ) : (
                  <p className="mt-1.5 text-sm text-slate-700">
                    No recurring or scheduled automation keywords detected in the client message.
                  </p>
                )}
              </div>

              {/* CSV Hygiene Red Flags */}
              <div className="pt-5 border-t border-slate-200">
                <h3 className="text-xs font-semibold text-slate-500">
                  Deterministic CSV Hygiene Findings
                </h3>
                {!csv_profile.csv_provided ? (
                  <p className="mt-2 text-sm text-slate-700">
                    No CSV snippet was provided (<span className="font-mono">csv_provided = false</span>
                    ). Pricing risk is locked to <span className="font-mono font-semibold">UNVERIFIED</span>{' '}
                    with zero assumed hygiene issues until sample data is inspected.
                  </p>
                ) : csv_profile.hygiene_red_flags.length > 0 ? (
                  <ul className="mt-2.5 space-y-2 text-sm text-slate-800">
                    {csv_profile.hygiene_red_flags.map((flag, idx) => (
                      <li key={idx} className="flex items-start gap-2.5 leading-relaxed">
                        <span
                          aria-hidden="true"
                          className="text-red-700 font-mono text-xs mt-0.5 shrink-0"
                        >
                          !
                        </span>
                        <span>{flag}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-sm text-emerald-700">
                    No deterministic hygiene issues flagged across {csv_profile.total_rows_profiled}{' '}
                    profiled rows.
                  </p>
                )}

                {csv_profile.grain_verification_notes.length > 0 && (
                  <div className="mt-4 pt-4 border-t border-slate-200">
                    <h4 className="text-xs font-semibold text-slate-500">
                      Table Grain Notes (&le; 25-row sample)
                    </h4>
                    <ul className="mt-2 space-y-1 text-xs font-mono text-slate-700">
                      {csv_profile.grain_verification_notes.map((n, idx) => (
                        <li key={idx}>{n}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </article>
          )}
        </>
      )}

      {/* TAB 2: DETERMINISTIC PROFILER & SCRUBBED PAYLOAD INSPECTOR */}
      {activeTab === 'deterministic' && (
        <div className="flex flex-col gap-6">
          {/* Column Profile Matrix */}
          <article className="bg-white border border-slate-200 rounded-lg p-6">
            <div className="border-b border-slate-200 pb-4 flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Deterministic CSV Column Profile
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {csv_profile.csv_provided
                    ? `Profiled all ${csv_profile.total_rows_profiled} data rows locally (${csv_profile.delimiter_label}); ${csv_profile.rows_sent_to_llm} scrubbed rows eligible for LLM context.`
                    : 'No CSV snippet was supplied for this audit.'}
                </p>
              </div>
              {csv_profile.truncated_for_llm && (
                <span className="text-xs font-mono font-semibold text-amber-800">
                  20-row LLM payload cap active
                </span>
              )}
            </div>

            {csv_profile.csv_provided ? (
              <div className="mt-4 overflow-x-auto border border-slate-200 rounded-md">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2.5 px-3 font-semibold">Column</th>
                      <th className="py-2.5 px-3 font-semibold">Type</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Non-Null</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Null / Sentinel</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Unique</th>
                      <th className="py-2.5 px-3 font-semibold">Diagnostics</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 align-top">
                    {csv_profile.columns.map((col) => (
                      <tr key={col.index} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                          {col.name}
                          {col.is_id_like && (
                            <span className="ml-1.5 font-normal text-slate-500">(ID)</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap">
                          {col.inferred_type}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-right text-slate-800">
                          {col.non_null_count}
                        </td>
                        <td
                          className={`py-2.5 px-3 font-mono tabular-nums text-right ${
                            col.null_or_sentinel_count > 0
                              ? 'text-amber-700 font-semibold'
                              : 'text-slate-500'
                          }`}
                        >
                          {col.null_or_sentinel_count}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-right text-slate-800">
                          {col.unique_count}
                        </td>
                        <td className="py-2.5 px-3 text-slate-700 min-w-[220px]">
                          {col.issues.length > 0 ? (
                            <ul className="space-y-1">
                              {col.issues.map((issue, idx) => (
                                <li key={idx} className="text-red-700">
                                  {issue}
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <span className="text-emerald-700">Nominal</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="mt-4 text-sm text-slate-600">
                Attach a sample CSV snippet on the left to inspect per-column nulls, key integrity,
                date formats, currency normalization, and Excel export artifacts.
              </p>
            )}
          </article>

          {/* Two-Tier PII/PHI Scrubbing Audit & Outbound Payload Inspector */}
          <article className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col gap-5">
            <div className="border-b border-slate-200 pb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                <h2 className="text-base font-bold text-slate-900">
                  Pre-Flight PII / PHI Scrubbing Audit
                </h2>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                Strict HIPAA: {scrub_report.strict_hipaa_mode ? 'ON' : 'OFF'} ·{' '}
                {scrub_report.unique_entities_mapped} unique entities tokenized
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 font-mono tabular-nums">
              {[
                { label: 'SSN (T1)', value: scrub_report.tier1_counts.ssn, tier1: true },
                { label: 'MBI (T1)', value: scrub_report.tier1_counts.mbi, tier1: true },
                { label: 'Names', value: scrub_report.tier2_counts.name, tier1: false },
                { label: 'Emails', value: scrub_report.tier2_counts.email, tier1: false },
                { label: 'Phones', value: scrub_report.tier2_counts.phone, tier1: false },
                { label: 'Addresses', value: scrub_report.tier2_counts.address, tier1: false },
                { label: 'DOBs', value: scrub_report.tier2_counts.dob, tier1: false },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="border border-slate-200 rounded-md px-3 py-2.5 bg-slate-50/50"
                >
                  <div className="text-[11px] text-slate-500">{stat.label}</div>
                  <div
                    className={`mt-1 text-base font-semibold ${
                      stat.tier1 && stat.value > 0
                        ? 'text-red-700'
                        : stat.value > 0
                          ? 'text-slate-900'
                          : 'text-slate-400'
                    }`}
                  >
                    {stat.value}
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-4">
              <div>
                <h3 className="text-xs font-semibold text-slate-600 mb-1.5">
                  Scrubbed Client Message (Exact Outbound Text)
                </h3>
                <pre className="p-3.5 rounded-md border border-slate-200 bg-slate-50 text-xs font-mono text-slate-800 whitespace-pre-wrap overflow-x-auto leading-relaxed">
                  {scrub_report.scrubbed_client_message}
                </pre>
              </div>
              {csv_profile.csv_provided && (
                <div>
                  <h3 className="text-xs font-semibold text-slate-600 mb-1.5">
                    Scrubbed CSV Preview (First {csv_profile.rows_sent_to_llm} of{' '}
                    {csv_profile.total_rows_profiled} Data Rows)
                  </h3>
                  <pre className="p-3.5 rounded-md border border-slate-200 bg-slate-50 text-xs font-mono text-slate-800 whitespace-pre overflow-x-auto leading-relaxed">
                    {scrub_report.scrubbed_csv_for_llm}
                  </pre>
                </div>
              )}
            </div>
          </article>
        </div>
      )}

      {/* TAB 3: RAW STRICT JSON */}
      {activeTab === 'json' && (
        <article className="bg-white border border-slate-200 rounded-lg p-6">
          <div className="border-b border-slate-200 pb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">Strict Schema JSON Output</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {llm_audit
                  ? 'Post-override validated 3-card JSON payload.'
                  : 'Deterministic audit JSON (no LLM output generated).'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleCopyText(rawJsonText, 'json')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 border border-slate-300 rounded-md hover:bg-slate-50 transition-colors cursor-pointer"
              >
                {copiedJson ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                    Copied JSON
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    Copy JSON
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleDownloadJson}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Download
              </button>
            </div>
          </div>

          <pre className="mt-4 p-4 rounded-md border border-slate-200 bg-slate-950 text-slate-100 text-xs font-mono overflow-x-auto leading-relaxed max-h-[680px]">
            {rawJsonText}
          </pre>
        </article>
      )}
    </section>
  );
}
