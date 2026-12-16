import type { SampleScenario } from './types.ts';

export const SAMPLE_SCENARIOS: SampleScenario[] = [
  {
    id: 'dirty-ecom-weekly',
    label: 'Dirty E-Commerce + Weekly Sync',
    summary: 'Mixed dates, currency drift, duplicate IDs, casing drift, Excel corruption, PII & recurring ETL.',
    strict_hipaa_default: true,
    client_message: `Hi Galenson team,

We need a quick fixed-price quote to build an executive retention & LTV dashboard so our VP of Growth can decide whether to double our paid acquisition spend next quarter.

Right now our Shopify + Stripe exports are "pretty clean" — we just need net revenue, churn rate, and repeat customer rate by channel, refreshed automatically every Monday morning (weekly sync into our reporting view).

Can you turn this around for $2,500 fixed?

Best,
Marcus Vance
marcus.vance@northstar-goods.com
(415) 555-0192`,
    csv_snippet: `order_id,customer_name,customer_email,order_date,channel,net_amount,status
1.04582E+11,Elena Rostova,elena.rostova@example.com,2026-01-04,Paid Search,$1,240.00,Completed
10458200012,Devon Brooks,devon.brooks@example.com,01/05/2026 14:22,paid search,890.50,completed 
10458200013,Elena Rostova,elena.rostova@example.com,05/01/2026,Organic,($120.00),Refunded
10458200013,Elena Rostova,elena.rostova@example.com,05/01/2026,Organic,($120.00),Refunded
10458200014,Priya Nair,priya.nair@example.com,Jan 18, 2026,Paid Social,USD 450,PENDING
10458200015,Jordan Lee,N/A,2026-01-21,Email,-75.00,Pending
10458200016,Samira Chen,samira@example.com,22-01-2026,unknown,TBD,Completed
,Marcus Vance,marcus.vance@northstar-goods.com,2026-01-25,Organic,310.00,Completed
10458200018,Chloe Park,chloe.park@example.com,02/03/2026,Organic ,$625.00,Completed
Total,,,,,,$3,270.50,`,
  },
  {
    id: 'healthcare-hipaa-block',
    label: 'Healthcare Claims (HIPAA Test)',
    summary: 'Triggers Tier 1 Strict HIPAA block on SSN & 11-char Medicare MBI before any external LLM call.',
    strict_hipaa_default: true,
    client_message: `Hello,

Our regional clinic network wants an analysis of 30-day hospital readmission rates and denied claim recovery opportunities across our Medicare Advantage population. We'd like a monthly automated refresh once validated.

Attached is a quick sample from our billing extract. Contact Dr. Rachel Lin at rachel.lin@meridianhealth.org or 617-555-0148 if you need anything.

Note: patient ref SSN 123-45-6789 was flagged in the billing reconciliation.`,
    csv_snippet: `claim_id|patient_name|dob|medicare_mbi|admit_date|billed_amount|claim_status
CLM-9001|Arthur Pendelton|1948-06-14|1EG4-TE5-MK72|2026-02-01|$4,850.00|Paid
CLM-9002|Beatrice Gomez|04/19/1951|2AC9-KP3-RT44|02/04/2026|3200.00|Denied
CLM-9003|Arthur Pendelton|1948-06-14|1EG4-TE5-MK72|2026-02-19|$1,940.00|pending
CLM-9004|Walter Kim|1955-11-02|4HJ7-MN2-PQ88|Feb 21, 2026|N/A|Pending `,
  },
  {
    id: 'vague-no-csv',
    label: 'Vague Brief (No CSV)',
    summary: 'Tests empty CSV override: UNVERIFIED pricing risk, zero hallucinated hygiene flags, pre-quote checklist.',
    strict_hipaa_default: true,
    client_message: `Hey! Saw your Upwork profile. We're a B2B SaaS company (~400 accounts) and our board wants "better visibility into customer health and sales pipeline velocity" before our Series B pitch next month.

Our data lives somewhere between HubSpot, Salesforce, and a couple of spreadsheets the ops team keeps on Google Drive. We haven't exported anything yet, but can you send over a fixed-price estimate and timeline this afternoon?`,
    csv_snippet: ``,
  },
  {
    id: 'data-eng-migration',
    label: 'CRM Deduplication & Migration',
    summary: 'Pure data engineering request testing Deliverable / Acceptance Criteria fallback instead of forced KPIs.',
    strict_hipaa_default: true,
    client_message: `Hi Galenson Consulting,

We acquired a competitor last month and need to merge and deduplicate their legacy customer ledger into our PostgreSQL warehouse before we switch over invoicing on the 1st.

We don't need charts or KPIs right now — we need a clean, validated migration script with deterministic entity matching, standardized phone/address fields, and a reconciliation report proving zero lost accounts. Let us know what it would take for a one-time migration.`,
    csv_snippet: `acct_id;company_name;contact_name;billing_address;phone;balance_due;status
ACCT-101;Redwood Logistics;Hannah Abbott;412 Oak Street Suite 200;312-555-0181;$14,200.00;Active
ACCT-102;Harbor Freight Co;Liam OConnor;88 Harbor Blvd;312-555-0194;9500;active 
ACCT-101;Redwood Logistics LLC;Hannah Abbott;412 Oak St Ste 200;(312) 555-0181;$14,200.00;Active
ACCT-104;Summit Bio;N/A;1900 Pine Ave;N/A;(450.00);Closed
ACCT-105;Cascade Mill;Omar Farooq;77 Cedar Rd;503-555-0112;null;ACTIVE`,
  },
];
