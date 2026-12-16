import { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  HardDriveUpload,
  Loader2,
  LogOut,
  X,
} from 'lucide-react';
import {
  buildCsvRulesHtml,
  buildCsvRulesMarkdown,
  CSV_RULES_SECTIONS,
} from '../lib/csvRulesSpec.ts';
import {
  initGoogleDriveAuth,
  isGoogleDriveConfigured,
  saveRulesToGoogleDrive,
  signInWithGoogleForDrive,
  signOutFromGoogle,
  type DriveSaveFormat,
  type SavedDriveFile,
} from '../lib/googleDrive.ts';

interface CsvRulesPanelProps {
  onClose: () => void;
}

export function CsvRulesPanel({ onClose }: CsvRulesPanelProps) {
  const [user, setUser] = useState<User | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [fileTitle, setFileTitle] = useState(
    'Galenson Consulting — CSV Analysis & Cleaning Rules',
  );
  const [saveFormat, setSaveFormat] = useState<DriveSaveFormat>('google-doc');
  const [confirmingSave, setConfirmingSave] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedFile, setSavedFile] = useState<SavedDriveFile | null>(null);
  const [copiedMd, setCopiedMd] = useState(false);

  const markdownDoc = useMemo(() => buildCsvRulesMarkdown(), []);
  const htmlDoc = useMemo(() => buildCsvRulesHtml(), []);

  useEffect(() => {
    const unsubscribe = initGoogleDriveAuth(
      (signedInUser) => {
        setUser(signedInUser);
        setIsConnected(true);
      },
      () => {
        setUser(null);
        setIsConnected(false);
      },
    );
    return () => unsubscribe();
  }, []);

  const handleGoogleSignIn = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    setSaveError(null);
    try {
      const res = await signInWithGoogleForDrive();
      setUser(res.user);
      setIsConnected(true);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Google sign-in was cancelled or failed.';
      setAuthError(msg);
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleGoogleSignOut = async () => {
    await signOutFromGoogle();
    setUser(null);
    setIsConnected(false);
    setConfirmingSave(false);
    setSavedFile(null);
  };

  const handleConfirmSaveToDrive = async () => {
    setIsSaving(true);
    setSaveError(null);
    setSavedFile(null);
    try {
      const created = await saveRulesToGoogleDrive({
        title: fileTitle,
        format: saveFormat,
        markdownContent: markdownDoc,
        htmlContent: htmlDoc,
      });
      setSavedFile(created);
      setConfirmingSave(false);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not save file to Google Drive.';
      setSaveError(msg);
      if (/expired|sign in/i.test(msg)) {
        setIsConnected(false);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleCopyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(markdownDoc);
      setCopiedMd(true);
      setTimeout(() => setCopiedMd(false), 1800);
    } catch {
      // Ignore restricted clipboard errors
    }
  };

  const handleDownloadMarkdown = () => {
    const blob = new Blob([markdownDoc], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const cleanName = (fileTitle.trim() || 'csv-cleaning-rules')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    a.href = url;
    a.download = `${cleanName || 'csv-cleaning-rules'}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const totalRulesCount = CSV_RULES_SECTIONS.reduce((sum, s) => sum + s.rules.length, 0);

  return (
    <div className="flex flex-col gap-6">
      {/* Header + Export / Google Drive Controls */}
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <p className="text-xs font-mono text-slate-500 tabular-nums">
              {CSV_RULES_SECTIONS.length} Rule Groups · {totalRulesCount} Deterministic &amp; Privacy Rules
            </p>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 mt-1 text-balance">
              CSV Analysis &amp; Cleaning Rules Playbook
            </h1>
            <p className="text-sm text-slate-600 mt-1.5 max-w-3xl leading-relaxed">
              Complete specification of the deterministic profiling, cleaning, entity-resolution,
              and two-tier privacy rules used in this workbench—export as Markdown or save directly
              to Google Drive for your CSV cleaning app.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
            Back to Auditor
          </button>
        </div>

        {/* Save to Google Drive & Local Export Bar */}
        <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 flex flex-col gap-3">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="flex-1">
                <label
                  htmlFor="drive-file-title"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Document Name
                </label>
                <input
                  id="drive-file-title"
                  type="text"
                  value={fileTitle}
                  onChange={(e) => setFileTitle(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
                />
              </div>
              <div className="shrink-0">
                <span className="block text-xs font-semibold text-slate-700 mb-1">
                  Drive Format
                </span>
                <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-md h-[38px]">
                  <button
                    type="button"
                    onClick={() => setSaveFormat('google-doc')}
                    className={`px-3 py-1 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                      saveFormat === 'google-doc'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Google Doc
                  </button>
                  <button
                    type="button"
                    onClick={() => setSaveFormat('markdown')}
                    className={`px-3 py-1 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                      saveFormat === 'markdown'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Markdown (.md)
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleCopyMarkdown}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                {copiedMd ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                    Copied Markdown
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    Copy Markdown
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleDownloadMarkdown}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Download .md
              </button>
            </div>
          </div>

          {/* Google Drive Connection & Save Action */}
          <div className="lg:col-span-5 border border-slate-200 rounded-md p-4 bg-slate-50/70 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-900">Google Drive Export</span>
              {isConnected && user && (
                <button
                  type="button"
                  onClick={() => void handleGoogleSignOut()}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer whitespace-nowrap"
                >
                  <LogOut className="w-3 h-3" aria-hidden="true" />
                  Sign out
                </button>
              )}
            </div>

            {!isGoogleDriveConfigured() ? (
              <p className="text-xs text-slate-600 leading-relaxed">
                Google Drive export is optional in standalone GitHub clones. Use{' '}
                <strong className="font-semibold text-slate-800">Copy Markdown</strong> or{' '}
                <strong className="font-semibold text-slate-800">Download .md</strong> right now, or
                copy <span className="font-mono">firebase-applet-config.example.json</span> to{' '}
                <span className="font-mono">firebase-applet-config.json</span> with your own Google
                project to enable direct Drive saving.
              </p>
            ) : !isConnected ? (
              <>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Sign in with Google to save this CSV rules specification directly into your Google
                  Drive as a formatted Google Doc or Markdown file.
                </p>
                <div>
                  <button
                    type="button"
                    onClick={() => void handleGoogleSignIn()}
                    disabled={isSigningIn}
                    className="inline-flex items-center gap-2.5 px-4 py-2 bg-white text-slate-800 border border-slate-300 rounded-md text-xs font-semibold hover:bg-slate-50 active:bg-slate-100 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shadow-2xs"
                  >
                    <svg
                      className="w-4 h-4 shrink-0"
                      viewBox="0 0 48 48"
                      aria-hidden="true"
                    >
                      <path
                        fill="#EA4335"
                        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                      />
                      <path
                        fill="#4285F4"
                        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                      />
                      <path
                        fill="#34A853"
                        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                      />
                    </svg>
                    <span>{isSigningIn ? 'Signing in…' : 'Sign in with Google'}</span>
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="text-xs text-slate-600">
                  Signed in as{' '}
                  <span className="font-mono font-semibold text-slate-900">
                    {user?.email ?? user?.displayName ?? 'Google Account'}
                  </span>
                </div>

                {!confirmingSave ? (
                  <div>
                    <button
                      type="button"
                      onClick={() => {
                        setSaveError(null);
                        setConfirmingSave(true);
                      }}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <HardDriveUpload className="w-3.5 h-3.5" aria-hidden="true" />
                      Save to Google Drive
                    </button>
                  </div>
                ) : (
                  <div className="border border-slate-300 bg-white rounded-md p-3 flex flex-col gap-2.5">
                    <p className="text-xs text-slate-800 leading-relaxed">
                      Create new{' '}
                      <strong>
                        {saveFormat === 'google-doc' ? 'Google Doc' : 'Markdown (.md) file'}
                      </strong>{' '}
                      named <span className="font-mono">&ldquo;{fileTitle.trim() || 'CSV Rules'}&rdquo;</span>{' '}
                      in your Google Drive?
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleConfirmSaveToDrive()}
                        disabled={isSaving}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:bg-slate-400 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {isSaving ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                            Saving…
                          </>
                        ) : (
                          'Confirm Save'
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => setConfirmingSave(false)}
                        className="px-3 py-1.5 text-xs font-semibold text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 transition-colors cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}

            {authError && <p className="text-xs text-red-700">{authError}</p>}
            {saveError && <p className="text-xs text-red-700">{saveError}</p>}

            {savedFile && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 text-xs text-emerald-800">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
                  Saved &ldquo;{savedFile.name}&rdquo;
                </span>
                {savedFile.webViewLink && (
                  <a
                    href={savedFile.webViewLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline whitespace-nowrap"
                  >
                    Open in Drive
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Structured 7-Section Rulebook */}
      <div className="flex flex-col gap-6">
        {CSV_RULES_SECTIONS.map((section) => (
          <article
            key={section.number}
            className="bg-white border border-slate-200 rounded-lg p-6"
          >
            <div className="border-b border-slate-200 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                {section.number}. {section.title}
              </h2>
              <p className="text-xs text-slate-600 mt-1">{section.summary}</p>
            </div>

            <div className="mt-4 overflow-x-auto border border-slate-200 rounded-md">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold w-[22%]">Rule</th>
                    <th className="py-2.5 px-3 font-semibold w-[32%]">Detection Logic</th>
                    <th className="py-2.5 px-3 font-semibold w-[28%]">Cleaning Action</th>
                    <th className="py-2.5 px-3 font-semibold w-[18%]">Example</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 align-top text-slate-800">
                  {section.rules.map((rule) => (
                    <tr key={rule.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-3 font-semibold text-slate-900">{rule.name}</td>
                      <td className="py-3 px-3 leading-relaxed text-slate-700">
                        {rule.detection_logic}
                      </td>
                      <td className="py-3 px-3 leading-relaxed text-slate-700">
                        {rule.cleaning_action}
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] leading-relaxed text-slate-600">
                        {rule.example}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
