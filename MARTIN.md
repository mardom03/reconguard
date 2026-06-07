# MARTIN — Infrastructure & API Keys Lead

## Mission
**You are the critical path. Prit and Isayah are blocked until you deliver `.env.local` with real keys.**
Your job in the first 20 minutes is: Cognee trial → API key → fill `.env.local` → confirm Prit can run agent1.

**Files you own:**
- `lib/cognee.ts` — Cognee read/write client
- `lib/csv-parser.ts` — CSV parsing + all detection utilities
- `lib/geodo.ts` — Geodo entity lookup
- `.env.local` — never commit, never share the file

**Files you must NOT touch:**
`lib/agents/`, `components/`, `app/`

---

## Step 1 — Cognee Cloud Trial (First 10 Minutes)

1. Go to **https://cognee.ai**
2. Click "Get Started" or "Start Free Trial" — 14-day trial, no credit card
3. Sign up, verify email
4. Find your **Tenant URL** — looks like `https://your-name.aws.cognee.ai` or similar
5. Generate or copy your **API Key** from the dashboard
6. Fill `.env.local`:

```
COGNEE_TENANT_URL=https://YOUR-ACTUAL-TENANT.aws.cognee.ai
COGNEE_API_KEY=your-actual-key-here
```

**Verify the API key works:**
```bash
curl -X POST "$COGNEE_TENANT_URL/api/v1/cognify" \
  -H "X-Api-Key: $COGNEE_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"datasets": ["reconguard-test"]}'
```
Expected: `200 OK` or `{ "status": "..." }`. If you get 401, the key is wrong.

**If Cognee signup takes > 10 minutes:** Ping Prit. He will run agent1 without Cognee (test script bypasses it). Do NOT let Martin's Cognee setup block agent1 testing.

---

## Step 2 — Geodo Signup

1. Go to **https://geodo.ai** (or the URL given at the hackathon booth)
2. Sign up / request access
3. Get API key
4. Fill `.env.local`:
```
GEODO_API_KEY=your-geodo-key-here
```

Geodo is non-blocking. The app works without it — `lib/geodo.ts` returns `{ verified: false }` gracefully if the key is missing.

---

## Step 3 — Decision Hub Setup (Run Immediately)

```bash
pip install dhub-cli
dhub search "CSV duplicate detection"
dhub search "data anomaly ranking compliance"
dhub search "compliance narrative report generation"
```

For each result, share with Prit (for agents 1-2) and Isayah (for agents 3-4).
If a skill covers the task, pull it:
```bash
dhub pull <skill-id>   # downloads to ./skills/
```

---

## Step 4 — Install Dependencies

```bash
npm install   # already done by create-next-app, but run if node_modules is missing
```

No additional packages needed. The app uses:
- Next.js 15 (included)
- Native `fetch` for Cognee + Geodo API calls
- Node `fs` for temp file writes
- No external CSV parser needed (custom parser in lib/csv-parser.ts)

---

## `.env.local` Template

```
# Martin fills all values — NEVER COMMIT THIS FILE
COGNEE_TENANT_URL=https://YOUR-TENANT.aws.cognee.ai
COGNEE_API_KEY=your-cognee-api-key-here
GEODO_API_KEY=your-geodo-api-key-here
# GEODO_BASE_URL=https://api.geodo.ai   # uncomment if the URL is different
```

The file already exists at `.env.local` in the repo root. Just fill in the values.
`.env.local` is in `.gitignore` — it will not be committed.

---

## `lib/cognee.ts` — Full Implementation

File is already written. Review it and confirm the API endpoints match your Cognee tenant's docs.

