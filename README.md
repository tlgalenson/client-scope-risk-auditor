# Client Scope & Risk Auditor — Galenson Consulting

A local-first, privacy-hardened pre-quote auditing workbench built for freelance and boutique data analytics practices. It eliminates fixed-price underquoting on dirty data and translates vague client requirements into concrete scope, metric definitions, and Phase 1 / Phase 2 commercial boundaries **before writing a single line of SQL or Python**.

> **Live Demo (No Setup Required):** [**client-scope-risk-auditor.onrender.com**](https://client-scope-risk-auditor.onrender.com/)  
> Runs in zero-cost Portfolio Demo Mode—click any of the 4 built-in sample scenarios to test live CSV profiling, HIPAA/PII scrubbing, and 3-card scope audits directly in your browser. *(Hosted on Render's free tier; initial load may take 30–50 seconds to wake up if idle.)*

---

## Why This Exists

Data analytics projects rarely blow their budgets because the SQL or BI charts were hard—they blow their budgets because:
1. **"Clean" client exports aren't clean** (Excel-truncated IDs, embedded `Total` footer rows, mixed `MM/DD` vs. `DD/MM` dates, accounting parentheses, and fragmented person/entity names).
2. **Ongoing automation gets bundled into one-off fixed prices** ("just add a quick weekly sync").
3. **Vague business asks** ("better visibility into customer health") hide missing source columns, unverified join keys, and undefined KPI formulas.

**Client Scope & Risk Auditor** runs a deterministic local profiler and two-tier HIPAA/PII scrubber on raw client briefs and 10–20 row data snippets first, then synthesizes a strict 3-card commercial audit.

> **Companion Tool:** Use this auditor to *diagnose data risk and quote accurately*, paired with [`standalone-csv-cleaner`](https://github.com/tlgalenson/standalone-csv-cleaner) to execute full production file cleaning and transformations.

---

## Key Capabilities

### 1. Two-Tier Pre-Flight PII / HIPAA Guardrails
All scrubbing runs locally/server-side **before** any text or CSV sample leaves the server:
- **Tier 1 — Regulated PHI Gate (SSNs & 11-Character Medicare MBIs):** Strict HIPAA/PHI Mode (enabled by default) hard-blocks external AI API calls whenever SSNs or CMS Medicare Beneficiary Identifiers are detected in either input. Toggling Strict Mode off deterministically masks them into `[SSN_1]` / `[MBI_1]`.
- **Tier 2 — Cardinality-Preserving PII Masking:** Names, emails, phone numbers, street addresses, and DOBs are mapped deterministically to anonymous tokens (`[NAME_1]`, `[EMAIL_1]`, etc.) while keeping nulls and sentinels intact so duplicate and missingness patterns survive scrubbing.
- **20-Row Payload Cap:** All pasted rows are profiled deterministically locally; at most the first 20 scrubbed rows plus the deterministic summary are sent to the model.

### 2. Deterministic CSV Hygiene Profiler
- **Auto-Delimiter & Structure:** Supports comma (`,`), tab (`\t`), semicolon (`;`), and pipe (`|`) with RFC-4180 quote handling, headerless Row 1 detection, and ragged-row detection.
- **Excel Export Artifacts:** Flags embedded `Total`/`Grand Total`/`Summary` footer rows (excluding them from column type inference) and scientific-notation ID truncation (e.g., `1.04582E+11`).
- **Primary-Key Candidate Filtering:** Excludes geographic, categorical, and date columns (`zip_code`, `state`, `status`, `category`, `type`, `date`, etc.) from PK violations—evaluating uniqueness only on true entity identifiers (`_id`, `id`, `_key`, `_num`, `number`, or transactional `code` columns). Checks geographic columns strictly for formatting consistency (e.g., 5-digit ZIP vs. ZIP+4) and nulls.
- **Person & Entity Fragmentation:** Clusters human-name and entity columns (`tech_name`, `employee`, `rep`, `customer`, `vendor`, `company_name`) to detect punctuation/whitespace variants (`Sarah_K` vs. `Sarah K.`), legal-suffix variants (`Redwood Logistics` vs. `Redwood Logistics LLC`), and initial-plus-surname collisions (`Mike R.` vs. `M. Reynolds`), requiring an entity-mapping lookup table in Phase 1.
- **Dates, Currency & Casing:** Detects mixed/ambiguous `MM/DD` vs. `DD/MM` dates, evaluates numeric/currency consistency only on columns with ≥50% numeric-like values, and detects low-cardinality casing/whitespace drift.

### 3. Hybrid Scope Translation & Anti-Hallucination Overrides
- **Recurring / Automation Pre-Scan:** Automatically detects recurring triggers (`weekly`, `daily`, `monthly`, `automate`, `sync`, `etl`, `pipeline`, `retainer`, etc.) and enforces a **Phase 1 (One-Time Build) vs. Phase 2 (Retainer)** commercial split.
- **Strict 3-Card Output:**
  1. **Card 1 — Reframed Scope & Metric Definitions** (with Non-KPI Deliverable/Acceptance Criteria fallback for pure data engineering or ML requests)
  2. **Card 2 — Data Hygiene & Pricing Risk Audit** (with Quote Guardrail & Hidden Effort Drivers)
  3. **Card 3 — Client Discovery Reply** (strictly under 150 words, ready to send)
- **Hard Post-LLM Overrides:** When no CSV is provided, code enforces `pricing_risk_level = "UNVERIFIED"` and `observed_hygiene_red_flags = []` so data issues can never be hallucinated. Semantic deduplication ensures each distinct finding appears once.

---

## Architecture

```
Browser (React 19 + Vite + Tailwind CSS v4)
   │  POST /api/audit { client_message, csv_snippet, strict_hipaa_mode }
   ▼
Express Server (server.ts — Port 3000)
   ├── 1. Deterministic CSV Profiler (src/lib/csvProfiler.ts)
   ├── 2. Recurring Trigger Pre-Scan (src/lib/recurringScanner.ts)
   ├── 3. Two-Tier PII / HIPAA Scrubber (src/lib/scrubber.ts)
   │       └── Hard-blocks external AI call if Tier 1 PHI detected & Strict Mode ON
   └── 4. Scope Synthesis
           ├── Live Mode: Server-side Gemini API (@google/genai) + Post-LLM Overrides
           ├── Demo Mode: Pre-recorded 3-card showcase outputs for 4 built-in briefs ($0 cost)
           └── Offline Mode: Clean deterministic-only audit when no API key is configured
```

---

## Running Locally

### Prerequisites
- Node.js 20+ (Node 22 recommended)

### Quick Start (Zero-Cost Demo & Local Deterministic Mode)
No API key is required to explore the full UI, built-in sample scenarios, deterministic CSV profiler, recurring-trigger scanner, and HIPAA/PII scrubber:

```bash
git clone https://github.com/tlgalenson/client-scope-risk-auditor.git
cd client-scope-risk-auditor
npm install
cp .env.example .env
npm run dev
```

Open **http://localhost:3000** in your browser.

### Enabling Live AI Scope Translation (Optional)
Add your own Gemini API key to `.env` (kept strictly server-side, never exposed to the browser):

```env
GEMINI_API_KEY="your-gemini-api-key"
PORTFOLIO_DEMO_MODE="false"
```

### Public Portfolio Deployment (Zero API Billing)
If you deploy a public live demo for recruiters or clients, set:

```env
PORTFOLIO_DEMO_MODE="true"
```

In `PORTFOLIO_DEMO_MODE`, all 4 built-in sample scenarios run live deterministic profiling + live PII/HIPAA scrubbing and return pre-recorded 3-card showcase audits at **$0 external API cost**, while custom briefs run full local deterministic audits without hitting your API key.

### Optional Google Drive Rules Export
The **CSV Rules** view supports one-click **Copy Markdown** and **Download `.md`** out of the box. To optionally enable **Save to Google Drive**, copy `firebase-applet-config.example.json` to `firebase-applet-config.json` and fill in your own Firebase Web Auth + Google OAuth client (`drive.file` scope).

---

## Built-In Sample Scenarios

1. **Dirty E-Commerce + Weekly Sync** — Mixed dates, currency drift, duplicate/null IDs, Excel scientific notation, embedded `Total` footer row, PII masking, and Phase 1 / Phase 2 retainer split.
2. **Healthcare Claims (HIPAA Test)** — Triggers the live Tier 1 Strict HIPAA block on SSNs and 11-character Medicare MBIs before any external call, with one-click toggle to mask & proceed.
3. **Vague Brief (No CSV)** — Demonstrates the `UNVERIFIED` pricing risk override, zero hallucinated hygiene flags, and populated Pre-Quote Data Request Checklist.
4. **CRM Deduplication & Migration** — Pure data engineering engagement demonstrating Deliverable / Acceptance Criteria fallback and `company_name` entity fragmentation detection.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Lucide Icons
- **Backend:** Express, Node.js, TypeScript (`tsx`)
- **AI Integration:** `@google/genai` (strict JSON `responseSchema`, server-side only)
- **Privacy & Export:** Custom local RFC-4180 profiler, Union-Find entity clustering, deterministic tokenizer, optional Firebase Auth + Google Drive v3 API

---

## License

MIT License — see [LICENSE](./LICENSE).
