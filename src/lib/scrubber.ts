import { isNullOrSentinel, parseDelimitedText, serializeDelimitedRows } from './csvProfiler.ts';
import type { ScrubReport, Tier1Finding } from './types.ts';

// Tier 1: Regulated Identifiers
// Standard dashed/spaced SSN (excludes invalid prefixes 000, 666, 900-999 and 00 / 0000 groups)
const SSN_STANDARD_REGEX =
  /\b(?!000|666|9\d\d)\d{3}[-\s](?!00)\d{2}[-\s](?!0000)\d{4}\b/g;

// Contextual compact 9-digit SSN (e.g. "SSN: 123456789")
const SSN_CONTEXTUAL_REGEX =
  /\b(?:ssn|social\s*security(?:\s*(?:no|num|number|#))?|ss#)\s*[:=#-]?\s*((?!000|666|9\d\d)\d{3}-?(?!00)\d{2}-?(?!0000)\d{4})\b/gi;

// CMS 11-character Medicare Beneficiary Identifier (MBI)
// Format: C A AN N - A AN N - A A N N (excludes S, L, O, I, B, Z in alpha slots)
const MBI_REGEX =
  /\b[1-9][AC-HJKMNPQRT-Y][0-9AC-HJKMNPQRT-Y][0-9]-?[AC-HJKMNPQRT-Y][0-9AC-HJKMNPQRT-Y][0-9]-?[AC-HJKMNPQRT-Y]{2}[0-9]{2}\b/gi;

// Tier 2: Standard PII
const EMAIL_REGEX = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;

const PHONE_REGEX =
  /(?<!\d)(?:\+?1[-.\s]?)?(?:\(\d{3}\)|\d{3})[-.\s]\d{3}[-.\s]\d{4}\b/g;

const ADDRESS_REGEX =
  /\b\d{1,5}\s+(?:[NSEW]\.?\s+)?[A-Za-z0-9.]+(?:\s+[A-Za-z0-9.]+){0,3}\s+(?:St|Street|Ave|Avenue|Rd|Road|Blvd|Boulevard|Dr|Drive|Ln|Lane|Ct|Court|Way|Pl|Place|Pkwy|Parkway|Cir|Circle|Ter|Terrace)\.?(?:\s*(?:Apt|Suite|Ste|Unit|#)\s*[A-Za-z0-9-]+)?\b/gi;

const DOB_CONTEXTUAL_REGEX =
  /\b(dob|date\s+of\s+birth|birth\s*date|birthdate|born(?:\s+on)?)\s*([:=\-])?\s*(\d{1,4}[/-]\d{1,2}[/-]\d{1,4}|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+\d{4})\b/gi;

const HONORIFIC_NAME_REGEX =
  /\b(?:Mr|Mrs|Ms|Miss|Dr|Prof)\.?\s+([A-Z][a-z]{1,20}(?:\s+[A-Z][a-z]{1,20}){1,2})\b/g;

const LABELED_NAME_REGEX =
  /\b(from|contact|patient|client|customer|member|rep|manager|name|signed|regards|thanks|best|sincerely|hi|hello|dear)\s*([,: -]\s*)([A-Z][a-z]{1,18}(?:\s+[A-Z][a-z]{1,18}){1,2})\b/g;

// CSV column-name classifiers for deterministic cell-level scrubbing
const CSV_SSN_COL_REGEX = /\b(ssn|social_?security|ss_?num)\b/i;
const CSV_MBI_COL_REGEX = /\b(mbi|medicare_?id|medicare_?num|medicare_?beneficiary)\b/i;
const CSV_EMAIL_COL_REGEX = /\b(email|e_?mail|mail_?addr)\b/i;
const CSV_PHONE_COL_REGEX = /\b(phone|mobile|cell|tel|telephone|fax)\b/i;
const CSV_ADDRESS_COL_REGEX = /\b(address|street|addr|mailing_?addr|home_?addr)\b/i;
const CSV_DOB_COL_REGEX = /\b(dob|birth_?date|date_?of_?birth|birthdate|bday)\b/i;
const CSV_NAME_COL_REGEX =
  /(?:^|_|\s)(?:first_?name|last_?name|full_?name|customer_?name|patient_?name|client_?name|contact_?name|member_?name|employee_?name|user_?name|buyer_?name|person_?name|tech_?name|technician|employee|rep|sales_?rep|assignee|agent|owner|staff|name)(?:$|_|\s)/i;
const CSV_NON_PERSON_NAME_COL_REGEX =
  /(?:product|item|sku|company|org|organization|vendor|store|account|campaign|channel|plan|tier|category|region|city|state|country|table|file|metric|project|brand|department)_?name/i;

const NON_PERSON_GREETING_WORDS = new Set([
  'team',
  'galenson',
  'galenson consulting',
  'all',
  'everyone',
  'there',
  'support',
  'analytics',
  'data',
  'engineering',
  'finance',
  'marketing',
  'sales',
  'operations',
  'healthcare',
  'consulting',
]);

type TokenKind = 'SSN' | 'MBI' | 'NAME' | 'EMAIL' | 'PHONE' | 'ADDRESS' | 'DOB';

class DeterministicTokenizer {
  private readonly maps: Record<TokenKind, Map<string, string>> = {
    SSN: new Map(),
    MBI: new Map(),
    NAME: new Map(),
    EMAIL: new Map(),
    PHONE: new Map(),
    ADDRESS: new Map(),
    DOB: new Map(),
  };

  public readonly counts: Record<TokenKind, number> = {
    SSN: 0,
    MBI: 0,
    NAME: 0,
    EMAIL: 0,
    PHONE: 0,
    ADDRESS: 0,
    DOB: 0,
  };

  public getToken(kind: TokenKind, rawValue: string): string {
    const canonical =
      kind === 'SSN' || kind === 'PHONE'
        ? rawValue.replace(/\D/g, '')
        : kind === 'MBI'
          ? rawValue.replace(/[-\s]/g, '').toUpperCase()
          : rawValue.trim().toLowerCase().replace(/\s+/g, ' ');

    const map = this.maps[kind];
    let token = map.get(canonical);
    if (!token) {
      token = `[${kind}_${map.size + 1}]`;
      map.set(canonical, token);
    }
    this.counts[kind] += 1;
    return token;
  }

  public getUniqueEntityCount(): number {
    return Object.values(this.maps).reduce((acc, m) => acc + m.size, 0);
  }
}

function redactTier1Preview(type: 'SSN' | 'MBI', raw: string): string {
  const clean = raw.replace(/\s+/g, '');
  if (type === 'SSN') {
    const digits = clean.replace(/\D/g, '');
    return `***-**-${digits.slice(-4)}`;
  }
  const alnum = clean.replace(/-/g, '').toUpperCase();
  return `${alnum.slice(0, 2)}**-***-**${alnum.slice(-2)}`;
}

function scrubFreeText(
  text: string,
  source: 'client_message' | 'csv_snippet',
  strictHipaaMode: boolean,
  tokenizer: DeterministicTokenizer,
  tier1Findings: Tier1Finding[],
  locationPrefix: string,
): string {
  let out = text;

  // 1. Tier 1: Contextual SSN (e.g. SSN: 123456789)
  out = out.replace(SSN_CONTEXTUAL_REGEX, (fullMatch, ssnVal: string) => {
    tier1Findings.push({
      type: 'SSN',
      source,
      location: locationPrefix,
      redacted_preview: redactTier1Preview('SSN', ssnVal),
    });
    if (strictHipaaMode) {
      tokenizer.counts.SSN += 1;
      return fullMatch.replace(ssnVal, '[BLOCKED_SSN]');
    }
    const token = tokenizer.getToken('SSN', ssnVal);
    return fullMatch.replace(ssnVal, token);
  });

  // 2. Tier 1: Standard dashed/spaced SSN
  out = out.replace(SSN_STANDARD_REGEX, (match) => {
    tier1Findings.push({
      type: 'SSN',
      source,
      location: locationPrefix,
      redacted_preview: redactTier1Preview('SSN', match),
    });
    if (strictHipaaMode) {
      tokenizer.counts.SSN += 1;
      return '[BLOCKED_SSN]';
    }
    return tokenizer.getToken('SSN', match);
  });

  // 3. Tier 1: 11-char Medicare MBI
  out = out.replace(MBI_REGEX, (match) => {
    tier1Findings.push({
      type: 'MBI',
      source,
      location: locationPrefix,
      redacted_preview: redactTier1Preview('MBI', match),
    });
    if (strictHipaaMode) {
      tokenizer.counts.MBI += 1;
      return '[BLOCKED_MBI]';
    }
    return tokenizer.getToken('MBI', match);
  });

  // 4. Tier 2: Emails
  out = out.replace(EMAIL_REGEX, (match) => tokenizer.getToken('EMAIL', match));

  // 5. Tier 2: Phones
  out = out.replace(PHONE_REGEX, (match) => tokenizer.getToken('PHONE', match));

  // 6. Tier 2: Street Addresses
  out = out.replace(ADDRESS_REGEX, (match) => tokenizer.getToken('ADDRESS', match));

  // 7. Tier 2: Contextual DOBs
  out = out.replace(
    DOB_CONTEXTUAL_REGEX,
    (_full, label: string, sep: string | undefined, dateVal: string) => {
      const token = tokenizer.getToken('DOB', dateVal);
      return `${label}${sep ? sep + ' ' : ' '}${token}`;
    },
  );

  // 8. Tier 2: Person names with honorifics or greeting/label context
  out = out.replace(HONORIFIC_NAME_REGEX, (full, namePart: string) => {
    if (NON_PERSON_GREETING_WORDS.has(namePart.toLowerCase())) return full;
    const token = tokenizer.getToken('NAME', namePart);
    return full.replace(namePart, token);
  });

  out = out.replace(
    LABELED_NAME_REGEX,
    (full, keyword: string, sep: string, namePart: string) => {
      const lower = namePart.toLowerCase();
      if (
        NON_PERSON_GREETING_WORDS.has(lower) ||
        lower.split(/\s+/).some((w) => NON_PERSON_GREETING_WORDS.has(w))
      ) {
        return full;
      }
      const token = tokenizer.getToken('NAME', namePart);
      return `${keyword}${sep}${token}`;
    },
  );

  return out;
}

export function runTwoTierPiiScrubber(
  clientMessage: string,
  csvSnippet: string,
  strictHipaaMode: boolean,
): ScrubReport {
  const tokenizer = new DeterministicTokenizer();
  const tier1Findings: Tier1Finding[] = [];

  // Scrub client_message
  const scrubbedClientMessage = scrubFreeText(
    clientMessage ?? '',
    'client_message',
    strictHipaaMode,
    tokenizer,
    tier1Findings,
    'Client Message',
  );

  // Scrub csv_snippet (cell-aware for accuracy + preserving null/sentinel/duplicate patterns)
  let scrubbedCsvForLlm = '';
  const trimmedCsv = (csvSnippet ?? '').trim();

  if (trimmedCsv) {
    const parsed = parseDelimitedText(trimmedCsv);
    const allRows = parsed.rows;

    if (allRows.length > 0) {
      const headers = allRows[0];
      const scrubbedRows: string[][] = [];

      // Scrub header row itself just in case it is headerless and contains PII/PHI!
      const scrubbedHeaderRow = headers.map((cell, cIdx) => {
        if (isNullOrSentinel(cell)) return cell;
        return scrubFreeText(
          cell,
          'csv_snippet',
          strictHipaaMode,
          tokenizer,
          tier1Findings,
          `CSV line 1, col ${cIdx + 1}`,
        );
      });
      scrubbedRows.push(scrubbedHeaderRow);

      // Scan ALL data rows for Tier 1 detection, and keep first 20 scrubbed data rows for LLM payload
      for (let r = 1; r < allRows.length; r += 1) {
        const row = allRows[r];
        const lineNum = r + 1;

        const scrubbedRow = row.map((cell, cIdx) => {
          if (isNullOrSentinel(cell)) return cell;

          const colHeader = (headers[cIdx] ?? '').trim();
          const trimmedCell = cell.trim();
          const loc = `CSV line ${lineNum}, column "${colHeader || `col_${cIdx + 1}`}"`;

          // Column-guided Tier 1 SSN (catches unformatted 9-digit SSNs inside an SSN column)
          if (CSV_SSN_COL_REGEX.test(colHeader) && /^\d{9}$/.test(trimmedCell.replace(/[-\s]/g, ''))) {
            tier1Findings.push({
              type: 'SSN',
              source: 'csv_snippet',
              location: loc,
              redacted_preview: redactTier1Preview('SSN', trimmedCell),
            });
            if (strictHipaaMode) {
              tokenizer.counts.SSN += 1;
              return '[BLOCKED_SSN]';
            }
            return tokenizer.getToken('SSN', trimmedCell);
          }

          // Column-guided Tier 1 MBI
          if (CSV_MBI_COL_REGEX.test(colHeader) && trimmedCell.replace(/-/g, '').length === 11) {
            tier1Findings.push({
              type: 'MBI',
              source: 'csv_snippet',
              location: loc,
              redacted_preview: redactTier1Preview('MBI', trimmedCell),
            });
            if (strictHipaaMode) {
              tokenizer.counts.MBI += 1;
              return '[BLOCKED_MBI]';
            }
            return tokenizer.getToken('MBI', trimmedCell);
          }

          // First apply pattern-based free-text scrubbing on the cell
          let scrubbedCell = scrubFreeText(
            cell,
            'csv_snippet',
            strictHipaaMode,
            tokenizer,
            tier1Findings,
            loc,
          );

          // If pattern already replaced it with a token, keep it
          if (
            /^\[(?:BLOCKED_SSN|BLOCKED_MBI|(?:SSN|MBI|NAME|EMAIL|PHONE|ADDRESS|DOB)_\d+)\]$/.test(
              scrubbedCell.trim(),
            )
          ) {
            return scrubbedCell;
          }

          // Column-guided Tier 2 scrubbing (preserves leading/trailing whitespace awareness?
          // Wait: cardinality-preserving tokens ensure duplicate patterns stay intact!)
          if (CSV_EMAIL_COL_REGEX.test(colHeader)) {
            return tokenizer.getToken('EMAIL', trimmedCell);
          }
          if (CSV_PHONE_COL_REGEX.test(colHeader)) {
            return tokenizer.getToken('PHONE', trimmedCell);
          }
          if (CSV_ADDRESS_COL_REGEX.test(colHeader)) {
            return tokenizer.getToken('ADDRESS', trimmedCell);
          }
          if (CSV_DOB_COL_REGEX.test(colHeader)) {
            return tokenizer.getToken('DOB', trimmedCell);
          }
          if (
            CSV_NAME_COL_REGEX.test(colHeader) &&
            !CSV_NON_PERSON_NAME_COL_REGEX.test(colHeader) &&
            !/^(?:grand\s*)?(?:total|subtotal|summary)$/i.test(trimmedCell)
          ) {
            return tokenizer.getToken('NAME', trimmedCell);
          }

          return scrubbedCell;
        });

        // Only include up to first 20 data rows in the LLM CSV preview
        if (r <= 20) {
          scrubbedRows.push(scrubbedRow);
        }
      }

      scrubbedCsvForLlm = serializeDelimitedRows(scrubbedRows, parsed.delimiter);
    }
  }

  const tier1Detected = tier1Findings.length > 0;
  const blockedByStrictHipaa = strictHipaaMode && tier1Detected;

  const totalTokensMasked =
    tokenizer.counts.NAME +
    tokenizer.counts.EMAIL +
    tokenizer.counts.PHONE +
    tokenizer.counts.ADDRESS +
    tokenizer.counts.DOB +
    (strictHipaaMode ? 0 : tokenizer.counts.SSN + tokenizer.counts.MBI);

  return {
    strict_hipaa_mode: strictHipaaMode,
    tier1_detected: tier1Detected,
    blocked_by_strict_hipaa: blockedByStrictHipaa,
    tier1_counts: {
      ssn: tokenizer.counts.SSN,
      mbi: tokenizer.counts.MBI,
    },
    tier1_findings: tier1Findings,
    tier2_counts: {
      name: tokenizer.counts.NAME,
      email: tokenizer.counts.EMAIL,
      phone: tokenizer.counts.PHONE,
      address: tokenizer.counts.ADDRESS,
      dob: tokenizer.counts.DOB,
    },
    total_tokens_masked: totalTokensMasked,
    unique_entities_mapped: tokenizer.getUniqueEntityCount(),
    scrubbed_client_message: scrubbedClientMessage,
    scrubbed_csv_for_llm: scrubbedCsvForLlm,
  };
}
