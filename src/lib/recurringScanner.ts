import type { RecurringScanReport } from './types.ts';

const RECURRING_PATTERNS: Array<{ canonical: string; regex: RegExp }> = [
  { canonical: 'weekly', regex: /\b(?:bi-?weekly|weekly)\b/gi },
  { canonical: 'daily', regex: /\bdaily\b/gi },
  { canonical: 'monthly', regex: /\bmonthly\b/gi },
  { canonical: 'quarterly', regex: /\bquarterly\b/gi },
  { canonical: 'ongoing', regex: /\bongoing\b/gi },
  { canonical: 'recurring', regex: /\brecurring\b/gi },
  { canonical: 'automate', regex: /\b(?:automate|automation|automating)\b/gi },
  { canonical: 'automated', regex: /\bautomated\b/gi },
  { canonical: 'schedule', regex: /\b(?:schedule|scheduled|scheduling)\b/gi },
  { canonical: 'refresh', regex: /\b(?:auto-?refresh|refresh(?:es|ed|ing)?)\b/gi },
  { canonical: 'live', regex: /\blive\b/gi },
  { canonical: 'real-time', regex: /\breal[\s-]?time\b/gi },
  { canonical: 'sync', regex: /\b(?:sync|synced|syncing|auto-?sync)\b/gi },
  { canonical: 'etl', regex: /\betl\b/gi },
  { canonical: 'pipeline', regex: /\bpipelines?\b/gi },
  { canonical: 'retainer', regex: /\bretainer\b/gi },
];

export function scanRecurringTriggers(clientMessage: string): RecurringScanReport {
  const matchedKeywords = new Set<string>();
  const excerpts: string[] = [];
  const seenExcerpts = new Set<string>();

  if (!clientMessage || !clientMessage.trim()) {
    return {
      detected: false,
      matched_keywords: [],
      matched_excerpts: [],
    };
  }

  for (const { canonical, regex } of RECURRING_PATTERNS) {
    regex.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(clientMessage)) !== null) {
      matchedKeywords.add(canonical);
      const start = Math.max(0, match.index - 28);
      const end = Math.min(clientMessage.length, match.index + match[0].length + 36);
      const snippet = clientMessage
        .slice(start, end)
        .replace(/\s+/g, ' ')
        .trim();
      const formatted = `${start > 0 ? '…' : ''}${snippet}${end < clientMessage.length ? '…' : ''}`;
      if (!seenExcerpts.has(formatted) && excerpts.length < 6) {
        seenExcerpts.add(formatted);
        excerpts.push(formatted);
      }
    }
  }

  return {
    detected: matchedKeywords.size > 0,
    matched_keywords: Array.from(matchedKeywords),
    matched_excerpts: excerpts,
  };
}
