import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { isNonPkDimensionColumn, isPrimaryKeyCandidate } from '../src/lib/csvProfiler.ts';
import type {
  CsvProfileReport,
  LlmAuditResult,
  PricingRiskLevel,
  RecurringScanReport,
  ScrubReport,
  SupportStatus,
} from '../src/lib/types.ts';

const GEMINI_MODEL = 'gemini-4-hydrogen';

const SYSTEM_INSTRUCTION = `You are the Principal Data Analytics Consultant at Galenson Consulting. Your mission is to audit incoming client briefs and sample data snippets BEFORE quoting a fixed-price analytics, BI, SQL, Python, or data engineering engagement so the practice never underquotes dirty data or vague scope.

STRICT PRIVACY & COMPLIANCE RULES:
- NEVER echo, reconstruct, infer, or invent any personal or health identifiers (real names, emails, SSNs, Medicare MBIs, phone numbers, street addresses, or DOBs).
- Refer ONLY to column names (e.g., "customer_email", "tech_name", "patient_id") or abstract entity types.

ANALYTICAL & TRANSLATION RULES:
1. Underlying Business Decision: Identify the concrete operational or strategic action the stakeholder actually wants to take with this deliverable.
2. Reframe Vague Requests: Turn vague asks ("better visibility", "clean dashboard", "customer health") into concrete, answerable business questions and exact metric definitions.
3. Non-KPI Fallback: If the client's request is pure data engineering (cleaning, deduplication, merging, schema migration, ETL) or predictive ML rather than KPI reporting, populate "metric_definitions" with concrete Deliverable / Acceptance Criteria instead of forcing artificial KPI formulas (use "metric_name" for the deliverable/criterion title, "formula" for the concrete acceptance rule or verification test, "grain" for the output table/entity grain).
4. Recurring / Automation Phase Split: Whenever recurring, scheduled, automated, live, or ongoing refresh work is detected (either by the deterministic keyword pre-scan OR implied semantically), set "phase_split_required": true and cleanly isolate:
   - "phase_1_scope": One-time discovery, data cleaning, schema standardization, and initial baseline model/dashboard/deliverable (fixed-price candidate after data audit).
   - "phase_2_retainer_scope": Scheduled refreshes, automated ETL/sync pipelines, monitoring, and ongoing maintenance (separate monthly retainer — NEVER bundled into a one-off fixed price).
   If truly one-off with no recurring need, set "phase_split_required": false and leave "phase_2_retainer_scope" as an empty string "".
5. Primary-Key Candidate Filtering:
   - NEVER classify geographic, categorical, or date columns (including zip, zip_code, postal, state, city, status, category, type, or date) as primary keys or flag duplicate values in them as primary-key violations.
   - Only evaluate uniqueness and primary-key integrity on true entity-identifier columns explicitly ending in _id, id, _key, _num, number, or code paired with a transactional entity (e.g., ticket_id, invoice_id, order_num).
   - Treat repeated values in geographic or categorical columns as normal grouping dimensions, and only check them for formatting consistency (e.g., 5-digit ZIP vs. ZIP+4, state abbreviations vs. full names) and missing/null values.
6. Categorical & Person-Entity Fragmentation:
   - Whenever human-name or entity columns (e.g., tech_name, employee, rep, customer, vendor) show punctuation/whitespace variants or initial-plus-surname collisions in the deterministic summary, emit ONE clear "Entity Fragmentation Warning" in "observed_hygiene_red_flags" (referring only to column names, never real personal names), explicitly explain how uncleaned variants will split performance metrics across duplicate rows, and explicitly require building an entity-mapping lookup table inside "phase_1_scope".
7. Hidden Scope Multipliers: Explicitly inspect and flag missing BI tool / deliverable stack, unverified data source / access credentials, and unknown historical row volume or backfill requirements inside "scope_creep_and_missing_context_flags" and "hidden_effort_drivers".
8. No Hallucinated or Duplicated Hygiene Issues:
   - If csv_provided is false: set pricing_risk_level to "UNVERIFIED", observed_hygiene_red_flags to [], every metric support_status to "UNVERIFIED_NO_CSV", and populate data_request_checklist with the exact sample exports, schema definitions, and access confirmations needed before quoting.
   - If csv_provided is true: ground observed_hygiene_red_flags strictly in the deterministic profiler report and scrubbed sample rows, emit each distinct issue ONCE (do not repeat overlapping alerts for the same column/problem), set data_request_checklist to [], and assign pricing_risk_level ("LOW", "MEDIUM", or "HIGH") reflecting actual data cleaning and scope complexity.
9. Client Discovery Reply (card_3_discovery_reply.reply_text):
   - Write a crisp, senior, consultative reply from Galenson Consulting asking the highest-leverage clarifying questions before issuing a quote.
   - STRICTLY UNDER 150 WORDS (target 95–130 words). Plain professional prose, ready to paste into email/Slack/Upwork.`;