```typescript
// lib/cognee.ts
const COGNEE_BASE = process.env.COGNEE_TENANT_URL;
const COGNEE_KEY = process.env.COGNEE_API_KEY;

function headers() {
  if (!COGNEE_BASE) throw new Error('COGNEE_TENANT_URL not set — see Martin.');
  if (!COGNEE_KEY) throw new Error('COGNEE_API_KEY not set — see Martin.');
  return { 'X-Api-Key': COGNEE_KEY, 'Content-Type': 'application/json' };
}

function dataset(fileId: string) {
  return `reconguard-${fileId}`;
}

export async function cogneeWrite(fileId: string, key: string, data: unknown): Promise<void> {
  const text = `[${key}]\n${JSON.stringify(data, null, 2)}`;
  const ds = dataset(fileId);

  await fetch(`${COGNEE_BASE}/api/v1/add`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ data: text, datasets: [ds] }),
  });

  await fetch(`${COGNEE_BASE}/api/v1/cognify`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ datasets: [ds] }),
  });
}

export async function cogneeRead(fileId: string, query: string): Promise<string> {
  const res = await fetch(`${COGNEE_BASE}/api/v1/search`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ query, datasets: [dataset(fileId)] }),
  });

  const json = await res.json();
  if (typeof json === 'string') return json;
  if (Array.isArray(json)) return JSON.stringify(json);
  if (json.data) return typeof json.data === 'string' ? json.data : JSON.stringify(json.data);
  if (json.results) return JSON.stringify(json.results);
  return JSON.stringify(json);
}
```

**CRITICAL — Verify with your Cognee tenant:**
- The `/api/v1/add` endpoint body shape (`data` + `datasets`) — confirm with Cognee docs or booth contact
- If the shape is different, update the `cogneeWrite` function accordingly and tell Prit

---

## `lib/csv-parser.ts` — Full Implementation

File is already written. It includes:
- `parseCSV(content)` — splits on newlines/commas, handles basic quoting
- `detectNulls(rows)` — finds missing required fields
- `detectDuplicates(rows)` — finds rows with identical part+customer+date+plant
- `detectUnitConflicts(rows)` — finds length units (mm, cm) on countable assembly parts
- `detectDateContradictions(rows)` — finds ship_date before production_date
- `detectAnomalies(rows, columns)` — 3-sigma outliers in weight_kg and quantity
- `detectCustomerIdFormat(rows)` — finds customer IDs that don't match CU-XXXX / CX-XXXX

No changes needed unless you discover a CSV parsing edge case.

---

## `lib/geodo.ts` — Full Implementation

File is already written. Review and confirm the endpoint URL with Geodo at the booth.

```typescript
// lib/geodo.ts — key function
export async function lookupEntity(entityId: string): Promise<GeodoResult> {
  if (!GEODO_KEY) {
    return { entityId, verified: false, note: 'GEODO_API_KEY not set — skipping entity check.' };
  }
  // ... see file for full implementation
}
```

**If Geodo API shape is different:** Update `lib/geodo.ts`. The function is only called from Agent 4 optionally — a failure here never blocks the pipeline.

---

## Verify Everything Works

```bash
# 1. Start dev server
npm run dev

# 2. In another terminal, test the CSV parser + agent1 detection (no Cognee needed)
npx tsx scripts/test-agent1.ts
# Expected: prints finding counts by type

# 3. Test full upload endpoint (Cognee needed for this)
curl -X POST http://localhost:3000/api/upload \
  -F "file=@data/track01_data_rescue.csv"
# Expected: { "fileId": "some-uuid" }
```

---

## Kaggle Dataset

Already downloaded. Files are in `/data/`:
- `data/track01_data_rescue.csv` — 5,000 rows, 12 columns (main dataset)
- `data/track01_customers.csv` — customer reference table

These are the files the team will use for demo and agent testing.

---

## Done Checklist

- [ ] Cognee trial account created, tenant URL + API key obtained
- [ ] `.env.local` filled with real `COGNEE_TENANT_URL` and `COGNEE_API_KEY`
- [ ] `cogneeWrite` test confirms `200 OK` from Cognee
- [ ] Geodo key obtained and in `.env.local`
- [ ] `lib/cognee.ts` API endpoint shape verified against your Cognee tenant
- [ ] `npx tsx scripts/test-agent1.ts` runs and prints findings (no Cognee needed for this test)
- [ ] `npm run dev` starts without TypeScript errors
- [ ] Pinged Prit with confirmation that `.env.local` is ready

## You are unblocked when:
Martin confirms `.env.local` is filled → Prit runs `scripts/test-agent1.ts` → Isayah starts Agent 3.
