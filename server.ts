import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { findDemoAuditSnapshot } from './src/lib/demoAuditSnapshots.ts';
import { profileCsvSnippet } from './src/lib/csvProfiler.ts';
import { scanRecurringTriggers } from './src/lib/recurringScanner.ts';
import { runTwoTierPiiScrubber } from './src/lib/scrubber.ts';
import type { AuditApiResponse } from './src/lib/types.ts';
import { runGeminiScopeAudit } from './server/geminiAudit.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT ?? 3000);
const IS_PROD = process.env.NODE_ENV === 'production';
const PORTFOLIO_DEMO_MODE =
  String(process.env.PORTFOLIO_DEMO_MODE ?? '').toLowerCase() === 'true';

const MAX_MESSAGE_CHARS = 40_000;
const MAX_CSV_CHARS = 500_000;

async function startServer(): Promise<void> {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/audit', async (req, res) => {
    try {
      const body = req.body as Record<string, unknown> | null;
      if (!body || typeof body !== 'object') {
        res.status(400).json({ error: 'Invalid JSON request body.' });
        return;
      }

      const clientMessage =
        typeof body.client_message === 'string' ? body.client_message : '';
      const csvSnippet =
        typeof body.csv_snippet === 'string' ? body.csv_snippet : '';
      const strictHipaaMode =
        typeof body.strict_hipaa_mode === 'boolean' ? body.strict_hipaa_mode : true;

      if (!clientMessage.trim()) {
        res.status(400).json({ error: 'client_message is required.' });
        return;
      }

      if (clientMessage.length > MAX_MESSAGE_CHARS) {
        res.status(400).json({
          error: `client_message exceeds maximum length of ${MAX_MESSAGE_CHARS.toLocaleString()} characters.`,
        });
        return;
      }

      if (csvSnippet.length > MAX_CSV_CHARS) {
        res.status(400).json({
          error: `csv_snippet exceeds maximum length of ${MAX_CSV_CHARS.toLocaleString()} characters.`,
        });
        return;
      }

      // 1. Local-first deterministic processing (ALWAYS runs before any external LLM call)
      const csvProfile = profileCsvSnippet(csvSnippet);
      const recurringScan = scanRecurringTriggers(clientMessage);
      const scrubReport = runTwoTierPiiScrubber(clientMessage, csvSnippet, strictHipaaMode);

      const baseResponse: Omit<AuditApiResponse, 'llm_status' | 'llm_audit' | 'llm_error'> = {
        audit_id: crypto.randomUUID().slice(0, 8),
        timestamp_iso: new Date().toISOString(),
        scrub_report: scrubReport,
        csv_profile: csvProfile,
        recurring_scan: recurringScan,
      };

      // 2. Strict HIPAA/PHI Tier 1 Gate: block external LLM call if SSN/MBI detected while Strict Mode is ON
      if (scrubReport.blocked_by_strict_hipaa) {
        const response: AuditApiResponse = {
          ...baseResponse,
          llm_status: 'BLOCKED_HIPAA',
          llm_audit: null,
        };
        res.json(response);
        return;
      }

      // 3. Portfolio Demo Mode (when explicitly enabled for public zero-cost showcase deployments)
      if (PORTFOLIO_DEMO_MODE) {
        const demoSnapshot = findDemoAuditSnapshot(clientMessage, csvSnippet);
        if (demoSnapshot) {
          const response: AuditApiResponse = {
            ...baseResponse,
            llm_status: 'DEMO_SHOWCASE',
            llm_audit: demoSnapshot,
          };
          res.json(response);
          return;
        }
        const response: AuditApiResponse = {
          ...baseResponse,
          llm_status: 'OFFLINE_NO_KEY',
          llm_audit: null,
        };
        res.json(response);
        return;
      }

      // 4. External LLM Audit using ONLY scrubbed text + deterministic summary (graceful offline/demo fallback if no key)
      const llmOutcome = await runGeminiScopeAudit(scrubReport, csvProfile, recurringScan);

      if (llmOutcome.status === 'COMPLETED') {
        const response: AuditApiResponse = {
          ...baseResponse,
          llm_status: 'COMPLETED',
          llm_audit: llmOutcome.result,
        };
        res.json(response);
        return;
      }

      if (llmOutcome.status === 'OFFLINE_NO_KEY') {
        const demoSnapshot = findDemoAuditSnapshot(clientMessage, csvSnippet);
        if (demoSnapshot) {
          const response: AuditApiResponse = {
            ...baseResponse,
            llm_status: 'DEMO_SHOWCASE',
            llm_audit: demoSnapshot,
          };
          res.json(response);
          return;
        }
        const response: AuditApiResponse = {
          ...baseResponse,
          llm_status: 'OFFLINE_NO_KEY',
          llm_audit: null,
        };
        res.json(response);
        return;
      }

      const response: AuditApiResponse = {
        ...baseResponse,
        llm_status: 'ERROR',
        llm_error: llmOutcome.error,
        llm_audit: null,
      };
      res.json(response);
    } catch {
      res.status(500).json({
        error: 'Unexpected error while running the scope and risk audit.',
      });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexPath = path.resolve(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Galenson Consulting Scope Auditor listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