const AUDIT_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    card_1_reframed_metrics: {
      type: Type.OBJECT,
      properties: {
        underlying_business_decision: { type: Type.STRING },
        reframed_questions: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        metric_definitions: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              metric_name: { type: Type.STRING },
              formula: { type: Type.STRING },
              grain: { type: Type.STRING },
              required_columns: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              support_status: {
                type: Type.STRING,
                enum: [
                  'SUPPORTED',
                  'PARTIAL_NEEDS_RULES',
                  'MISSING_REQUIRED_FIELDS',
                  'UNVERIFIED_NO_CSV',
                ],
              },
              gap_note: { type: Type.STRING },
            },
            required: [
              'metric_name',
              'formula',
              'grain',
              'required_columns',
              'support_status',
              'gap_note',
            ],
          },
        },
        phase_split_required: { type: Type.BOOLEAN },
        phase_1_scope: { type: Type.STRING },
        phase_2_retainer_scope: { type: Type.STRING },
        scope_creep_and_missing_context_flags: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
      },
      required: [
        'underlying_business_decision',
        'reframed_questions',
        'metric_definitions',
        'phase_split_required',
        'phase_1_scope',
        'phase_2_retainer_scope',
        'scope_creep_and_missing_context_flags',
      ],
    },
    card_2_hygiene_and_pricing_audit: {
      type: Type.OBJECT,
      properties: {
        csv_provided: { type: Type.BOOLEAN },
        pricing_risk_level: {
          type: Type.STRING,
          enum: ['LOW', 'MEDIUM', 'HIGH', 'UNVERIFIED'],
        },
        observed_hygiene_red_flags: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        data_request_checklist: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        hidden_effort_drivers: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        quote_guardrail: { type: Type.STRING },
      },
      required: [
        'csv_provided',
        'pricing_risk_level',
        'observed_hygiene_red_flags',
        'data_request_checklist',
        'hidden_effort_drivers',
        'quote_guardrail',
      ],
    },
    card_3_discovery_reply: {
      type: Type.OBJECT,
      properties: {
        reply_text: { type: Type.STRING },
      },
      required: ['reply_text'],
    },
  },
  required: [
    'card_1_reframed_metrics',
    'card_2_hygiene_and_pricing_audit',
    'card_3_discovery_reply',
  ],
};

function enforceWordLimit(text: string, maxWords: number): string {
  const clean = text.trim();
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length <= maxWords) return clean;
  // Trim cleanly at sentence boundary if possible
  const truncated = words.slice(0, maxWords - 1).join(' ');
  const lastPunct = Math.max(
    truncated.lastIndexOf('.'),
    truncated.lastIndexOf('?'),
    truncated.lastIndexOf('!'),
  );
  if (lastPunct > truncated.length * 0.65) {
    return truncated.slice(0, lastPunct + 1);
  }
  return `${truncated}…`;
}

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'that',
  'this',
  'from',
  'into',
  'across',
  'rows',
  'row',
  'column',
  'columns',
  'detected',
  'found',
  'present',
  'values',
  'value',
  'data',
  'will',
  'before',
  'must',
  'are',
  'has',
  'have',
]);

