export interface CsvCleaningRuleItem {
  id: string;
  name: string;
  detection_logic: string;
  cleaning_action: string;
  example: string;
}

export interface CsvRuleSection {
  number: string;
  title: string;
  summary: string;
  rules: CsvCleaningRuleItem[];
}

export const CSV_RULES_SECTIONS: CsvRuleSection[] = [
  {
    number: '01',
    title: 'Parsing, Structure & Delimiter Rules',
    summary: 'Safe file ingestion and structural validation before any column-level transformation.',
    rules: [
      {
        id: 'auto-delimiter',
        name: 'Auto-Delimiter Detection (RFC-4180 Aware)',
        detection_logic:
          'Score comma (,), tab (\\t), semicolon (;), and pipe (|) across the first 12 non-empty lines by column-count consistency while respecting quoted fields, escaped quotes (""), and CRLF/LF newlines.',
        cleaning_action:
          'Standardize output to canonical RFC-4180 UTF-8 comma-separated CSV with proper quoting on cells containing delimiters, quotes, or newlines.',
        example: 'Converts pipe-delimited or semicolon-delimited ERP exports into clean CSV.',
      },
      {
        id: 'headerless-detection',
        name: 'Headerless File Detection',
        detection_logic:
          'Inspect Row 1: if 2+ cells (or >= 40% of non-empty cells) match data patterns (dates, numbers/currency, emails, scientific notation, or code patterns like ORD-1001), flag as possibly headerless.',
        cleaning_action:
          'Synthesize col_1..col_N placeholder headers and prompt the user to map or confirm column names before exporting.',
        example: 'Row 1 starts with "2026-01-04, user@acme.com, $120.00" -> flagged as headerless.',
      },
      {
        id: 'ragged-rows',
        name: 'Ragged Row Width Protection',
        detection_logic:
          'Compare every data row cell count against the header count to catch unescaped delimiters or shifted columns.',
        cleaning_action:
          'Quarantine or highlight mismatched rows with exact line numbers rather than silently truncating or shifting values.',
        example: 'Row 14 has 9 cells instead of 7 due to an unquoted comma in an address field.',
      },
      {
        id: 'empty-and-large-cap',
        name: 'Empty Input & Large-File Preview Cap',
        detection_logic:
          'Skip all hygiene rules when input is blank; when > 20 rows are supplied, run 100% of deterministic profiling locally across all rows while capping any AI sample preview to 20 scrubbed rows.',
        cleaning_action:
          'Never hallucinate data issues on empty inputs and never transmit full production datasets to an external LLM.',
        example: '50,000-row upload profiles all 50,000 rows locally; AI sees only 20 anonymized rows + summary stats.',
      },
    ],
  },
  {
    number: '02',
    title: 'Row-Level Integrity & Excel Export Artifacts',
    summary: 'Eliminate common spreadsheet export corruption before any aggregation or warehouse load.',
    rules: [
      {
        id: 'exact-duplicates',
        name: 'Exact Duplicate Row Detection',
        detection_logic:
          'Normalize trimmed cell values across each row into a canonical row signature and record every duplicate line number.',
        cleaning_action:
          'Offer deterministic deduplication keeping the first occurrence and logging removed line numbers in a cleaning audit log.',
        example: 'Line 5 is an exact copy of Line 4 -> deduplicated with audit trail.',
      },
      {
        id: 'embedded-footer-rows',
        name: 'Embedded Total / Summary Footer Rows',
        detection_logic:
          'Detect rows whose first non-empty cell matches Total, Grand Total, Subtotal, Summary, Sum, Overall, or Net Total; exclude them from column type inference so they do not skew column stats.',
        cleaning_action:
          'Strip summary/footer rows prior to database load or BI aggregation to prevent 2x double-counting.',
        example: 'Row 11: "Total,,,,,,$3,270.50," -> stripped and logged.',
      },
      {
        id: 'excel-scientific-notation',
        name: 'Excel Scientific Notation Corruption',
        detection_logic:
          'Match values formatted as scientific notation (e.g., /^\\d+(?:\\.\\d+)?[eE][+-]?\\d+$/) especially in ID, SKU, account, or tracking columns.',
        cleaning_action:
          'Flag as a destructive upstream Excel artifact (trailing digits may be permanently lost) and prompt for a fresh raw export formatted as text.',
        example: '"1.04582E+11" in order_id -> flagged as truncated ID requiring source re-export.',
      },
    ],
  },
  {
    number: '03',
    title: 'Missing Values & Sentinel Normalization',
    summary: 'Unify inconsistent placeholders into true empty/NULL values.',
    rules: [
      {
        id: 'sentinel-strings',
        name: 'Null & Sentinel String Detection',
        detection_logic:
          'Detect empty strings, whitespace-only cells, and case-insensitive sentinels: "", "NA", "N/A", "N.A.", "null", "none", "-", "--", "unknown", and "nan".',
        cleaning_action:
          'Normalize all sentinel strings to consistent empty/NULL values while reporting per-column missing counts, percentages, and exact sentinels replaced.',
        example: '"N/A", "null", "unknown", "-" -> unified to NULL (blank in CSV).',
      },
    ],
  },
  {
    number: '04',
    title: 'Primary-Key Candidate Filtering & Table Grain',
    summary: 'Verify real entity keys without false-positive alerts on normal grouping dimensions.',
    rules: [
      {
        id: 'non-pk-exclusion',
        name: 'Geographic, Categorical & Date Exclusion',
        detection_logic:
          'Explicitly exclude geographic, categorical, date, and contact columns (zip, zip_code, postal, state, city, county, country, region, status, category, type, channel, date, timestamp, phone_number, etc.) from primary-key classification.',
        cleaning_action:
          'Treat repeated values in these columns as normal grouping dimensions; only check them for formatting consistency and missing values.',
        example: 'Repeated "90210" in zip_code or "Completed" in status is NEVER flagged as a PK violation.',
      },
      {
        id: 'true-pk-only',
        name: 'True Entity-Identifier PK Check',
        detection_logic:
          'Evaluate primary-key uniqueness and null-key integrity ONLY on columns ending in _id, id (excluding words like paid/valid), _key, _num, number, standalone sku/vin, or code paired with a transactional entity (ticket_code, invoice_code, order_code).',
        cleaning_action:
          'Flag duplicate or null primary keys as blocking data-integrity defects requiring deduplication rules or surrogate key strategy.',
        example: 'ticket_id, invoice_id, order_num, order_code -> verified for uniqueness and non-null integrity.',
      },
      {
        id: 'small-sample-grain',
        name: 'Small-Sample Uniqueness Caution (<= 25 Rows)',
        detection_logic:
          'For non-ID, non-dimension columns that happen to be 100% unique in a sample of <= 25 rows, do not declare them confirmed primary keys.',
        cleaning_action:
          'Emit a grain verification note ("Column X is unique in sample — verify table grain") rather than enforcing a unique constraint.',
        example: '10-row sample with unique customer_email -> noted for grain confirmation, not assumed PK.',
      },
    ],
  },
  {
    number: '05',
    title: 'Date, Numeric/Currency & Geographic Formatting',
    summary: 'Standardize mixed formats into SQL/Python-ready canonical types.',
    rules: [
      {
        id: 'mixed-and-ambiguous-dates',
        name: 'Mixed & Ambiguous Date Format Detection',
        detection_logic:
          'Classify date values into ISO (YYYY-MM-DD), Slash (MM/DD/YYYY or DD/MM/YYYY with optional timestamps), Dash (MM-DD-YYYY / DD-Mon-YYYY), and Named Month (Jan 18, 2026). Check numeric first/second parts for conflicting (>12 in both positions) or ambiguous (all <=12) MM/DD vs. DD/MM ordering.',
        cleaning_action:
          'Require explicit source-locale confirmation when ambiguous/conflicting, then normalize all valid dates to ISO-8601 (YYYY-MM-DD or YYYY-MM-DD HH:MM:SS).',
        example: '"01/05/2026", "Jan 18, 2026", "22-01-2026" -> flagged for locale rule, standardized to ISO-8601.',
      },
      {
        id: 'numeric-currency-50pct',
        name: 'Numeric & Currency Normalization (>= 50% Rule)',
        detection_logic:
          'Evaluate ONLY columns where >= 50% of non-null values look numeric/currency-like (skipping ID, date, and postal columns). Flag mixed currency symbols ($ vs EUR vs USD vs bare), parenthesized accounting negatives (120.00) vs minus signs (-120.00), inconsistent commas, and stray text ("TBD").',
        cleaning_action:
          'Strip currency symbols/commas, convert accounting parentheses "(120.00)" to "-120.00", separate currency codes into a currency column if multi-currency, and quarantine non-numeric strays.',
        example: '"$1,240.00", "($120.00)", "USD 450", "TBD" -> cleaned to 1240.00, -120.00, 450.00, NULL (quarantined).',
      },
      {
        id: 'postal-and-state-consistency',
        name: 'Postal/ZIP & State Format Consistency',
        detection_logic:
          'On ZIP/postal columns, classify 5-digit ZIP, ZIP+4, 4-digit Excel leading-zero-stripped ZIPs, and non-standard formats. On state columns, detect mixed 2-letter abbreviations vs. full state names.',
        cleaning_action:
          'Left-pad 4-digit US ZIPs with a leading zero (e.g., "2138" -> "02138"), choose consistent 5-digit or ZIP+4 output as text, and standardize states to 2-letter USPS codes.',
        example: '"90210", "90210-1234", "2138" -> standardized text ZIPs; "CA" + "California" -> "CA".',
      },
    ],
  },
  {
    number: '06',
    title: 'Categorical Drift & Person/Entity Fragmentation',
    summary: 'Prevent split performance metrics caused by inconsistent names, casing, and punctuation.',
    rules: [
      {
        id: 'entity-fragmentation',
        name: 'Person & Entity Fragmentation Clustering',
        detection_logic:
          'On human-name and entity columns (tech_name, employee, rep, customer, vendor, company_name, etc.), cluster distinct values using Union-Find to detect: (1) punctuation/underscore/whitespace/compact variants (Sarah_K vs. Sarah K.), (2) corporate legal-suffix variants (Redwood Logistics vs. Redwood Logistics LLC), and (3) initial-plus-surname collisions (Mike R. vs. M. Reynolds, Sarah K. vs. Sarah Kim).',
        cleaning_action:
          'Emit an Entity Fragmentation Warning explaining how uncleaned variants split metrics across duplicate rows, and generate a reviewable entity-mapping lookup table (variant -> canonical_entity) before finalizing output.',
        example: '"Sarah_K" + "Sarah K." and "Mike R." + "M. Reynolds" -> clustered into canonical lookup table.',
      },
      {
        id: 'categorical-casing-drift',
        name: 'Low-Cardinality Casing & Whitespace Drift',
        detection_logic:
          'On non-ID, non-entity low-cardinality text columns (<= 15 normalized values), detect values whose trimmed lowercase keys match but raw strings differ (e.g., "Completed" vs. "completed " vs. "COMPLETED").',
        cleaning_action:
          'Trim leading/trailing whitespace, collapse internal double spaces, and normalize to a canonical casing convention (e.g., Title Case or lowercase enum).',
        example: '"Completed", "completed ", "PENDING", "Pending" -> "Completed", "Pending".',
      },
    ],
  },
  {
    number: '07',
    title: 'Two-Tier PII / PHI Guardrails & Alert Deduplication',
    summary: 'Protect sensitive personal/health data locally and keep cleaning reports concise.',
    rules: [
      {
        id: 'tier1-hipaa-gate',
        name: 'Tier 1 Regulated PHI Gate (SSN & Medicare MBI)',
        detection_logic:
          'Scan all text and CSV cells for standard/contextual SSNs and CMS 11-character Medicare Beneficiary Identifiers (MBIs).',
        cleaning_action:
          'Hard-block external AI calls when Strict HIPAA Mode is ON; when OFF, deterministically tokenize into [SSN_1] / [MBI_1] before any external processing.',
        example: '1EG4-TE5-MK72 -> blocked in Strict Mode or tokenized to [MBI_1].',
      },
      {
        id: 'tier2-cardinality-masking',
        name: 'Tier 2 Cardinality-Preserving PII Masking',
        detection_logic:
          'Detect emails, phone numbers, street addresses, contextual/column DOBs, and person names across both free text and CSV columns.',
        cleaning_action:
          'Replace deterministically with consistent anonymous tokens ([NAME_1], [EMAIL_1], [PHONE_1], [ADDRESS_1], [DOB_1]) while keeping nulls/sentinels untouched so duplicate and missingness patterns remain 100% intact.',
        example: 'Same email in rows 2 and 5 both map to [EMAIL_1]; row 3 "N/A" stays "N/A".',
      },
      {
        id: 'semantic-deduplication',
        name: 'Semantic Alert Deduplication',
        detection_logic:
          'Deduplicate alerts by canonical issue category + referenced column name (collapsing overlapping PK-null + missing-null or entity-fragmentation + casing-drift findings) and token overlap.',
        cleaning_action:
          'Present each distinct column/issue once in the cleaning report and audit summary.',
        example: 'Prevents repeating identical date-format or null alerts from both deterministic and AI passes.',
      },
    ],
  },
];

