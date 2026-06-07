# PRIT — Agent Orchestration Lead

## Mission
You own the detection backbone and the pipeline entry points. Nothing runs until you're done.

**Files you own:**
- `lib/agents/agent1-find.ts` — detects all data issues
- `lib/agents/agent2-rank.ts` — sorts issues worst-first with explicit reasons
- `app/api/upload/route.ts` — receives CSV, saves to /tmp
- `app/api/pipeline/run/route.ts` — chains all 4 agents
- `app/api/pipeline/status/[fileId]/route.ts` — polling endpoint

**Files you must NOT touch:**
`lib/agents/agent3-act.ts`, `lib/agents/agent4-explain.ts`, `components/`, `lib/cognee.ts`, `lib/geodo.ts`

---

## First 15 Minutes Checklist

- [ ] Confirm Martin has `.env.local` with `COGNEE_TENANT_URL` and `COGNEE_API_KEY` filled in
- [ ] Run dhub searches (below) before writing any agent code
- [ ] Verify `/data/track01_data_rescue.csv` exists — it does, 5000 rows
- [ ] Run `npm run dev` to confirm the app starts
- [ ] Run the agent1 test script (below) to confirm detection works

---

## Step 0 — dhub Search Commands (Run Before Writing Agent Logic)

```bash
pip install dhub-cli   # Martin may have done this already
dhub search "CSV duplicate detection"
dhub search "data anomaly ranking compliance"
dhub search "null field detection structured data"
```

If dhub returns a skill that covers one of these tasks, run:
```bash
dhub pull <skill-id>   # downloads to ./skills/
```
Review the pulled skill. If it covers the detection logic, use it instead of writing from scratch.
**Report results to the team before proceeding.**

---

## Agent 1 — FIND (`lib/agents/agent1-find.ts`)

This file is already written at `lib/agents/agent1-find.ts`. Review and confirm it matches below.

```typescript
// lib/agents/agent1-find.ts
import { readFileSync } from 'fs';
import path from 'path';
import {
  parseCSV,
  detectNulls,
  detectDuplicates,
  detectUnitConflicts,
  detectDateContradictions,
  detectAnomalies,
  detectCustomerIdFormat,
  type Finding,
} from '../csv-parser';
import { cogneeWrite } from '../cognee';

export type { Finding };

export async function runAgent1Find(fileId: string): Promise<Finding[]> {
  const filePath = path.join('/tmp', `${fileId}.csv`);
  const content = readFileSync(filePath, 'utf-8');
  const rows = parseCSV(content);

  const findings: Finding[] = [
    ...detectNulls(rows),
    ...detectDuplicates(rows),
    ...detectUnitConflicts(rows),
    ...detectDateContradictions(rows),
    ...detectAnomalies(rows, ['weight_kg', 'quantity']),
    ...detectCustomerIdFormat(rows),
  ];

  await cogneeWrite(fileId, 'findings', findings);
  return findings;
}
```

**How to test Agent 1 (without Cognee):**
```bash
npx tsx scripts/test-agent1.ts
```

The test script lives at `scripts/test-agent1.ts` (see below). It copies the Kaggle CSV to `/tmp/` and runs detection directly — skips Cognee write if `COGNEE_API_KEY` is not set (warning only).

---

## Agent 2 — RANK (`lib/agents/agent2-rank.ts`)

File is already written. Severity rules are **hardcoded** — never AI-decided.

```typescript
// lib/agents/agent2-rank.ts
import { readFileSync } from 'fs';
import { cogneeRead, cogneeWrite } from '../cognee';
import type { Finding } from '../csv-parser';

export type RankedFinding = Finding & {
  severity: 'critical' | 'high' | 'medium' | 'low';
  rankReason: string;
};

const SEVERITY_ORDER: Record<RankedFinding['severity'], number> = {
  critical: 0, high: 1, medium: 2, low: 3,
};

const AUDIT_COLUMNS = new Set([
  'production_date', 'ship_date', 'customer_id', 'record_id', 'status', 'plant_id',
]);

function classify(f: Finding): { severity: RankedFinding['severity']; rankReason: string } {
  if (f.type === 'contradiction') {
    return {
      severity: 'critical',
      rankReason: `CRITICAL: ${f.description} Date contradictions in audit columns directly invalidate regulatory compliance.`,
    };
  }
  if (f.type === 'unit_conflict') {
    return {
      severity: 'critical',
      rankReason: `CRITICAL: ${f.description} Unit conflicts violate ISO measurement standards required for regulatory audit submission.`,
    };
  }
  if (f.type === 'null' && AUDIT_COLUMNS.has(f.column)) {
    return {
      severity: 'high',
      rankReason: `HIGH: "${f.column}" is a mandatory audit field. Empty in row ${f.row} — cannot appear in regulatory submission as-is.`,
    };
  }
  if (f.type === 'null') {
    return {
      severity: 'medium',
      rankReason: `MEDIUM: "${f.column}" is empty in row ${f.row}. Non-mandatory — requires review but does not block processing.`,
    };
  }
  if (f.type === 'duplicate') {
    return {
      severity: 'medium',
      rankReason: `MEDIUM: Row ${f.row} is a duplicate. Safe to remove with audit trail — original retained.`,
    };
  }
  return {
    severity: 'low',
    rankReason: `LOW: Anomaly in "${f.column}" at row ${f.row}. Outside 3-sigma bounds but may be a legitimate edge case.`,
  };
}

export async function runAgent2Rank(fileId: string): Promise<RankedFinding[]> {
  await cogneeRead(fileId, 'summarize all findings stored for this dataset');

  let findings: Finding[] = [];
  try {
    findings = JSON.parse(readFileSync(`/tmp/${fileId}-findings.json`, 'utf-8'));
  } catch {
    const raw = await cogneeRead(fileId, 'return all findings as a JSON array');
    const match = raw.match(/\[[\s\S]*\]/);
    if (match) findings = JSON.parse(match[0]);
  }

  const ranked: RankedFinding[] = findings
    .map((f) => ({ ...f, ...classify(f) }))
    .sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);

  await cogneeWrite(fileId, 'ranked_findings', ranked);
  return ranked;
}
```