type HygieneCategory =
  | 'headerless'
  | 'ragged_columns'
  | 'duplicate_rows'
  | 'footer_row'
  | 'scientific_notation'
  | 'entity_fragmentation'
  | 'pk_duplicate'
  | 'pk_null'
  | 'missing_null'
  | 'mixed_date'
  | 'ambiguous_date'
  | 'zip_postal_format'
  | 'state_format'
  | 'numeric_currency'
  | 'casing_drift'
  | 'general';

function classifyHygieneCategory(text: string): HygieneCategory {
  const s = text.toLowerCase();
  if (/headerless|verify column names|missing header/.test(s)) return 'headerless';
  if (/inconsistent column count|ragged|shifted column|unescaped delimiter/.test(s)) {
    return 'ragged_columns';
  }
  if (/exact duplicate row|duplicate row/.test(s)) return 'duplicate_rows';
  if (/footer row|total\/summary|grand total|summary row|embedded.*total/.test(s)) {
    return 'footer_row';
  }
  if (/scientific notation|e\+\d+|trailing digits/.test(s)) return 'scientific_notation';
  if (
    /entity fragmentation|fragmented entity|initial[- ]plus[- ]surname|entity[- ]mapping|split performance metrics/.test(
      s,
    )
  ) {
    return 'entity_fragmentation';
  }
  if (/primary key.*(?:duplicate|violation)|duplicate.*(?:identifier|primary key|pk\b)/.test(s)) {
    return 'pk_duplicate';
  }
  if (/primary key.*(?:null|missing|sentinel|integrity)|null.*(?:primary key|identifier)/.test(s)) {
    return 'pk_null';
  }
  if (/zip\+4|5-digit|postal\/zip|zip\s*format|stripped leading zero/.test(s)) {
    return 'zip_postal_format';
  }
  if (/2-letter abbreviation|full state name|geographic formatting/.test(s)) {
    return 'state_format';
  }
  if (/conflicting mm\/dd|ambiguous mm\/dd|mm\/dd.*dd\/mm|confirm source locale/.test(s)) {
    return 'ambiguous_date';
  }
  if (/mixed date format|inconsistent date|date format/.test(s)) return 'mixed_date';
  if (
    /numeric\/currency|currency format|mixed currenc|parenthes(?:ized|es) negative|non-numeric.*stray|thousands-separator/.test(
      s,
    )
  ) {
    return 'numeric_currency';
  }
  if (/casing\/whitespace|whitespace drift|casing drift|inconsistent casing|trailing space/.test(s)) {
    return 'casing_drift';
  }
  if (/missing\/null|null\/sentinel|sentinel string|missing value|null value|blank/.test(s)) {
    return 'missing_null';
  }
  return 'general';
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function extractReferencedColumns(text: string, headers: string[]): string[] {
  const matched: string[] = [];
  const lower = text.toLowerCase();
  for (const h of headers) {
    const clean = h.trim();
    if (!clean) continue;
    const escaped = escapeRegExp(clean.toLowerCase());
    const regex = new RegExp(`(?:^|[^a-z0-9_])${escaped}(?:$|[^a-z0-9_])`, 'i');
    if (regex.test(lower)) {
      matched.push(clean.toLowerCase());
    }
  }
  return Array.from(new Set(matched)).sort();
}

function getContentTokens(text: string): Set<string> {
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !STOP_WORDS.has(t));
  return new Set(tokens);
}

