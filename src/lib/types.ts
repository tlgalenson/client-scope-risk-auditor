export type SupportStatus =
  | 'SUPPORTED'
  | 'PARTIAL_NEEDS_RULES'
  | 'MISSING_REQUIRED_FIELDS'
  | 'UNVERIFIED_NO_CSV';

export type PricingRiskLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'UNVERIFIED';

export interface MetricDefinition {
  metric_name: string;
  formula: string;
  grain: string;
  required_columns: string[];
  support_status: SupportStatus;
  gap_note: string;
}

export interface Card1ReframedMetrics {
  underlying_business_decision: string;
  reframed_questions: string[];
  metric_definitions: MetricDefinition[];
  phase_split_required: boolean;
  phase_1_scope: string;
  phase_2_retainer_scope: string;
  scope_creep_and_missing_context_flags: string[];
}

export interface Card2HygieneAndPricingAudit {
  csv_provided: boolean;
  pricing_risk_level: PricingRiskLevel;
  observed_hygiene_red_flags: string[];
  data_request_checklist: string[];
  hidden_effort_drivers: string[];
  quote_guardrail: string;
}

export interface Card3DiscoveryReply {
  reply_text: string;
}

export interface LlmAuditResult {
  card_1_reframed_metrics: Card1ReframedMetrics;
  card_2_hygiene_and_pricing_audit: Card2HygieneAndPricingAudit;
  card_3_discovery_reply: Card3DiscoveryReply;
}

export interface Tier1Finding {
  type: 'SSN' | 'MBI';
  source: 'client_message' | 'csv_snippet';
  location: string;
  redacted_preview: string;
}

export interface ScrubReport {
  strict_hipaa_mode: boolean;
  tier1_detected: boolean;
  blocked_by_strict_hipaa: boolean;
  tier1_counts: {
    ssn: number;
    mbi: number;
  };
  tier1_findings: Tier1Finding[];
  tier2_counts: {
    name: number;
    email: number;
    phone: number;
    address: number;
    dob: number;
  };
  total_tokens_masked: number;
  unique_entities_mapped: number;
  scrubbed_client_message: string;
  scrubbed_csv_for_llm: string;
}

export interface ColumnProfile {
  name: string;
  index: number;
  inferred_type: 'id' | 'date' | 'numeric_currency' | 'categorical' | 'text' | 'empty';
  is_id_like: boolean;
  non_null_count: number;
  null_or_sentinel_count: number;
  unique_count: number;
  sentinel_values_found: string[];
  issues: string[];
}

export interface EntityFragmentationFinding {
  column: string;
  cluster_count: number;
  variant_count: number;
  collision_types: Array<'punctuation/whitespace variants' | 'initial-plus-surname collisions'>;
}

export interface CsvProfileReport {
  csv_provided: boolean;
  delimiter: ',' | '\t' | ';' | '|' | null;
  delimiter_label: string;
  total_rows_profiled: number;
  rows_sent_to_llm: number;
  truncated_for_llm: boolean;
  column_count: number;
  headers: string[];
  possible_headerless: boolean;
  exact_duplicate_row_count: number;
  exact_duplicate_row_numbers: number[];
  embedded_footer_rows: Array<{ row_number: number; label: string }>;
  excel_scientific_notation_findings: Array<{ column: string; row_number: number; value: string }>;
  entity_fragmentation_findings: EntityFragmentationFinding[];
  hygiene_red_flags: string[];
  grain_verification_notes: string[];
  columns: ColumnProfile[];
  deterministic_risk_estimate: PricingRiskLevel;
}

export interface RecurringScanReport {
  detected: boolean;
  matched_keywords: string[];
  matched_excerpts: string[];
}

export type LlmExecutionStatus =
  | 'COMPLETED'
  | 'DEMO_SHOWCASE'
  | 'BLOCKED_HIPAA'
  | 'OFFLINE_NO_KEY'
  | 'ERROR';

export interface AuditApiResponse {
  audit_id: string;
  timestamp_iso: string;
  llm_status: LlmExecutionStatus;
  llm_error?: string;
  scrub_report: ScrubReport;
  csv_profile: CsvProfileReport;
  recurring_scan: RecurringScanReport;
  llm_audit: LlmAuditResult | null;
}

export interface SampleScenario {
  id: string;
  label: string;
  summary: string;
  strict_hipaa_default: boolean;
  client_message: string;
  csv_snippet: string;
}