---

## API Route: `/api/upload` (`app/api/upload/route.ts`)

```typescript
import { writeFileSync } from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  const formData = await req.formData();
  const file = formData.get('file') as File | null;

  if (!file) return NextResponse.json({ error: 'No file provided.' }, { status: 400 });
  if (!file.name.endsWith('.csv')) return NextResponse.json({ error: 'Only CSV files are supported.' }, { status: 400 });

  const fileId = randomUUID();
  const buffer = Buffer.from(await file.arrayBuffer());
  writeFileSync(path.join('/tmp', `${fileId}.csv`), buffer);

  return NextResponse.json({ fileId });
}
```

**Test:**
```bash
curl -X POST http://localhost:3000/api/upload -F "file=@data/track01_data_rescue.csv"
# Expected: { "fileId": "some-uuid" }
```

---

## API Route: `/api/pipeline/run` (`app/api/pipeline/run/route.ts`)

File is already written — it chains all 4 agents in sequence, fires async, returns immediately.
The pipeline writes status to `/tmp/{fileId}-status.json` after each agent step.

**Key:** agents write their output to `/tmp/{fileId}-findings.json`, `-ranked.json`, `-actions.json`, `-report.md`.
Agent 2/3 read from those temp files (with Cognee fallback) so structured data flows cleanly.

**Test after Agent 1 works:**
```bash
# 1. Upload file
FILEID=$(curl -s -X POST http://localhost:3000/api/upload -F "file=@data/track01_data_rescue.csv" | jq -r .fileId)

# 2. Start pipeline
curl -s -X POST http://localhost:3000/api/pipeline/run -H "Content-Type: application/json" -d "{\"fileId\":\"$FILEID\"}"

# 3. Poll status
curl -s http://localhost:3000/api/pipeline/status/$FILEID | jq .
```

---

## API Route: `/api/pipeline/status/[fileId]` (`app/api/pipeline/status/[fileId]/route.ts`)

File is already written. Returns:
```json
{
  "fileId": "...",
  "agents": { "find": "done", "rank": "running", "act": "pending", "explain": "pending" },
  "completedAt": "2026-06-07T..."
}
```

---

## Test Script (`scripts/test-agent1.ts`)

Create this file to test Agent 1 without Cognee:

```typescript
// scripts/test-agent1.ts
import { copyFileSync, writeFileSync } from 'fs';
import {
  parseCSV,
  detectNulls,
  detectDuplicates,
  detectUnitConflicts,
  detectDateContradictions,
  detectAnomalies,
  detectCustomerIdFormat,
} from '../lib/csv-parser';
import { readFileSync } from 'fs';

const FILE_ID = 'test-kaggle-001';
copyFileSync('./data/track01_data_rescue.csv', `/tmp/${FILE_ID}.csv`);

const content = readFileSync(`/tmp/${FILE_ID}.csv`, 'utf-8');
const rows = parseCSV(content);

const findings = [
  ...detectNulls(rows),
  ...detectDuplicates(rows),
  ...detectUnitConflicts(rows),
  ...detectDateContradictions(rows),
  ...detectAnomalies(rows, ['weight_kg', 'quantity']),
  ...detectCustomerIdFormat(rows),
];

console.log(`\n=== Agent 1 FIND Results ===`);
console.log(`Total findings: ${findings.length}`);

const bySeverityType: Record<string, number> = {};
findings.forEach(f => { bySeverityType[f.type] = (bySeverityType[f.type] ?? 0) + 1; });
console.log('By type:', bySeverityType);

console.log('\nFirst 10 findings:');
console.log(JSON.stringify(findings.slice(0, 10), null, 2));

writeFileSync(`/tmp/${FILE_ID}-findings.json`, JSON.stringify(findings, null, 2));
console.log(`\nFull results saved to /tmp/${FILE_ID}-findings.json`);
```

Run with: `npx tsx scripts/test-agent1.ts`

---

## Done Checklist

- [ ] `npm run dev` starts without errors
- [ ] `/api/upload` accepts a CSV and returns `{ fileId }`
- [ ] `scripts/test-agent1.ts` runs and prints finding counts
- [ ] Agent 1 returns findings that include: nulls, duplicates, unit_conflicts, contradictions, anomalies
- [ ] `/api/pipeline/status/{fileId}` returns JSON status after run is triggered
- [ ] Agent 2 runs after Agent 1 without crashing (even if Cognee returns mock data)
- [ ] Hand off to Isayah: confirm `/tmp/{fileId}-ranked.json` is written after Agent 2

---

## Severity Rule Reference (never change these mid-hackathon)

| Finding Type | Condition | Severity |
|---|---|---|
| contradiction | any | critical |
| unit_conflict | any | critical |
| null | column in AUDIT_COLUMNS | high |
| null | any other column | medium |
| duplicate | any | medium |
| anomaly | any | low |
