import { useRef, useState } from 'react';
import { AuditReportView } from './components/AuditReportView.tsx';
import { CsvRulesPanel } from './components/CsvRulesPanel.tsx';
import { IntakePanel } from './components/IntakePanel.tsx';
import { TopBar, type ActiveSection } from './components/TopBar.tsx';
import { UtilityPanel } from './components/UtilityPanel.tsx';
import { SAMPLE_SCENARIOS } from './lib/sampleScenarios.ts';
import type { AuditApiResponse, SampleScenario } from './lib/types.ts';

interface HistoryEntry {
  id: string;
  label: string;
  timestamp: string;
  response: AuditApiResponse;
  clientMessage: string;
  csvSnippet: string;
  strictHipaaMode: boolean;
}

export default function App() {
  const [activeSection, setActiveSection] = useState<ActiveSection>('auditor');
  const [clientMessage, setClientMessage] = useState<string>('');
  const [csvSnippet, setCsvSnippet] = useState<string>('');
  const [strictHipaaMode, setStrictHipaaMode] = useState<boolean>(true);
  const [activeScenarioId, setActiveScenarioId] = useState<string | null>(null);

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [auditResult, setAuditResult] = useState<AuditApiResponse | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);

  const messageInputRef = useRef<HTMLTextAreaElement | null>(null);

  const executeAudit = async (
    message: string,
    csv: string,
    strictMode: boolean,
    labelHint?: string,
  ) => {
    if (!message.trim()) return;

    setIsLoading(true);
    setRequestError(null);
    setActiveSection('auditor');

    try {
      const response = await fetch('/api/audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_message: message,
          csv_snippet: csv,
          strict_hipaa_mode: strictMode,
        }),
      });

      const payload = (await response.json()) as AuditApiResponse & { error?: string };

      if (!response.ok) {
        setRequestError(payload.error ?? 'Audit endpoint returned an error.');
        setAuditResult(null);
        return;
      }

      setAuditResult(payload);

      const firstLine = message
        .split('\n')
        .map((l) => l.trim())
        .find((l) => l.length > 10);
      const entryLabel =
        labelHint ?? (firstLine ? firstLine.slice(0, 68) : 'Client Scope Audit');

      setHistory((prev) => [
        {
          id: payload.audit_id,
          label: entryLabel,
          timestamp: payload.timestamp_iso,
          response: payload,
          clientMessage: message,
          csvSnippet: csv,
          strictHipaaMode: strictMode,
        },
        ...prev.slice(0, 14),
      ]);
    } catch {
      setRequestError(
        'Could not reach the local audit server. Ensure the server is running and try again.',
      );
      setAuditResult(null);
    } finally {
      setIsLoading(false);
    }
  };

  const handleLoadScenario = (scenario: SampleScenario) => {
    setActiveScenarioId(scenario.id);
    setClientMessage(scenario.client_message);
    setCsvSnippet(scenario.csv_snippet);
    setStrictHipaaMode(scenario.strict_hipaa_default);
    setRequestError(null);
    setAuditResult(null);
    setActiveSection('auditor');
  };

  const handleNewAudit = () => {
    setActiveScenarioId(null);
    setClientMessage('');
    setCsvSnippet('');
    setStrictHipaaMode(true);
    setRequestError(null);
    setAuditResult(null);
    setActiveSection('auditor');
    setTimeout(() => messageInputRef.current?.focus(), 20);
  };

  const handleDisableStrictAndRerun = () => {
    setStrictHipaaMode(false);
    const matchedScenario = SAMPLE_SCENARIOS.find((s) => s.id === activeScenarioId);
    void executeAudit(
      clientMessage,
      csvSnippet,
      false,
      matchedScenario ? `${matchedScenario.label} (Masked)` : undefined,
    );
  };

  const handleRestoreHistory = (entryId: string) => {
    const entry = history.find((h) => h.id === entryId);
    if (!entry) return;
    setClientMessage(entry.clientMessage);
    setCsvSnippet(entry.csvSnippet);
    setStrictHipaaMode(entry.strictHipaaMode);
    setAuditResult(entry.response);
    setRequestError(null);
    setActiveScenarioId(null);
  };

  const currentScenarioLabel = SAMPLE_SCENARIOS.find((s) => s.id === activeScenarioId)?.label;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <TopBar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        onNewAudit={handleNewAudit}
        historyCount={history.length}
      />

      <main id="auditor" className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {activeSection === 'rules' ? (
          <CsvRulesPanel onClose={() => setActiveSection('auditor')} />
        ) : activeSection !== 'auditor' ? (
          <UtilityPanel
            section={activeSection}
            onClose={() => setActiveSection('auditor')}
            onSelectScenario={handleLoadScenario}
            history={history}
            onRestoreHistory={handleRestoreHistory}
            onClearHistory={() => setHistory([])}
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5">
              <IntakePanel
                clientMessage={clientMessage}
                onClientMessageChange={(val) => {
                  setClientMessage(val);
                  if (activeScenarioId) setActiveScenarioId(null);
                }}
                csvSnippet={csvSnippet}
                onCsvSnippetChange={(val) => {
                  setCsvSnippet(val);
                  if (activeScenarioId) setActiveScenarioId(null);
                }}
                strictHipaaMode={strictHipaaMode}
                onStrictHipaaModeChange={setStrictHipaaMode}
                activeScenarioId={activeScenarioId}
                onLoadScenario={handleLoadScenario}
                onRunAudit={() =>
                  void executeAudit(
                    clientMessage,
                    csvSnippet,
                    strictHipaaMode,
                    currentScenarioLabel,
                  )
                }
                isLoading={isLoading}
                messageInputRef={messageInputRef}
              />
            </div>

            <div className="lg:col-span-7">
              <AuditReportView
                result={auditResult}
                isLoading={isLoading}
                requestError={requestError}
                onEditInputs={() => messageInputRef.current?.focus()}
                onDisableStrictAndRerun={handleDisableStrictAndRerun}
                onLoadDefaultSample={() => handleLoadScenario(SAMPLE_SCENARIOS[0])}
              />
            </div>
          </div>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white mt-auto">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <span>Galenson Consulting — Client Scope &amp; Risk Auditor</span>
          <span>Local-first deterministic profiling · Server-side PII/PHI scrubbing · In-memory session only</span>
        </div>
      </footer>
    </div>
  );
}
