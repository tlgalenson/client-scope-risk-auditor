import { SAMPLE_SCENARIOS } from './sampleScenarios.ts';
import type { LlmAuditResult } from './types.ts';

const DEMO_SNAPSHOTS_BY_ID: Record<string, LlmAuditResult> = {
  'dirty-ecom-weekly': {
    card_1_reframed_metrics: {
      underlying_business_decision:
        'Decide whether to double paid acquisition spend next quarter by comparing true channel-level net revenue, retention, and customer lifetime value.',
      reframed_questions: [
        'What is net revenue by acquisition channel after deducting refunds, accounting-formatted credits, and stripped summary rows?',
        'What percentage of first-time buyers place a repeat order within 30, 60, and 90 days segmented by acquisition channel?',
        'What is true cohort churn and 90-day LTV by channel once duplicate orders, null order identifiers, and truncated Excel IDs are reconciled?',
      ],
      metric_definitions: [
        {
          metric_name: 'Net Revenue by Channel',
          formula:
            'SUM(normalized_net_amount) WHERE status IN ("Completed", "Refunded") AND row is not a summary footer',
          grain: 'Order-level (order_id), rolled up by channel and order month',
          required_columns: ['order_id', 'order_date', 'channel', 'net_amount', 'status'],
          support_status: 'PARTIAL_NEEDS_RULES',
          gap_note:
            'Requires ETL cleaning for mixed currency strings, parenthesized negatives, "TBD" text strays, mixed/ambiguous dates, and channel casing drift.',
        },
        {
          metric_name: 'Repeat Customer Rate',
          formula:
            'COUNT(DISTINCT customer_email with >= 2 Completed orders) / COUNT(DISTINCT customer_email with >= 1 Completed order)',
          grain: 'Customer-level (customer_email) by first-order acquisition channel',
          required_columns: ['customer_email', 'order_id', 'order_date', 'status', 'channel'],
          support_status: 'PARTIAL_NEEDS_RULES',
          gap_note:
            'Sample contains sentinel "N/A" in customer_email and duplicate/missing order_id rows; requires confirmation of guest-checkout handling and canonical customer key.',
        },
        {
          metric_name: 'Customer Churn Rate & LTV',
          formula:
            'Churn = 1 - (Active Cohort Customers in Period t / Cohort Size); LTV = Cumulative Net Margin per Customer over defined horizon',
          grain: 'Customer acquisition cohort month x acquisition channel',
          required_columns: [
            'customer_email',
            'order_date',
            'net_amount',
            'cogs_or_gross_margin',
            'ad_spend_by_channel',
          ],
          support_status: 'MISSING_REQUIRED_FIELDS',
          gap_note:
            'Sample lacks COGS/margin data for true LTV and lacks paid acquisition spend needed to evaluate doubling ad spend; non-subscription churn window (e.g., 90-day inactivity) is undefined.',
        },
      ],
      phase_split_required: true,
      phase_1_scope:
        'Fixed-scope Discovery & Baseline Build: ingest raw API/database exports (replacing corrupted Excel files), standardize dates/currencies/channel taxonomies, deduplicate orders, confirm churn/LTV business rules, and deliver an initial executive retention & channel-revenue dashboard.',
      phase_2_retainer_scope:
        'Separate Monthly Retainer: automated weekly Monday-morning Shopify + Stripe ETL sync, scheduled dashboard refresh, schema-drift alerting, and ongoing data-quality monitoring.',
      scope_creep_and_missing_context_flags: [
        'Target BI / deliverable stack is unspecified (Looker Studio, Power BI, Tableau, Metabase, or web dashboard).',
        'Source access method is unverified — direct Shopify/Stripe API credentials vs. manual spreadsheet exports drastically change effort.',
        'Total historical row volume and required backfill timeframe are unknown.',
        'Evaluating paid spend expansion requires ad-platform spend data (Google/Meta Ads) not included in the Shopify/Stripe sample.',
      ],
    },
    card_2_hygiene_and_pricing_audit: {
      csv_provided: true,
      pricing_risk_level: 'HIGH',
      observed_hygiene_red_flags: [
        'Exact duplicate rows detected on line 5 (duplicated order record).',
        'Excel export artifact: embedded "Total" footer row at line 11 will double-count revenue unless stripped prior to aggregation.',
        'Excel scientific notation corruption in "order_id" (1.04582E+11 on line 2) — trailing digits may already be permanently lost.',
        'Primary key violation and missing identifier in "order_id": duplicate IDs and a blank order_id row prevent reliable order-grain joins.',
        'Mixed and conflicting date formats in "order_date" (ISO, Slash with timestamps, Dash, Named Month, plus conflicting MM/DD vs. DD/MM ordering).',
        'Inconsistent numeric/currency formatting in "net_amount": mixes "$1,240.00", bare numbers, "USD 450", accounting parentheses "($120.00)", minus signs, and non-numeric "TBD".',
        'Categorical casing/whitespace drift in "channel" and "status" (e.g., "Paid Search" vs. "paid search", "Completed" vs. "completed ", "PENDING" vs. "Pending") plus sentinel strings ("N/A", "unknown").',
      ],
      data_request_checklist: [],
      hidden_effort_drivers: [
        'Client assumes Shopify + Stripe exports are "pretty clean," creating severe expectation mismatch against a $2,500 fixed quote.',
        'Reconciling Shopify orders with Stripe payouts/refunds requires a deterministic join-key audit before dashboard design.',
        'Weekly automated sync requires hosted orchestration, credential management, and failure alerting — never bundle into a one-time fixed price.',
      ],
      quote_guardrail:
        'Do NOT accept a $2,500 fixed quote on this export. Propose a paid Phase 1 Data Audit & Baseline Dashboard after verifying direct Shopify/Stripe API access, and quote Monday-morning weekly ETL automation strictly as a separate Phase 2 retainer.',
    },
    card_3_discovery_reply: {
      reply_text:
        'Thanks for reaching out—we can help give your VP of Growth clean channel LTV and retention numbers to guide Q2 spend. Before quoting fixed-price, our quick scan of the sample flagged a few data-prep items (mixed currency/date formats, duplicate and blank order IDs, an Excel-truncated ID, and a Total row) that would distort metrics if left uncleaned. To scope accurately, could you confirm: (1) Can we pull directly from Shopify/Stripe rather than Excel exports? (2) Which BI tool should host the dashboard, and how many years of history are in scope? (3) Should we price the initial cleaned dashboard as Phase 1 and the automated Monday weekly sync as a separate Phase 2 retainer?',
    },
  },
  'healthcare-hipaa-block': {
    card_1_reframed_metrics: {
      underlying_business_decision:
        'Prioritize clinical follow-up and revenue-cycle appeals by identifying preventable 30-day Medicare Advantage readmissions and recoverable denied claims.',
      reframed_questions: [
        'What is the 30-day all-cause readmission rate across Medicare Advantage discharges once admit/discharge timestamps and patient keys are standardized?',
        'What is the total dollar volume and count of denied claims by denial reason and clinic, separating appeals still within timely-filing windows?',
      ],
      metric_definitions: [
        {
          metric_name: '30-Day Hospital Readmission Rate',
          formula:
            'COUNT(index admissions with subsequent inpatient admission <= 30 days of discharge_date for same patient key) / COUNT(eligible index discharges)',
          grain: 'Inpatient episode (claim_id / patient key)',
          required_columns: ['claim_id', 'medicare_mbi_or_deid_key', 'admit_date', 'discharge_date'],
          support_status: 'MISSING_REQUIRED_FIELDS',
          gap_note:
            'Sample provides admit_date but lacks discharge_date, inpatient/outpatient claim type, and planned-readmission exclusions required for CMS-aligned 30-day calculations.',
        },
        {
          metric_name: 'Denied Claim Recovery Opportunity',
          formula: 'SUM(normalized_billed_amount) WHERE claim_status = "Denied" AND appealable_flag = TRUE',
          grain: 'Claim-level (claim_id)',
          required_columns: ['claim_id', 'billed_amount', 'claim_status', 'denial_reason_code'],
          support_status: 'PARTIAL_NEEDS_RULES',
          gap_note:
            'Sample includes billed_amount and claim_status (with casing/null drift) but lacks CARC/RARC denial reason codes and payer-allowed amounts to estimate realistic recovery.',
        },
      ],
      phase_split_required: true,
      phase_1_scope:
        'BAA & De-Identification Setup + Phase 1 Diagnostic Audit: establish HIPAA-compliant environment with surrogate patient keys (no raw SSNs/MBIs), standardize claim dates/amounts/statuses, and deliver baseline readmission and denial-recovery analysis.',
      phase_2_retainer_scope:
        'Separate Monthly Retainer: scheduled monthly claims ingestion, automated validation checks, and ongoing readmission/denial dashboard refresh.',
      scope_creep_and_missing_context_flags: [
        'HIPAA compliance & Business Associate Agreement (BAA) requirements must be finalized before accessing production PHI.',
        'Discharge dates, denial reason codes (CARC/RARC), and clinic location columns are absent from the sample extract.',
        'Target reporting platform, EHR/billing system connector, and historical claim volume are unspecified.',
      ],
    },
    card_2_hygiene_and_pricing_audit: {
      csv_provided: true,
      pricing_risk_level: 'HIGH',
      observed_hygiene_red_flags: [
        'Regulated PHI (SSNs and Medicare MBIs) appeared in raw intake text/extract — requires de-identified surrogate keys and HIPAA-compliant storage before work begins.',
        'Mixed date formats in "admit_date" and "dob" (ISO, Slash, Named Month) plus ambiguous MM/DD vs. DD/MM slash dates.',
        'Inconsistent numeric/currency formatting and sentinel "N/A" values in "billed_amount" (mixes "$4,850.00", bare "3200.00", and "N/A").',
        'Categorical casing/whitespace drift in "claim_status" ("pending" vs. "Pending ").',
      ],
      data_request_checklist: [],
      hidden_effort_drivers: [
        'HIPAA / BAA security boundary and de-identification pipeline add mandatory compliance overhead.',
        'Accurate 30-day readmission logic requires discharge dates and encounter classification (inpatient vs. ED/observation).',
        'Monthly automated refresh requires scheduled pipeline ownership separate from initial analytics delivery.',
      ],
      quote_guardrail:
        'Do not quote until BAA/de-identification rules are confirmed and a de-identified schema including discharge_date and denial_reason_code is provided. Separate Phase 1 baseline analysis from a Phase 2 monthly refresh retainer.',
    },
    card_3_discovery_reply: {
      reply_text:
        'Thank you for sharing the overview. We can help quantify 30-day readmission drivers and denied-claim recovery opportunities, while keeping strict HIPAA guardrails in place—please send de-identified samples using surrogate IDs rather than SSNs or Medicare MBIs. Before we quote, could you confirm: (1) Do we have a BAA and approved environment for PHI processing? (2) Does your full extract include discharge dates, claim type, and CARC/RARC denial codes (not shown in the snippet)? (3) Would you like Phase 1 scoped as the cleaned baseline analysis, with the automated monthly refresh priced separately as a Phase 2 retainer?',
    },
  },
  'vague-no-csv': {
    card_1_reframed_metrics: {
      underlying_business_decision:
        'Build an investor-ready board narrative for next month’s Series B pitch showing durable customer health and predictable sales pipeline velocity.',
      reframed_questions: [
        'Which specific customer-health inputs (product usage, renewal status, support volume, or NPS) define healthy vs. at-risk accounts for the board?',
        'What is median sales cycle length, stage-to-stage conversion rate, and weighted pipeline velocity by segment across Salesforce and HubSpot?',
        'How do records reconcile between HubSpot, Salesforce, and ops Google Sheets when account names or opportunity stages disagree?',
      ],
      metric_definitions: [
        {
          metric_name: 'Customer Health Score & Net Revenue Retention (NRR)',
          formula:
            'NRR = (Starting ARR + Expansion - Contraction - Churn) / Starting ARR; Health Tier based on agreed usage/renewal rubric',
          grain: 'Account-month across ~400 B2B SaaS accounts',
          required_columns: ['account_id', 'arr_or_mrr', 'renewal_date', 'usage_or_health_signals'],
          support_status: 'UNVERIFIED_NO_CSV',
          gap_note: 'No CSV or schema provided yet; cannot verify whether ARR history or health signals exist cleanly across systems.',
        },
        {
          metric_name: 'Sales Pipeline Velocity',
          formula:
            '(Qualified Opportunities x Average Deal Size x Win Rate) / Average Sales Cycle Length (Days)',
          grain: 'Opportunity-level (opportunity_id) by stage and segment',
          required_columns: [
            'opportunity_id',
            'account_id',
            'stage',
            'stage_entered_date',
            'amount',
            'close_date',
          ],
          support_status: 'UNVERIFIED_NO_CSV',
          gap_note: 'No sample extract supplied; requires verifying Salesforce stage-history tracking and HubSpot lead attribution keys.',
        },
      ],
      phase_split_required: false,
      phase_1_scope:
        'One-Time Series B Board Pack & Data Reconciliation: audit HubSpot, Salesforce, and Google Sheet schemas, confirm board KPI definitions, reconcile the ~400 accounts into a unified model, and deliver investor-ready executive charts/tables.',
      phase_2_retainer_scope: '',
      scope_creep_and_missing_context_flags: [
        'Zero sample data provided — pricing risk is strictly UNVERIFIED until schemas and 20-row exports are inspected.',
        'Multi-source join risk across HubSpot, Salesforce, and ad-hoc Google Sheets often hides missing foreign keys and manual overrides.',
        'Deliverable format is undefined (board slide deck visuals, BI dashboard, or spreadsheet model).',
        'Compressed timeline ("before our Series B pitch next month") creates rush-delivery risk if access and definitions lag.',
      ],
    },
    card_2_hygiene_and_pricing_audit: {
      csv_provided: false,
      pricing_risk_level: 'UNVERIFIED',
      observed_hygiene_red_flags: [],
      data_request_checklist: [
        '15–20 row anonymized sample exports from HubSpot, Salesforce (Accounts + Opportunities + Stage History), and each ops Google Sheet.',
        'Confirmation of the shared account identifier (e.g., Salesforce Account ID) used to join across all three sources.',
        'Written definitions of "customer health" and target board metrics (e.g., NRR, Gross Retention, Pipeline Velocity).',
        'Preferred deliverable stack (Slide deck exhibits, Looker/Power BI/Tableau, or Excel/Sheets model) and exact Series B pitch deadline.',
        'Total historical timeframe and row counts required for trend charts.',
      ],
      hidden_effort_drivers: [
        'Reconciling manual ops Google Sheets against CRM objects frequently consumes 50%+ of project hours.',
        'Tight Series B board deadline leaves minimal buffer for late schema surprises or undefined KPI formulas.',
      ],
      quote_guardrail:
        'Do NOT issue a fixed-price quote today without seeing sample exports. Offer a quick data-schema review first (or a fixed-fee Discovery Sprint) once 20-row anonymized extracts from HubSpot, Salesforce, and the ops spreadsheets are shared.',
    },
    card_3_discovery_reply: {
      reply_text:
        'Congrats on the upcoming Series B pitch—we regularly build investor-ready retention and pipeline-velocity models across HubSpot, Salesforce, and ops spreadsheets. Because multi-source joins are where hidden effort lives, I want to avoid guessing on a fixed price before seeing the structure. Could you share: (1) Anonymized 15–20 row exports from HubSpot, Salesforce, and the ops Google Sheets? (2) Whether a shared Account ID links all three sources? (3) Your target deliverable (board deck exhibits vs. live BI dashboard) and exact pitch date? Once I review those samples, I can send a firm estimate quickly.',
    },
  },
  'data-eng-migration': {
    card_1_reframed_metrics: {
      underlying_business_decision:
        'Safely cut over invoicing on the 1st of the month by migrating and deduplicating the acquired company’s legacy customer ledger into PostgreSQL with zero lost accounts or billing errors.',
      reframed_questions: [
        'What survivorship rules determine the winning record when an acct_id appears multiple times with slightly different company names or addresses (e.g., legal suffix variants)?',
        'How should null/sentinel balances and parenthesized credit balances be represented in the target PostgreSQL schema before invoicing cutover?',
        'What automated reconciliation checks must pass to sign off on zero lost accounts and exact balance parity?',
      ],
      metric_definitions: [
        {
          metric_name: 'Deliverable: Deterministic Entity Deduplication & Survivorship',
          formula:
            '100% of duplicate acct_id and fragmented company_name variants resolved via reviewed entity-mapping lookup table with deterministic winner rules',
          grain: 'Canonical customer account (acct_id) in target PostgreSQL table',
          required_columns: ['acct_id', 'company_name', 'contact_name', 'billing_address', 'status'],
          support_status: 'PARTIAL_NEEDS_RULES',
          gap_note:
            'Sample contains duplicate acct_id rows (ACCT-101) and fragmented company_name legal-suffix variants; requires client sign-off on survivorship rules and lookup mapping.',
        },
        {
          metric_name: 'Deliverable: Contact & Financial Field Standardization',
          formula:
            'Phones normalized to E.164/10-digit format; addresses standardized (St/Street, Ste/Suite); balance_due parsed to NUMERIC(12,2) with accounting parentheses converted to signed decimals; status normalized to canonical enum',
          grain: 'Account-level attribute normalization prior to PostgreSQL load',
          required_columns: ['billing_address', 'phone', 'balance_due', 'status'],
          support_status: 'PARTIAL_NEEDS_RULES',
          gap_note:
            'Sample shows mixed currency/parentheses/null strings in balance_due, mixed phone formats, and casing drift in status.',
        },
        {
          metric_name: 'Deliverable: Migration Reconciliation Report',
          formula:
            'Source distinct canonical accounts = Target inserted + merged accounts; SUM(source valid balances) = SUM(target balances) + quarantined null/exception ledger = 0 variance',
          grain: 'Batch migration run summary + exception quarantine table',
          required_columns: ['acct_id', 'balance_due', 'status'],
          support_status: 'SUPPORTED',
          gap_note:
            'Reconciliation logic is directly supported once target PostgreSQL schema DDL and cutover exception handling for null balances are confirmed.',
        },
      ],
      phase_split_required: false,
      phase_1_scope:
        'One-Time Legacy Ledger Migration: build an idempotent Python/SQL migration pipeline, create a client-reviewed entity-mapping lookup table for fragmented company_name variants, normalize phone/address/balance/status fields, load into staging PostgreSQL, and deliver a zero-variance reconciliation report.',
      phase_2_retainer_scope: '',
      scope_creep_and_missing_context_flags: [
        'Total legacy row volume and whether invoicing history (not just account headers) must also re-point foreign keys after merging duplicate acct_id rows.',
        'Target PostgreSQL DDL, staging access credentials, and exact cutover window before the 1st are unspecified.',
        'Address standardization scope (regex abbreviation cleanup vs. USPS/external geocoding validation API) significantly impacts effort.',
      ],
    },
    card_2_hygiene_and_pricing_audit: {
      csv_provided: true,
      pricing_risk_level: 'HIGH',
      observed_hygiene_red_flags: [
        'Primary key violation in "acct_id": duplicate identifier detected across non-null rows (must define survivorship and foreign-key remapping rules).',
        'Entity Fragmentation Warning in "company_name": probable duplicate entity variants (corporate suffix variation) will split billing/account metrics across rows and require an entity-mapping lookup table in Phase 1 scoping.',
        'Inconsistent numeric/currency formatting and missing/sentinel values in "balance_due" (mixes "$14,200.00", bare "9500", parenthesized "(450.00)", and literal "null").',
        'Categorical casing/whitespace drift in "status" ("Active", "active ", "ACTIVE") and sentinel "N/A" values in contact/phone columns.',
      ],
      data_request_checklist: [],
      hidden_effort_drivers: [
        'Merging duplicate acct_id records often requires cascading ID remapping across historical invoices/payments tables.',
        'Hard cutover deadline ("before invoicing on the 1st") leaves zero room for unreviewed edge cases.',
        'Address normalization expectations (simple abbreviation rules vs. USPS validation API) must be bounded upfront.',
      ],
      quote_guardrail:
        'Quote fixed-price ONLY after receiving the target PostgreSQL schema, total record count, and confirmation of whether downstream invoice/payment tables need foreign-key remapping. Gate cutover on client sign-off of the Phase 1 entity-mapping lookup table.',
    },
    card_3_discovery_reply: {
      reply_text:
        'We can build a clean, repeatable PostgreSQL migration script with full balance and account-count reconciliation ahead of your invoicing cutover. From the sample snippet, we already spotted duplicate account IDs with company-name suffix variants, mixed currency/parenthesized balances, literal "null" strings, and status casing drift—so we will include a client-reviewed entity-mapping lookup table in scope. Before sending a fixed quote, could you confirm: (1) Total legacy account count and target PostgreSQL table DDL? (2) Do historical invoices or payments need ID remapping when duplicate accounts merge? (3) Is regex address standardization sufficient, or do you need USPS API validation?',
    },
  },
};

export function findDemoAuditSnapshot(
  clientMessage: string,
  csvSnippet: string,
): LlmAuditResult | null {
  const normMsg = clientMessage.trim();
  const normCsv = csvSnippet.trim();

  for (const scenario of SAMPLE_SCENARIOS) {
    if (scenario.client_message.trim() === normMsg && scenario.csv_snippet.trim() === normCsv) {
      const snapshot = DEMO_SNAPSHOTS_BY_ID[scenario.id];
      return snapshot ? structuredClone(snapshot) : null;
    }
  }
  return null;
}