function areFlagsSemanticallyDuplicate(
  a: string,
  b: string,
  headers: string[],
): boolean {
  const catA = classifyHygieneCategory(a);
  const catB = classifyHygieneCategory(b);
  const colsA = extractReferencedColumns(a, headers);
  const colsB = extractReferencedColumns(b, headers);

  // Table-wide categories only ever need a single consolidated finding
  const tableWideCategories = new Set<HygieneCategory>([
    'headerless',
    'ragged_columns',
    'duplicate_rows',
    'footer_row',
  ]);
  if (catA === catB && tableWideCategories.has(catA)) {
    return true;
  }

  // Same category + overlapping column reference (or both targeting same null/PK issue on same col)
  const hasSharedColumn = colsA.some((c) => colsB.includes(c));
  if (hasSharedColumn) {
    if (catA === catB && catA !== 'general') return true;
    // Treat pk_null and missing_null on the exact same column as overlapping
    if (
      (catA === 'pk_null' && catB === 'missing_null') ||
      (catA === 'missing_null' && catB === 'pk_null')
    ) {
      return true;
    }
    // Treat entity_fragmentation and casing_drift on the exact same column as overlapping
    if (
      (catA === 'entity_fragmentation' && catB === 'casing_drift') ||
      (catA === 'casing_drift' && catB === 'entity_fragmentation')
    ) {
      return true;
    }
  }

  // Fallback token overlap guard for near-identical prose
  const tokA = getContentTokens(a);
  const tokB = getContentTokens(b);
  if (tokA.size > 0 && tokB.size > 0) {
    let intersection = 0;
    for (const t of tokA) {
      if (tokB.has(t)) intersection += 1;
    }
    const union = tokA.size + tokB.size - intersection;
    const jaccard = intersection / union;
    const containment = intersection / Math.min(tokA.size, tokB.size);
    if (jaccard >= 0.55 || containment >= 0.72) {
      return true;
    }
  }

  return false;
}

function isFalsePositiveNonPkViolation(flag: string, headers: string[]): boolean {
  const cat = classifyHygieneCategory(flag);
  if (cat !== 'pk_duplicate' && cat !== 'pk_null') return false;
  const cols = extractReferencedColumns(flag, headers);
  if (cols.length === 0) return false;
  // If every referenced column is a non-PK dimension (e.g. zip_code, status, state, date) or not a PK candidate, block it
  return cols.every((c) => isNonPkDimensionColumn(c) || !isPrimaryKeyCandidate(c));
}

function deduplicateAndMergeHygieneFlags(
  llmFlags: string[],
  deterministicFlags: string[],
  headers: string[],
): string[] {
  const result: string[] = [];

  const tryAdd = (candidate: string) => {
    const trimmed = candidate.trim();
    if (!trimmed) return;
    if (isFalsePositiveNonPkViolation(trimmed, headers)) return;
    const alreadyExists = result.some((existing) =>
      areFlagsSemanticallyDuplicate(existing, trimmed, headers),
    );
    if (!alreadyExists && result.length < 14) {
      result.push(trimmed);
    }
  };

  for (const flag of llmFlags) {
    tryAdd(flag);
  }
  for (const detFlag of deterministicFlags) {
    tryAdd(detFlag);
  }

  return result;
}

function deduplicateStringList(items: string[]): string[] {
  const out: string[] = [];
  for (const item of items) {
    const trimmed = item.trim();
    if (!trimmed) continue;
    const isDup = out.some((existing) => {
      if (existing.toLowerCase() === trimmed.toLowerCase()) return true;
      const tokA = getContentTokens(existing);
      const tokB = getContentTokens(trimmed);
      if (tokA.size === 0 || tokB.size === 0) return false;
      let inter = 0;
      for (const t of tokA) if (tokB.has(t)) inter += 1;
      return inter / (tokA.size + tokB.size - inter) >= 0.7;
    });
    if (!isDup) out.push(trimmed);
  }
  return out;
}

