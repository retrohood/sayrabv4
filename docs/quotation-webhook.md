# Callmaker asynchronous quotation API

## Deployment

Base URL: the staging Railway service's public HTTPS origin, configured as
`QUOTATION_PUBLIC_BASE_URL`. Use a dedicated staging MongoDB database and Gemini
credentials. No staging URL is assumed here. Configure 32+ random characters as
`QUOTATION_API_KEY` in Railway and Callmaker secrets; never commit or expose it
in WhatsApp messages. Configure `GEMINI_API_KEY` and an available `GEMINI_MODEL`.
The worker runs in the backend process and persists jobs in MongoDB; this
endpoint is unavailable in database-free demo mode.

## Endpoints

Use `Authorization: Bearer <QUOTATION_API_KEY>` or `X-API-Key` for the job
endpoints. No account login, session, or user JWT is necessary.

| Endpoint | Behavior |
| --- | --- |
| POST /v1/quotations | One multipart `file` (JPEG, PNG, PDF) and optional `answers` JSON string. Requires Idempotency-Key (1–128 alphanumeric, underscore, dot, colon or hyphen characters). Returns 202 before Gemini is called. |
| GET /v1/quotations/{job_id} | Poll for queued, processing, needs_input, completed, failed. |
| POST /v1/quotations/{job_id}/answers | JSON `{"answers":{...}}`; validates structured answers and resumes the same job. |
| GET /v1/quotations/{job_id}/pdf?expires=...&signature=... | Signed expiring PDF link returned by completed-status response; no API key needed for this specific link. |

### Upload

Callmaker downloads the WhatsApp attachment (file bytes) from WhatsApp first.
Keep the original WhatsApp conversation/message identifiers in Callmaker and use
a unique message-derived idempotency key. Repeated uploads with the same key and
same bytes/answers return the original job ID; a different request with that
key receives HTTP 409.

```bash
curl -X POST "$BASE/v1/quotations" \
  -H "Authorization: Bearer $QUOTATION_API_KEY" \
  -H "Idempotency-Key: wa-attachment-message-123" \
  -F "file=@tech-pack.pdf;type=application/pdf" \
  -F 'answers={"quantity":50,"destination_country":"United States"}'
```

```json
{"job_id":"69e3e42b-df0b-4b91-a7f4-046d04f50872","status":"queued"}
```

### Poll

```bash
curl "$BASE/v1/quotations/$JOB_ID" -H "Authorization: Bearer $QUOTATION_API_KEY"
```

Poll every 5 seconds until a terminal status or needs_input. Example:

```json
{
  "job_id":"69e3e42b-df0b-4b91-a7f4-046d04f50872",
  "status":"needs_input",
  "missing_fields":["quantity","material"],
  "questions":[
    {"field":"quantity","question":"How many garments would you like to order?"},
    {"field":"material","question":"Which fabric should we use?","choices":["cotton_poly_pique","pique","fleece","single_jersey","jersey","double_knit","cotton","polyester","french_terry"]}
  ]
}
```

Callmaker asks the customer and submits structured answers (one or more).
A partial response can yield another needs_input status. Existing image
extraction is reused so answers do not require another paid Gemini analysis.

```bash
curl -X POST "$BASE/v1/quotations/$JOB_ID/answers" \
  -H "Authorization: Bearer $QUOTATION_API_KEY" \
  -H 'Content-Type: application/json' \
  -d '{"answers":{"quantity":50,"material":"cotton"}}'
```

Example completed response (illustrative; pricing is determined at runtime):

```json
{
  "job_id":"69e3e42b-df0b-4b91-a7f4-046d04f50872",
  "status":"completed",
  "quotation_reference":"69e3e42b-df0b-4b91-a7f4-046d04f50872",
  "filename":"sayrab-quotation-69e3e42b-df0b-4b91-a7f4-046d04f50872.pdf",
  "pdf_download_url":"https://<staging-host>/v1/quotations/69e3e42b-df0b-4b91-a7f4-046d04f50872/pdf?expires=<timestamp>&signature=<signature>",
  "pdf_download_expires_at":"2027-01-01T00:15:00Z",
  "currency":"USD",
  "quote":{"quantity":50,"costing":{"shippingUnitUsd":10,"marginPercent":30}},
  "assumptions":["Taxes, import duties, customs fees and carrier surcharges are excluded; no tax rate has been assumed."]
}
```