export function buildCsvRulesMarkdown(): string {
  const lines: string[] = [
    '# Galenson Consulting — CSV Analysis & Cleaning Rules Playbook',
    '',
    'A consolidated engineering specification of all deterministic profiling, cleaning, entity-resolution, and privacy rules built across the Client Scope & Risk Auditor architecture—ready to power a standalone CSV Cleaning App.',
    '',
  ];

  for (const section of CSV_RULES_SECTIONS) {
    lines.push(`## ${section.number}. ${section.title}`);
    lines.push('');
    lines.push(section.summary);
    lines.push('');
    for (const rule of section.rules) {
      lines.push(`### ${rule.name}`);
      lines.push(`- **Detection Logic:** ${rule.detection_logic}`);
      lines.push(`- **Cleaning Action:** ${rule.cleaning_action}`);
      lines.push(`- **Example:** ${rule.example}`);
      lines.push('');
    }
  }

  return lines.join('\n').trim() + '\n';
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildCsvRulesHtml(): string {
  const parts: string[] = [
    '<!doctype html>',
    '<html><head><meta charset="utf-8"><title>Galenson Consulting — CSV Analysis &amp; Cleaning Rules Playbook</title></head>',
    '<body style="font-family: Arial, sans-serif; color: #0f172a; line-height: 1.5;">',
    '<h1>Galenson Consulting — CSV Analysis &amp; Cleaning Rules Playbook</h1>',
    '<p>A consolidated engineering specification of all deterministic profiling, cleaning, entity-resolution, and privacy rules built across the Client Scope &amp; Risk Auditor architecture—ready to power a standalone CSV Cleaning App.</p>',
  ];

  for (const section of CSV_RULES_SECTIONS) {
    parts.push(`<h2>${escapeHtml(section.number)}. ${escapeHtml(section.title)}</h2>`);
    parts.push(`<p><em>${escapeHtml(section.summary)}</em></p>`);
    for (const rule of section.rules) {
      parts.push(`<h3>${escapeHtml(rule.name)}</h3>`);
      parts.push('<ul>');
      parts.push(`<li><strong>Detection Logic:</strong> ${escapeHtml(rule.detection_logic)}</li>`);
      parts.push(`<li><strong>Cleaning Action:</strong> ${escapeHtml(rule.cleaning_action)}</li>`);
      parts.push(`<li><strong>Example:</strong> ${escapeHtml(rule.example)}</li>`);
      parts.push('</ul>');
    }
  }

  parts.push('</body></html>');
  return parts.join('\n');
}