function applyHardProgrammaticOverrides(
  rawAudit: LlmAuditResult,
  csvProfile: CsvProfileReport,
  recurringScan: RecurringScanReport,
): LlmAuditResult {
  const validStatuses = new Set<SupportStatus>([
    'SUPPORTED',
    'PARTIAL_NEEDS_RULES',
    'MISSING_REQUIRED_FIELDS',
    'UNVERIFIED_NO_CSV',
  ]);
  const validRisks = new Set<PricingRiskLevel>(['LOW', 'MEDIUM', 'HIGH', 'UNVERIFIED']);

  const card1 = rawAudit.card_1_reframed_metrics;
  const card2 = rawAudit.card_2_hygiene_and_pricing_audit;
  const card3 = rawAudit.card_3_discovery_reply;

  // Enforce deterministic csv_provided flag
  card2.csv_provided = csvProfile.csv_provided;

  if (!csvProfile.csv_provided) {
    // Hard override when NO CSV was provided: prevent any hallucinated data issues
    card2.pricing_risk_level = 'UNVERIFIED';
    card2.observed_hygiene_red_flags = [];
    card1.metric_definitions = (card1.metric_definitions ?? []).map((m) => ({
      ...m,
      support_status: 'UNVERIFIED_NO_CSV',
    }));
  } else {
    // Hard override when CSV IS provided: empty data_request_checklist
    card2.data_request_checklist = [];
    if (!validRisks.has(card2.pricing_risk_level) || card2.pricing_risk_level === 'UNVERIFIED') {
      card2.pricing_risk_level = csvProfile.deterministic_risk_estimate;
    }

    card1.metric_definitions = (card1.metric_definitions ?? []).map((m) => ({
      ...m,
      support_status: validStatuses.has(m.support_status)
        ? m.support_status
        : 'PARTIAL_NEEDS_RULES',
    }));

    // Merge and semantically deduplicate LLM + deterministic findings, while filtering invalid non-PK violations
    card2.observed_hygiene_red_flags = deduplicateAndMergeHygieneFlags(
      card2.observed_hygiene_red_flags ?? [],
      csvProfile.hygiene_red_flags,
      csvProfile.headers,
    );

    // Enforce Phase 1 entity-mapping lookup table whenever entity fragmentation is detected
    if (csvProfile.entity_fragmentation_findings.length > 0) {
      const fragCols = csvProfile.entity_fragmentation_findings
        .map((f) => `"${f.column}"`)
        .join(', ');
      if (!/entity[- ]mapping|lookup table|canonical.*mapping|crosswalk/i.test(card1.phase_1_scope ?? '')) {
        const suffix = ` Includes building a validated entity-mapping lookup table for ${fragCols} so fragmented person/entity variants do not split performance metrics across duplicate rows.`;
        card1.phase_1_scope = `${(card1.phase_1_scope ?? '').trim()}${suffix}`.trim();
      }
    }
  }

  card1.scope_creep_and_missing_context_flags = deduplicateStringList(
    card1.scope_creep_and_missing_context_flags ?? [],
  );
  card2.hidden_effort_drivers = deduplicateStringList(card2.hidden_effort_drivers ?? []);

  // Enforce recurring / automation Phase 1 vs Phase 2 split
  if (recurringScan.detected) {
    card1.phase_split_required = true;
    if (!card1.phase_2_retainer_scope || !card1.phase_2_retainer_scope.trim()) {
      card1.phase_2_retainer_scope =
        `Ongoing scheduled automation, ETL sync maintenance, and data-quality monitoring (triggered by: ${recurringScan.matched_keywords.join(', ')}). Quote strictly as a separate Phase 2 retainer after Phase 1 sign-off.`;
    }
  }

  // Enforce strict < 150 words ceiling on discovery reply
  card3.reply_text = enforceWordLimit(card3.reply_text ?? '', 149);

  return {
    card_1_reframed_metrics: card1,
    card_2_hygiene_and_pricing_audit: card2,
    card_3_discovery_reply: card3,
  };
}

