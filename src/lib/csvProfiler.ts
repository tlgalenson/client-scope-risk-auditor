import type {
  ColumnProfile,
  CsvProfileReport,
  EntityFragmentationFinding,
  PricingRiskLevel,
} from './types.ts';

export type SupportedDelimiter = ',' | '\t' | ';' | '|';

const DELIMITER_LABELS: Record<SupportedDelimiter, string> = {
  ',': 'Comma (,)',
  '\t': 'Tab (TSV)',
  ';': 'Semicolon (;)',
  '|': 'Pipe (|)',
};

const SENTINEL_STRINGS = new Set([
  '',
  'na',
  'n/a',
  'n.a.',
  'null',
  'none',
  '-',
  '--',
  'unknown',
  'nan',
]);

// Geographic, categorical, date, and non-PK contact columns — NEVER classify as Primary Keys
const NON_PK_DIMENSION_REGEX =
  /(?:^|[_\s-])(zip|zipcode|postal|state|province|city|county|country|region|territory|area|status|category|subcategory|type|tier|segment|channel|date|datetime|timestamp|time|month|year|quarter|week|day|phone|tel|telephone|fax|mobile|cell|street|room|unit|suite|apt)(?:$|[_\s-])|zip_?code|postal_?code|area_?code|country_?code|state_?code|status_?code|category_?code|type_?code/i;

// "code" is ONLY a primary-key candidate when paired with a transactional entity
const TRANSACTIONAL_CODE_REGEX =
  /(?:^|[_\s-])(ticket|invoice|order|txn|transaction|claim|booking|shipment|tracking|confirmation|reference|ref|voucher|promo|coupon|sku|item|product|account|acct|receipt|batch|case|work_?order|job)[_\s-]?code$/i;

const ZIP_POSTAL_COL_REGEX =
  /(?:^|[_\s-])(zip|zipcode|zip_?code|postal|postal_?code)(?:$|[_\s-])/i;

const STATE_COL_REGEX = /(?:^|[_\s-])state(?:$|[_\s-])/i;

const ENTITY_NAME_COL_REGEX =
  /(?:^|[_\s-])(tech|tech_?name|technician|employee|emp|rep|sales_?rep|agent|owner|assignee|manager|staff|worker|driver|provider|doctor|clinician|customer|client|vendor|supplier|merchant|company|org|organization|partner|contractor|contact|person|patient|member|buyer|name|first_?name|last_?name|full_?name|customer_?name|client_?name|vendor_?name|employee_?name|company_?name|account_?name)(?:$|[_\s-])/i;

const CORPORATE_SUFFIX_REGEX =
  /\b(?:llc|l\.l\.c\.?|inc\.?|incorporated|corp\.?|corporation|co\.?|company|ltd\.?|limited|lp|llp|pllc)\b\.?$/i;

const SCIENTIFIC_NOTATION_REGEX = /^\d+(?:\.\d+)?[eE][+-]?\d+$/;

const FOOTER_ROW_REGEX =
  /^(?:grand\s*)?(?:total|subtotal|summary|sum|overall|net\s*total|report\s*total)s?:?$/i;

const FOOTER_PREFIX_REGEX = /^(?:grand\s+total|total|subtotal|summary)\b/i;

const ISO_DATE_REGEX =
  /^\d{4}-\d{2}-\d{2}(?:[T\s]\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;

const SLASH_DATE_REGEX =
  /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[APap][Mm])?)?$/;

const DASH_DATE_NUMERIC_REGEX =
  /^(\d{1,2})-(\d{1,2})-(\d{2,4})(?:\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[APap][Mm])?)?$/;

const DASH_DATE_NAMED_REGEX =
  /^\d{1,2}-(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)-\d{2,4}$/i;

const NAMED_MONTH_DATE_REGEX =
  /^(?:(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2},?\s+\d{2,4}|\d{1,2}\s+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{2,4})(?:\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[APap][Mm])?)?$/i;

const EMAIL_VALUE_REGEX = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