Download the PDF as bytes before the link expires and send as a document in the
same WhatsApp conversation. Poll again to obtain a fresh signed URL. Failed jobs
return an error code/message; do not send a speculative quote to the customer.

## When is a quote ready?

Required inputs may be documented explicitly in the tech pack (or directly
visible for garment category) or confirmed by the customer with structured
answers. A photograph alone cannot establish fabric or exact hidden dimensions.

- `quantity`: integer 1–100000, never assumed to be one for this API.
- `garment_type`: rate-card category. Standard `zipup` uses the existing hoodie
  production rate; `reversible_zipup` retains its own existing rate. Unsupported
  garment types require a supported category or manual manufacturer review.
- `material`: existing fabric rate-card key, not an invented market price.
- `gsm`: 50–1000 GSM, explicitly specified or customer-confirmed.
- `sizes`: array of size labels included in the order (max 20).
- `decorations`: complete list of named placements and techniques, width and
  height in inches, plus color_count for screen printing. Provide [] explicitly
  for no decorations. A missing view or uncertain measurements triggers a question.
- `destination_country`: customer-confirmed destination for shipping disclosure.
- Optional `packed_weight_kg`: measured packed unit weight; otherwise estimated.
- Optional `notes`: up to 2000 characters; informative, not pricing instructions.

Example `decorations` value:
```json
[{"name":"Chest logo","placement":"left_chest","technique":"flat_embroidery","width_in":2,"height_in":2}]
```

Prices come from Sayrab's existing deterministic rate card. Gemini only extracts
specifications; it cannot override prices. Manufacturer gross margin is 30%
on production only. Standard courier estimate is USD 10/kg (e.g., 320 GSM
zip-up = estimated 1 kg and $10 per unit); destination-specific carrier charges
may differ. Fabric consumption uses existing rate-card assumptions. PDF shows
USD, production/FOB, courier, unit and order totals, sample comparison, and
a clear exclusion of taxes, duties and customs charges. It is an indicative
manufacturer estimate, not a binding order or tax invoice.

## Limits and processing

- One JPEG, PNG or unencrypted PDF, max 5 MiB; PDFs max 10 pages.
- One worker per backend instance, atomic MongoDB leases prevent duplicate processing.
- Two Gemini calls per job; each uses a 90-second timeout. Poll every five seconds.
  These are configured deadlines, not a benchmark or promised SLA. Queue wait varies.
- Per backend instance: 10 submissions/minute, 120 polls/minute, 20 answer requests/minute.
  HTTP 429 includes Retry-After. For multi-instance production use a shared gateway
  rate limiter; current limits are per process.
- Original file, answers, analysis and PDF retained up to seven days via MongoDB
  TTL (physical deletion can lag slightly). Expired jobs cannot be retrieved.
- Signed PDF links valid for 15 minutes maximum and never beyond job expiry.
- Jobs survive process restart; interrupted jobs can be reclaimed after a
  five-minute processing lease, up to three attempts. Explicit analysis failures
  return failed instead of fabricated fallback data.
- Completion webhooks are intentionally deferred; polling is supported.
- Status codes: 202 accepted; 400 invalid fields; 401 wrong key; 403 invalid PDF
  signature; 404 missing/expired job; 409 conflicting idempotency key or answer state;
  413 oversized file; 415 unsupported type; 422 invalid/encrypted/too-long PDF;
  429 rate limited; 503 configuration/database unavailable.

## Integration test fixtures

`backend/tests/quotationJobs.test.mjs` tests the full HTTP contract with an
isolated test repository and predetermined Gemini responses. It includes a
complete synthetic tech pack and an incomplete synthetic extraction to test
clarification and resume; no customer data is included. Use
`node tests/quotationJobs.test.mjs` from backend. Run real staging checks against
MongoDB and Gemini before enabling automatic customer delivery.