function buildAuditPrompt(
  scrubReport: ScrubReport,
  csvProfile: CsvProfileReport,
  recurringScan: RecurringScanReport,
): string {
  const deterministicSummary = {
    csv_provided: csvProfile.csv_provided,
    delimiter: csvProfile.delimiter_label,
    total_rows_profiled: csvProfile.total_rows_profiled,
    rows_sent_to_llm: csvProfile.rows_sent_to_llm,
    truncated_for_llm: csvProfile.truncated_for_llm,
    column_count: csvProfile.column_count,
    headers: csvProfile.headers,
    possible_headerless: csvProfile.possible_headerless,
    exact_duplicate_row_count: csvProfile.exact_duplicate_row_count,
    embedded_footer_rows: csvProfile.embedded_footer_rows,
    excel_scientific_notation_count: csvProfile.excel_scientific_notation_findings.length,
    entity_fragmentation_findings: csvProfile.entity_fragmentation_findings,
    deterministic_hygiene_red_flags: csvProfile.hygiene_red_flags,
    grain_verification_notes: csvProfile.grain_verification_notes,
    column_profiles: csvProfile.columns.map((c) => ({
      name: c.name,
      inferred_type: c.inferred_type,
      is_pk_candidate: c.is_id_like,
      non_null_count: c.non_null_count,
      null_or_sentinel_count: c.null_or_sentinel_count,
      unique_count: c.unique_count,
      issues: c.issues,
    })),
    deterministic_risk_estimate: csvProfile.deterministic_risk_estimate,
    recurring_automation_pre_scan: recurringScan,
    pii_scrubbing_summary: {
      total_tokens_masked: scrubReport.total_tokens_masked,
      tier2_counts: scrubReport.tier2_counts,
      tier1_masked_non_strict: !scrubReport.strict_hipaa_mode && scrubReport.tier1_detected,
    },
  };

  return [
    '=== SCRUBBED CLIENT MESSAGE ===',
    scrubReport.scrubbed_client_message,
    '',
    '=== DETERMINISTIC PRE-FLIGHT AUDIT SUMMARY (LOCAL PROFILER) ===',
    JSON.stringify(deterministicSummary, null, 2),
    '',
    csvProfile.csv_provided
      ? `=== SCRUBBED CSV SAMPLE (FIRST ${csvProfile.rows_sent_to_llm} OF ${csvProfile.total_rows_profiled} DATA ROWS) ===\n${scrubReport.scrubbed_csv_for_llm}`
      : '=== CSV SAMPLE ===\nNO CSV PROVIDED (csv_provided = false). Do not invent data hygiene issues.',
  ].join('\n');
}

function isApiKeyConfigured(apiKey: string | undefined): apiKey is string {
  if (!apiKey) return false;
  const trimmed = apiKey.trim();
  if (!trimmed) return false;
  if (trimmed === 'MY_GEMINI_API_KEY' || trimmed === 'YOUR_API_KEY') return false;
  return true;
}

export async function runGeminiScopeAudit(
  scrubReport: ScrubReport,
  csvProfile: CsvProfileReport,
  recurringScan: RecurringScanReport,
): Promise<
  | { status: 'COMPLETED'; result: LlmAuditResult }
  | { status: 'OFFLINE_NO_KEY' }
  | { status: 'ERROR'; error: string }
> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!isApiKeyConfigured(apiKey)) {
    return { status: 'OFFLINE_NO_KEY' };
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const prompt = buildAuditPrompt(scrubReport, csvProfile, recurringScan);
  const maxAttempts = 2;
  let lastErrorMessage = 'Unknown Gemini API error';

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: AUDIT_RESPONSE_SCHEMA,
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.MEDIUM,
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        throw new Error('Model returned an empty JSON payload.');
      }

      const parsed = JSON.parse(rawText) as LlmAuditResult;
      const enforced = applyHardProgrammaticOverrides(parsed, csvProfile, recurringScan);
      return { status: 'COMPLETED', result: enforced };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      lastErrorMessage = message;

      const isTransient =
        /429|500|502|503|504|RESOURCE_EXHAUSTED|UNAVAILABLE|timeout|ECONNRESET/i.test(message);
      if (attempt < maxAttempts && isTransient) {
        await new Promise((resolve) => setTimeout(resolve, 600 * attempt));
        continue;
      }
      break;
    }
  }

  // Provide clean actionable error without leaking internals or secrets
  if (/API_KEY_INVALID|PERMISSION_DENIED|403|401/i.test(lastErrorMessage)) {
    return {
      status: 'ERROR',
      error:
        'Gemini API key was rejected (401/403). Check your GEMINI_API_KEY in Settings > Secrets. Deterministic local checks completed cleanly.',
    };
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(lastErrorMessage)) {
    return {
      status: 'ERROR',
      error:
        'Gemini API quota limit reached (429). Deterministic local checks completed cleanly; retry shortly or verify quota in Settings > Secrets.',
    };
  }
  return {
    status: 'ERROR',
    error: `LLM audit unavailable (${lastErrorMessage.slice(0, 140)}). Deterministic local checks completed cleanly.`,
  };
}