const NUMERIC_CURRENCY_REGEX =
  /^(?:[+-]?\s*(?:USD|EUR|GBP|CAD|AUD|\$|€|£|¥)?\s*\(?[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?\)?)\s*(?:%|USD|EUR|GBP|CAD|AUD)?$/i;

export interface ParsedDelimitedData {
  delimiter: SupportedDelimiter;
  delimiterLabel: string;
  rows: string[][];
}

export function isNullOrSentinel(raw: string): boolean {
  const normalized = raw.trim().toLowerCase();
  return SENTINEL_STRINGS.has(normalized);
}

function parseRowsWithDelimiter(input: string, delimiter: SupportedDelimiter): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    const next = input[i + 1];

    if (inQuotes) {
      if (ch === '"') {
        if (next === '"') {
          currentField += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
    } else if (ch === '"') {
      if (currentField.length === 0) {
        inQuotes = true;
      } else {
        currentField += ch;
      }
    } else if (ch === delimiter) {
      currentRow.push(currentField);
      currentField = '';
    } else if (ch === '\r') {
      if (next === '\n') {
        i += 1;
      }
      currentRow.push(currentField);
      if (currentRow.some((cell) => cell.trim() !== '')) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = '';
    } else if (ch === '\n') {
      currentRow.push(currentField);
      if (currentRow.some((cell) => cell.trim() !== '')) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    if (currentRow.some((cell) => cell.trim() !== '')) {
      rows.push(currentRow);
    }
  }

  return rows;
}

export function detectDelimiter(raw: string): SupportedDelimiter {
  const sampleLines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .slice(0, 12);

  if (sampleLines.length === 0) {
    return ',';
  }

  const sampleText = sampleLines.join('\n');
  const candidates: SupportedDelimiter[] = [',', '\t', ';', '|'];
  let bestDelimiter: SupportedDelimiter = ',';
  let bestScore = -1;

  for (const delim of candidates) {
    const parsed = parseRowsWithDelimiter(sampleText, delim);
    if (parsed.length === 0) continue;

    const counts = parsed.map((r) => r.length);
    const maxCols = Math.max(...counts);
    if (maxCols <= 1) continue;

    const modeMap = new Map<number, number>();
    for (const c of counts) {
      modeMap.set(c, (modeMap.get(c) ?? 0) + 1);
    }
    let modeCount = 0;
    let modeCols = 1;
    for (const [cols, freq] of modeMap.entries()) {
      if (freq > modeCount || (freq === modeCount && cols > modeCols)) {
        modeCount = freq;
        modeCols = cols;
      }
    }

    const consistency = modeCount / counts.length;
    const score = consistency * 100 + Math.min(modeCols, 30) * 2 + (delim === ',' ? 0.5 : 0);
    if (score > bestScore) {
      bestScore = score;
      bestDelimiter = delim;
    }
  }

  return bestDelimiter;
}

export function parseDelimitedText(raw: string): ParsedDelimitedData {
  const delimiter = detectDelimiter(raw);
  const rows = parseRowsWithDelimiter(raw.trim(), delimiter);
  return {
    delimiter,
    delimiterLabel: DELIMITER_LABELS[delimiter],
    rows,
  };
}

export function serializeDelimitedRows(rows: string[][], delimiter: SupportedDelimiter): string {
  return rows
    .map((row) =>
      row
        .map((cell) => {
          const needsQuoting =
            cell.includes(delimiter) ||
            cell.includes('"') ||
            cell.includes('\n') ||
            cell.includes('\r');
          if (!needsQuoting) return cell;
          return `"${cell.replace(/"/g, '""')}"`;
        })
        .join(delimiter),
    )
    .join('\n');
}

function classifyDateFormat(val: string): 'ISO' | 'Slash' | 'Dash' | 'Named Month' | null {
  const trimmed = val.trim();
  if (!trimmed) return null;
  if (ISO_DATE_REGEX.test(trimmed)) return 'ISO';
  if (SLASH_DATE_REGEX.test(trimmed)) return 'Slash';
  if (DASH_DATE_NUMERIC_REGEX.test(trimmed) || DASH_DATE_NAMED_REGEX.test(trimmed)) return 'Dash';
  if (NAMED_MONTH_DATE_REGEX.test(trimmed)) return 'Named Month';
  return null;
}

function looksLikeNumericOrCurrency(val: string): boolean {
  const trimmed = val.trim();
  if (!trimmed) return false;
  if (classifyDateFormat(trimmed) !== null) return false;
  if (SCIENTIFIC_NOTATION_REGEX.test(trimmed)) return false;
  return NUMERIC_CURRENCY_REGEX.test(trimmed);
}

function looksLikeDataCellNotHeader(val: string): boolean {
  const trimmed = val.trim();
  if (!trimmed) return false;
  if (classifyDateFormat(trimmed) !== null) return true;
  if (EMAIL_VALUE_REGEX.test(trimmed)) return true;
  if (NUMERIC_CURRENCY_REGEX.test(trimmed)) return true;
  if (SCIENTIFIC_NOTATION_REGEX.test(trimmed)) return true;
  // Order/code patterns like ORD-1001 or TXN_9981
  if (/^[A-Z]{2,5}[-_]\d{3,}$/.test(trimmed)) return true;
  return false;
}

function detectHeaderless(firstRow: string[]): boolean {
  if (firstRow.length === 0) return false;
  let dataLikeCount = 0;
  let nonEmptyCount = 0;

  for (const cell of firstRow) {
    const trimmed = cell.trim();
    if (!trimmed) continue;
    nonEmptyCount += 1;
    if (looksLikeDataCellNotHeader(trimmed)) {
      dataLikeCount += 1;
    }
  }

  if (nonEmptyCount === 0) return false;
  return dataLikeCount >= 2 || dataLikeCount / nonEmptyCount >= 0.4;
}

export function isNonPkDimensionColumn(colName: string): boolean {
  const trimmed = colName.trim();
  if (!trimmed) return false;
  return NON_PK_DIMENSION_REGEX.test(trimmed);
}

export function isPrimaryKeyCandidate(colName: string): boolean {
  const trimmed = colName.trim();
  if (!trimmed) return false;
  if (isNonPkDimensionColumn(trimmed)) return false;

  // Explicit _id / id suffix or known entity+id compound
  if (/(?:^|[_\s-])id$/i.test(trimmed)) return true;
  if (/[a-z]Id$/.test(trimmed)) return true;
  if (
    /^(?:order|ticket|invoice|txn|transaction|claim|acct|account|cust|customer|client|user|member|patient|emp|employee|tech|rep|vendor|product|item|case|job|record|row|event|session|lead|deal|opp|booking|shipment)id$/i.test(
      trimmed,
    )
  ) {
    return true;
  }

  // Explicit _key, _num, number suffixes
  if (/(?:^|[_\s-])(key|num|number)$/i.test(trimmed)) return true;
  if (/[a-z](?:Key|Num|Number)$/.test(trimmed)) return true;

  // Standalone transactional identifiers
  if (/^(?:sku|vin)$/i.test(trimmed)) return true;

  // "code" ONLY when paired with a transactional entity
  if (TRANSACTIONAL_CODE_REGEX.test(trimmed)) return true;

  return false;
}

function normalizePunctuationWhitespace(val: string): string {
  return val
    .trim()
    .toLowerCase()
    .replace(/[_\-.,/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripCorporateSuffix(normalized: string): string {
  return normalized.replace(CORPORATE_SUFFIX_REGEX, '').trim();
}

function getAlphabeticNameTokens(val: string): string[] {
  return normalizePunctuationWhitespace(val)
    .split(' ')
    .filter((t) => /^[a-z]+$/.test(t));
}

function isInitialPlusSurnameCollision(a: string, b: string): boolean {
  const rawTokensA = getAlphabeticNameTokens(a);
  const rawTokensB = getAlphabeticNameTokens(b);
  if (rawTokensA.length < 2 || rawTokensB.length < 2) return false;
  if (rawTokensA.length > 3 || rawTokensB.length > 3) return false;

  // Reduce 3-token names with a middle initial to [first, last]
  const pairA: [string, string] =
    rawTokensA.length === 3 && rawTokensA[1].length === 1
      ? [rawTokensA[0], rawTokensA[2]]
      : [rawTokensA[0], rawTokensA[rawTokensA.length - 1]];
  const pairB: [string, string] =
    rawTokensB.length === 3 && rawTokensB[1].length === 1
      ? [rawTokensB[0], rawTokensB[2]]
      : [rawTokensB[0], rawTokensB[rawTokensB.length - 1]];

  const [firstA, lastA] = pairA;
  const [firstB, lastB] = pairB;

  // Case 1: Crossed initials (e.g., "Mike R." vs "M. Reynolds")
  const aIsFirstPlusLastInit = firstA.length >= 2 && lastA.length === 1;
  const bIsFirstInitPlusLast = firstB.length === 1 && lastB.length >= 2;
  if (aIsFirstPlusLastInit && bIsFirstInitPlusLast && firstA[0] === firstB && lastB[0] === lastA) {
    return true;
  }
  const bIsFirstPlusLastInit = firstB.length >= 2 && lastB.length === 1;
  const aIsFirstInitPlusLast = firstA.length === 1 && lastA.length >= 2;
  if (bIsFirstPlusLastInit && aIsFirstInitPlusLast && firstB[0] === firstA && lastA[0] === lastB) {
    return true;
  }

  // Case 2: Same full first name + last initial vs full last name (e.g., "Sarah K." vs "Sarah Kim")
  if (firstA === firstB && firstA.length >= 2) {
    if (lastA.length === 1 && lastB.length >= 2 && lastB[0] === lastA) return true;
    if (lastB.length === 1 && lastA.length >= 2 && lastA[0] === lastB) return true;
  }

  // Case 3: First initial vs full first name + same full last name (e.g., "M. Reynolds" vs "Mike Reynolds")
  if (lastA === lastB && lastA.length >= 2) {
    if (firstA.length === 1 && firstB.length >= 2 && firstB[0] === firstA) return true;
    if (firstB.length === 1 && firstA.length >= 2 && firstA[0] === firstB) return true;
  }

  return false;
}

function isPunctuationOrSuffixVariant(a: string, b: string): boolean {
  const normA = normalizePunctuationWhitespace(a);
  const normB = normalizePunctuationWhitespace(b);
  if (!normA || !normB) return false;

  // Direct punctuation/underscore/whitespace/casing equivalence (e.g., "Sarah_K" vs "Sarah K.")
  if (normA === normB) return true;

  // Compact form match (e.g., "SarahK" vs "Sarah K.")
  const compactA = normA.replace(/\s+/g, '');
  const compactB = normB.replace(/\s+/g, '');
  if (compactA.length >= 4 && compactA === compactB) return true;

  // Corporate suffix variant (e.g., "Redwood Logistics" vs "Redwood Logistics LLC")
  const strippedA = stripCorporateSuffix(normA);
  const strippedB = stripCorporateSuffix(normB);
  if (strippedA.length >= 3 && strippedA === strippedB && normA !== normB) return true;

  return false;
}

function detectEntityFragmentation(
  colName: string,
  distinctRawValues: string[],
): EntityFragmentationFinding | null {
  if (distinctRawValues.length < 2) return null;

  // Limit pairwise comparison to 150 distinct values for guaranteed sub-millisecond performance
  const values = distinctRawValues.slice(0, 150);
  const n = values.length;
  const parent = Array.from({ length: n }, (_, i) => i);

  const find = (x: number): number => {
    let curr = x;
    while (parent[curr] !== curr) {
      parent[curr] = parent[parent[curr]];
      curr = parent[curr];
    }
    return curr;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  };

  let hasPunctuationVariants = false;
  let hasInitialCollisions = false;

  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      if (isPunctuationOrSuffixVariant(values[i], values[j])) {
        hasPunctuationVariants = true;
        union(i, j);
      } else if (isInitialPlusSurnameCollision(values[i], values[j])) {
        hasInitialCollisions = true;
        union(i, j);
      }
    }
  }

  const clusterSizes = new Map<number, number>();
  for (let i = 0; i < n; i += 1) {
    const root = find(i);
    clusterSizes.set(root, (clusterSizes.get(root) ?? 0) + 1);
  }

  let clusterCount = 0;
  let variantCount = 0;
  for (const size of clusterSizes.values()) {
    if (size >= 2) {
      clusterCount += 1;
      variantCount += size;
    }
  }

  if (clusterCount === 0) return null;

  const collisionTypes: EntityFragmentationFinding['collision_types'] = [];
  if (hasPunctuationVariants) collisionTypes.push('punctuation/whitespace variants');
  if (hasInitialCollisions) collisionTypes.push('initial-plus-surname collisions');

  return {
    column: colName,
    cluster_count: clusterCount,
    variant_count: variantCount,
    collision_types: collisionTypes,
  };
}

export function profileCsvSnippet(csvSnippet: string): CsvProfileReport {
  const trimmedInput = (csvSnippet ?? '').trim();

  if (!trimmedInput) {
    return {
      csv_provided: false,
      delimiter: null,
      delimiter_label: 'None',
      total_rows_profiled: 0,
      rows_sent_to_llm: 0,
      truncated_for_llm: false,
      column_count: 0,
      headers: [],
      possible_headerless: false,
      exact_duplicate_row_count: 0,
      exact_duplicate_row_numbers: [],
      embedded_footer_rows: [],
      excel_scientific_notation_findings: [],
      entity_fragmentation_findings: [],
      hygiene_red_flags: [],
      grain_verification_notes: [],
      columns: [],
      deterministic_risk_estimate: 'UNVERIFIED',
    };
  }

  const parsed = parseDelimitedText(trimmedInput);
  const allRows = parsed.rows;

  if (allRows.length === 0) {
    return {
      csv_provided: false,
      delimiter: null,
      delimiter_label: 'None',
      total_rows_profiled: 0,
      rows_sent_to_llm: 0,
      truncated_for_llm: false,
      column_count: 0,
      headers: [],
      possible_headerless: false,
      exact_duplicate_row_count: 0,
      exact_duplicate_row_numbers: [],
      embedded_footer_rows: [],
      excel_scientific_notation_findings: [],
      entity_fragmentation_findings: [],
      hygiene_red_flags: [],
      grain_verification_notes: [],
      columns: [],
      deterministic_risk_estimate: 'UNVERIFIED',
    };
  }

  const possibleHeaderless = detectHeaderless(allRows[0]);
  const maxCols = Math.max(...allRows.map((r) => r.length));

  const headers: string[] = possibleHeaderless
    ? Array.from({ length: maxCols }, (_, idx) => `col_${idx + 1}`)
    : Array.from({ length: maxCols }, (_, idx) => {
        const rawHeader = (allRows[0][idx] ?? '').trim();
        return rawHeader || `unnamed_col_${idx + 1}`;
      });

  const dataRows = possibleHeaderless ? allRows : allRows.slice(1);
  const totalRowsProfiled = dataRows.length;
  const rowsSentToLlm = Math.min(totalRowsProfiled, 20);
  const truncatedForLlm = totalRowsProfiled > 20;

  const hygieneRedFlags: string[] = [];
  const grainVerificationNotes: string[] = [];

  if (possibleHeaderless) {
    hygieneRedFlags.push('Possible headerless snippet detected — verify column names');
  }

  // Ragged row width check
  const raggedRows: number[] = [];
  dataRows.forEach((row, idx) => {
    if (row.length !== headers.length) {
      raggedRows.push(idx + (possibleHeaderless ? 1 : 2));
    }
  });
  if (raggedRows.length > 0) {
    hygieneRedFlags.push(
      `Inconsistent column counts detected on ${raggedRows.length} row(s) (rows ${raggedRows.slice(0, 5).join(', ')}${raggedRows.length > 5 ? '…' : ''}) — check unescaped delimiters or shifted columns.`,
    );
  }

  // Exact duplicate rows check
  const seenRowSignatures = new Map<string, number>();
  const duplicateRowNumbers: number[] = [];
  dataRows.forEach((row, idx) => {
    const normalizedRow = Array.from({ length: headers.length }, (_, c) => (row[c] ?? '').trim());
    const signature = normalizedRow.join('\u241F');
    const displayRowNum = idx + (possibleHeaderless ? 1 : 2);
    if (seenRowSignatures.has(signature)) {
      duplicateRowNumbers.push(displayRowNum);
    } else {
      seenRowSignatures.set(signature, displayRowNum);
    }
  });

  if (duplicateRowNumbers.length > 0) {
    hygieneRedFlags.push(
      `Exact duplicate rows detected: ${duplicateRowNumbers.length} duplicate row(s) (line ${duplicateRowNumbers.slice(0, 5).join(', ')}${duplicateRowNumbers.length > 5 ? '…' : ''}).`,
    );
  }

  // Embedded Total / Summary footer row check
  const embeddedFooterRows: Array<{ row_number: number; label: string }> = [];
  dataRows.forEach((row, idx) => {
    const firstNonEmpty = row.map((c) => c.trim()).find((c) => c.length > 0) ?? '';
    const displayRowNum = idx + (possibleHeaderless ? 1 : 2);
    if (
      firstNonEmpty &&
      (FOOTER_ROW_REGEX.test(firstNonEmpty) ||
        (FOOTER_PREFIX_REGEX.test(firstNonEmpty) && firstNonEmpty.length <= 28))
    ) {
      embeddedFooterRows.push({ row_number: displayRowNum, label: firstNonEmpty });
    }
  });

  if (embeddedFooterRows.length > 0) {
    const details = embeddedFooterRows
      .map((f) => `line ${f.row_number} ("${f.label}")`)
      .join(', ');
    hygieneRedFlags.push(
      `Excel export artifact: embedded Total/Summary footer row(s) detected at ${details} — must strip before aggregation to prevent double-counting.`,
    );
  }

  const footerLineSet = new Set(embeddedFooterRows.map((f) => f.row_number));
  const excelScientificFindings: Array<{ column: string; row_number: number; value: string }> = [];
  const entityFragmentationFindings: EntityFragmentationFinding[] = [];

  // Per-column profiling
  const columnProfiles: ColumnProfile[] = headers.map((colName, colIdx) => {
    const colIssues: string[] = [];
    const isIdLike = isPrimaryKeyCandidate(colName);
    const isNonPkDim = isNonPkDimensionColumn(colName);
    const isZipPostalCol = ZIP_POSTAL_COL_REGEX.test(colName);
    const isStateCol = STATE_COL_REGEX.test(colName);
    const isEntityNameCol = !isIdLike && !isNonPkDim && ENTITY_NAME_COL_REGEX.test(colName);

    let nonNullCount = 0;
    let nullOrSentinelCount = 0;
    const sentinelFound = new Set<string>();
    const rawNonNullValues: string[] = [];
    const uniqueExact = new Set<string>();

    // Date tracking
    const dateFormats = new Set<string>();
    let dateCount = 0;
    let hasDdMmEvidence = false;
    let hasMmDdEvidence = false;
    let ambiguousDateCount = 0;
    let slashOrNumericDashCount = 0;

    // Numeric / Currency tracking
    let numericLikeCount = 0;
    const currencySymbols = new Set<string>();
    let hasCurrencyPrefixOrSuffix = false;
    let hasBareNumeric = false;
    let hasCommaFormatted = false;
    let hasParenthesesNegative = false;
    let hasMinusNegative = false;
    const nonNumericStrays: string[] = [];

    // Categorical casing / whitespace drift tracking
    const normalizedToRawVariants = new Map<string, Set<string>>();

    dataRows.forEach((row, rIdx) => {
      const displayRowNum = rIdx + (possibleHeaderless ? 1 : 2);
      if (footerLineSet.has(displayRowNum)) {
        return; // Exclude embedded footer rows from column type skew
      }

      const rawVal = row[colIdx] ?? '';
      const trimmedVal = rawVal.trim();

      if (isNullOrSentinel(rawVal)) {
        nullOrSentinelCount += 1;
        if (trimmedVal !== '') {
          sentinelFound.add(trimmedVal);
        }
        return;
      }

      nonNullCount += 1;
      rawNonNullValues.push(rawVal);
      uniqueExact.add(trimmedVal);

      // Scientific notation check (Excel ID corruption)
      if (SCIENTIFIC_NOTATION_REGEX.test(trimmedVal)) {
        excelScientificFindings.push({
          column: colName,
          row_number: displayRowNum,
          value: trimmedVal,
        });
      }

      // Date classification
      const dateFmt = classifyDateFormat(trimmedVal);
      if (dateFmt) {
        dateCount += 1;
        dateFormats.add(dateFmt);

        const slashMatch = trimmedVal.match(SLASH_DATE_REGEX);
        const dashMatch = trimmedVal.match(DASH_DATE_NUMERIC_REGEX);
        const m = slashMatch ?? dashMatch;
        if (m) {
          slashOrNumericDashCount += 1;
          const partA = Number.parseInt(m[1], 10);
          const partB = Number.parseInt(m[2], 10);
          if (partA > 12 && partB <= 12) hasDdMmEvidence = true;
          else if (partB > 12 && partA <= 12) hasMmDdEvidence = true;
          else if (partA <= 12 && partB <= 12 && partA !== partB) ambiguousDateCount += 1;
        }
      }

      // Numeric / Currency check
      if (looksLikeNumericOrCurrency(trimmedVal)) {
        numericLikeCount += 1;
        const symMatch = trimmedVal.match(/(USD|EUR|GBP|CAD|AUD|\$|€|£|¥)/i);
        if (symMatch) {
          hasCurrencyPrefixOrSuffix = true;
          currencySymbols.add(symMatch[1].toUpperCase());
        } else {
          hasBareNumeric = true;
        }
        if (/,/.test(trimmedVal)) hasCommaFormatted = true;
        if (/^\s*(?:USD|EUR|GBP|CAD|AUD|\$|€|£|¥)?\s*\([\d,.]+\)\s*$/i.test(trimmedVal)) {
          hasParenthesesNegative = true;
        }
        if (/-/.test(trimmedVal)) hasMinusNegative = true;
      } else {
        nonNumericStrays.push(trimmedVal);
      }

      // Casing/whitespace variant tracking
      const normKey = trimmedVal.toLowerCase();
      if (!normalizedToRawVariants.has(normKey)) {
        normalizedToRawVariants.set(normKey, new Set());
      }
      normalizedToRawVariants.get(normKey)!.add(rawVal);
    });

    const analyzedRowCount = nonNullCount + nullOrSentinelCount;

    // 1 & 2. Missing / Sentinel Values + Primary Key & Grain Check (deduplicated for PK nulls)
    if (isIdLike) {
      const duplicateCount = nonNullCount - uniqueExact.size;
      if (duplicateCount > 0) {
        const msg = `Primary key violation in "${colName}": ${duplicateCount} duplicate identifier(s) detected across ${nonNullCount} non-null rows.`;
        colIssues.push(msg);
        hygieneRedFlags.push(msg);
      }
      if (nullOrSentinelCount > 0 && analyzedRowCount > 0) {
        const pct = Math.round((nullOrSentinelCount / analyzedRowCount) * 100);
        const sentinelNote =
          sentinelFound.size > 0
            ? ` (includes sentinel strings: ${Array.from(sentinelFound)
                .slice(0, 4)
                .map((s) => `"${s}"`)
                .join(', ')})`
            : '';
        const msg = `Primary key integrity issue in "${colName}": ${nullOrSentinelCount}/${analyzedRowCount} missing/null identifier(s) (${pct}%)${sentinelNote}.`;
        colIssues.push(msg);
        hygieneRedFlags.push(msg);
      }
    } else {
      if (nullOrSentinelCount > 0 && analyzedRowCount > 0) {
        const pct = Math.round((nullOrSentinelCount / analyzedRowCount) * 100);
        const sentinelNote =
          sentinelFound.size > 0
            ? ` (includes sentinel strings: ${Array.from(sentinelFound)
                .slice(0, 4)
                .map((s) => `"${s}"`)
                .join(', ')})`
            : '';
        const msg = `Missing/null values in "${colName}": ${nullOrSentinelCount}/${analyzedRowCount} rows (${pct}%)${sentinelNote}.`;
        colIssues.push(msg);
        if (sentinelFound.size > 0 || pct >= 15) {
          hygieneRedFlags.push(msg);
        }
      }

      if (
        !isNonPkDim &&
        analyzedRowCount >= 2 &&
        analyzedRowCount <= 25 &&
        nullOrSentinelCount === 0 &&
        uniqueExact.size === analyzedRowCount &&
        numericLikeCount / Math.max(nonNullCount, 1) < 0.8
      ) {
        const note = `Column "${colName}" is unique in sample — verify table grain.`;
        grainVerificationNotes.push(note);
      }
    }

    // 2b. Geographic / Postal Formatting Consistency (never treated as PK violations)
    if (isZipPostalCol && nonNullCount >= 2) {
      const zipFormats = new Set<string>();
      for (const rawVal of rawNonNullValues) {
        const v = rawVal.trim();
        if (/^\d{5}$/.test(v)) zipFormats.add('5-digit ZIP');
        else if (/^\d{5}-\d{4}$/.test(v)) zipFormats.add('ZIP+4');
        else if (/^\d{4}$/.test(v)) zipFormats.add('4-digit (stripped leading zero)');
        else zipFormats.add('non-standard postal format');
      }
      if (zipFormats.size > 1 || zipFormats.has('4-digit (stripped leading zero)')) {
        const msg = `Inconsistent postal/ZIP formatting in "${colName}": detected ${Array.from(zipFormats).join(' + ')} — normalize format before geographic grouping.`;
        colIssues.push(msg);
        hygieneRedFlags.push(msg);
      }
    }

    if (isStateCol && nonNullCount >= 2) {
      let hasTwoLetter = false;
      let hasFullName = false;
      for (const rawVal of rawNonNullValues) {
        const v = rawVal.trim();
        if (/^[A-Za-z]{2}$/.test(v)) hasTwoLetter = true;
        else if (/^[A-Za-z\s]{4,}$/.test(v)) hasFullName = true;
      }
      if (hasTwoLetter && hasFullName) {
        const msg = `Inconsistent geographic formatting in "${colName}": mixes 2-letter abbreviations and full state names — standardize before grouping.`;
        colIssues.push(msg);
        hygieneRedFlags.push(msg);
      }
    }

    // 3. Mixed & Ambiguous Dates
    const dateRatio = nonNullCount > 0 ? dateCount / nonNullCount : 0;
    if (dateCount >= 2 && dateRatio >= 0.4) {
      if (dateFormats.size > 1) {
        const msg = `Mixed date formats in "${colName}": detected ${Array.from(dateFormats).join(' + ')} formats.`;
        colIssues.push(msg);
        hygieneRedFlags.push(msg);
      }
      if (hasDdMmEvidence && hasMmDdEvidence) {
        const msg = `Conflicting MM/DD vs. DD/MM date ordering in "${colName}" — parsing will silently corrupt dates without source-system rules.`;
        colIssues.push(msg);
        hygieneRedFlags.push(msg);
      } else if (
        slashOrNumericDashCount > 0 &&
        !hasDdMmEvidence &&
        !hasMmDdEvidence &&
        ambiguousDateCount > 0
      ) {
        const msg = `Ambiguous MM/DD vs. DD/MM dates in "${colName}" (${ambiguousDateCount} ambiguous row(s)) — confirm source locale before parsing.`;
        colIssues.push(msg);
        hygieneRedFlags.push(msg);
      }
    }

    // 4. Inconsistent numeric/currency formatting (ONLY when >=50% non-null values look numeric/currency-like; skip postal/ID/date columns)
    const numericRatio = nonNullCount > 0 ? numericLikeCount / nonNullCount : 0;
    const isNumericCurrencyCol =
      !isIdLike && !isZipPostalCol && dateRatio < 0.4 && nonNullCount >= 2 && numericRatio >= 0.5;
    if (isNumericCurrencyCol) {
      const formatProblems: string[] = [];
      if (currencySymbols.size > 1) {
        formatProblems.push(`mixed currencies (${Array.from(currencySymbols).join(', ')})`);
      }
      if (hasCurrencyPrefixOrSuffix && hasBareNumeric) {
        formatProblems.push('mixed currency-formatted and raw numeric strings');
      }
      if (hasParenthesesNegative && hasMinusNegative) {
        formatProblems.push('mixed accounting parentheses and minus signs for negatives');
      } else if (hasParenthesesNegative) {
        formatProblems.push('accounting-style parenthesized negatives requiring ETL normalization');
      }
      if (hasCommaFormatted && hasBareNumeric && !hasCurrencyPrefixOrSuffix) {
        formatProblems.push('inconsistent thousands-separator commas');
      }
      if (nonNumericStrays.length > 0) {
        formatProblems.push(
          `non-numeric text stray(s) (${nonNumericStrays
            .slice(0, 3)
            .map((v) => `"${v}"`)
            .join(', ')})`,
        );
      }

      if (formatProblems.length > 0) {
        const msg = `Inconsistent numeric/currency formatting in "${colName}": ${formatProblems.join('; ')}.`;
        colIssues.push(msg);
        hygieneRedFlags.push(msg);
      }
    }

    // 5. Person & Entity Fragmentation Check (punctuation/whitespace variants & initial-plus-surname collisions)
    let flaggedEntityFragmentation = false;
    if (isEntityNameCol && dateRatio < 0.4 && !isNumericCurrencyCol && nonNullCount >= 2) {
      const distinctRawForEntity = Array.from(new Set(rawNonNullValues));
      const fragmentation = detectEntityFragmentation(colName, distinctRawForEntity);
      if (fragmentation) {
        flaggedEntityFragmentation = true;
        entityFragmentationFindings.push(fragmentation);
        const msg = `Entity Fragmentation Warning in "${colName}": ${fragmentation.cluster_count} probable duplicate entity group(s) detected (${fragmentation.collision_types.join(' and ')}) — uncleaned variants will split performance metrics across duplicate rows and require an entity-mapping lookup table in Phase 1 scoping.`;
        colIssues.push(msg);
        hygieneRedFlags.push(msg);
      }
    }

    // 6. Categorical casing / whitespace drift (low-cardinality text columns; skip if already covered by Entity Fragmentation Warning)
    const isLowCardinalityText =
      !isIdLike &&
      !isZipPostalCol &&
      !flaggedEntityFragmentation &&
      dateRatio < 0.4 &&
      !isNumericCurrencyCol &&
      nonNullCount >= 2 &&
      normalizedToRawVariants.size <= 15 &&
      normalizedToRawVariants.size < nonNullCount;

    if (isLowCardinalityText) {
      const driftExamples: string[] = [];
      for (const variants of normalizedToRawVariants.values()) {
        if (variants.size > 1) {
          const list = Array.from(variants)
            .slice(0, 3)
            .map((v) => `"${v}"`)
            .join(' vs. ');
          driftExamples.push(list);
        }
      }
      if (driftExamples.length > 0) {
        const msg = `Categorical casing/whitespace drift in "${colName}": ${driftExamples.slice(0, 3).join('; ')}.`;
        colIssues.push(msg);
        hygieneRedFlags.push(msg);
      }
    }

    // Infer display column type
    let inferredType: ColumnProfile['inferred_type'] = 'text';
    if (nonNullCount === 0) {
      inferredType = 'empty';
    } else if (isIdLike) {
      inferredType = 'id';
    } else if (dateRatio >= 0.5) {
      inferredType = 'date';
    } else if (isNumericCurrencyCol) {
      inferredType = 'numeric_currency';
    } else if (isNonPkDim || (normalizedToRawVariants.size <= 12 && normalizedToRawVariants.size < nonNullCount)) {
      inferredType = 'categorical';
    }

    return {
      name: colName,
      index: colIdx,
      inferred_type: inferredType,
      is_id_like: isIdLike,
      non_null_count: nonNullCount,
      null_or_sentinel_count: nullOrSentinelCount,
      unique_count: uniqueExact.size,
      sentinel_values_found: Array.from(sentinelFound),
      issues: Array.from(new Set(colIssues)),
    };
  });

  if (excelScientificFindings.length > 0) {
    const affectedCols = Array.from(new Set(excelScientificFindings.map((f) => `"${f.column}"`)));
    const sample = excelScientificFindings[0];
    hygieneRedFlags.push(
      `Excel scientific notation corruption in ${affectedCols.join(', ')} (e.g., "${sample.value}" on line ${sample.row_number}) — trailing digits may be permanently lost in source export.`,
    );
  }

  const dedupedHygieneFlags = Array.from(new Set(hygieneRedFlags));

  // Deterministic risk estimate
  let riskEstimate: PricingRiskLevel = 'LOW';
  const highSeverityCount =
    (duplicateRowNumbers.length > 0 ? 1 : 0) +
    (embeddedFooterRows.length > 0 ? 1 : 0) +
    (excelScientificFindings.length > 0 ? 1 : 0) +
    (entityFragmentationFindings.length > 0 ? 1 : 0) +
    (possibleHeaderless ? 1 : 0) +
    dedupedHygieneFlags.filter((f) =>
      /Primary key violation|Conflicting MM\/DD|Mixed date formats|Inconsistent numeric/i.test(f),
    ).length;

  if (highSeverityCount >= 2 || dedupedHygieneFlags.length >= 4) {
    riskEstimate = 'HIGH';
  } else if (highSeverityCount >= 1 || dedupedHygieneFlags.length >= 1) {
    riskEstimate = 'MEDIUM';
  }

  return {
    csv_provided: true,
    delimiter: parsed.delimiter,
    delimiter_label: parsed.delimiterLabel,
    total_rows_profiled: totalRowsProfiled,
    rows_sent_to_llm: rowsSentToLlm,
    truncated_for_llm: truncatedForLlm,
    column_count: headers.length,
    headers,
    possible_headerless: possibleHeaderless,
    exact_duplicate_row_count: duplicateRowNumbers.length,
    exact_duplicate_row_numbers: duplicateRowNumbers,
    embedded_footer_rows: embeddedFooterRows,
    excel_scientific_notation_findings: excelScientificFindings,
    entity_fragmentation_findings: entityFragmentationFindings,
    hygiene_red_flags: dedupedHygieneFlags,
    grain_verification_notes: grainVerificationNotes,
    columns: columnProfiles,
    deterministic_risk_estimate: riskEstimate,
  };
}
