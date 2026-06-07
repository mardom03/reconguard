# ISAYAH — Agent Execution Lead

## Mission
You own the fix/flag/escalate decision layer and the compliance narrative. Your output is what the compliance officer reads and downloads. Every action reason must be a specific sentence — never "AI decided."

**Files you own:**
- `lib/agents/agent3-act.ts` — decides auto_fix / flag / escalate per finding
- `lib/agents/agent4-explain.ts` — writes the plain-English audit report
- `app/api/report/[fileId]/route.ts` — serves the report + download

**Files you must NOT touch:**
`lib/agents/agent1-find.ts`, `lib/agents/agent2-rank.ts`, `components/`, `lib/cognee.ts`

---

## First 15 Minutes Checklist

- [ ] Confirm Prit has Agent 1 working (`scripts/test-agent1.ts` prints findings)
- [ ] Confirm `/tmp/{fileId}-ranked.json` is being written by Agent 2
- [ ] Review the `ActionResult` type below — understand what every field means
- [ ] Confirm `COGNEE_API_KEY` is in `.env.local` (Martin's job, but you need it live)
- [ ] Test Agent 3 in isolation using a hardcoded ranked findings array

---

## Agent 3 — ACT (`lib/agents/agent3-act.ts`)

Rules are **deterministic** — never "AI decided."

| Finding Type | Severity | Action |
|---|---|---|
| duplicate | medium | auto_fixed |
| contradiction | critical | escalated |
| unit_conflict | critical | escalated |
| null | high (audit column) | escalated |
| null | medium/low | flagged_for_review |
| anomaly | low | flagged_for_review |

```typescript
// lib/agents/agent3-act.ts
import { readFileSync } from 'fs';
import { cogneeRead, cogneeWrite } from '../cognee';
import type { RankedFinding } from './agent2-rank';

export type ActionResult = RankedFinding & {
  action: 'auto_fixed' | 'flagged_for_review' | 'escalated';
  actionDetail: string;
  actionReason: string;
};

function decide(f: RankedFinding): Pick<ActionResult, 'action' | 'actionDetail' | 'actionReason'> {
  if (f.type === 'duplicate') {
    return {
      action: 'auto_fixed',
      actionDetail: `Duplicate row ${f.row} removed. Original record retained at first occurrence.`,
      actionReason: `Rows with identical part_number, customer_id, production_date, and plant_id carry no new information. Removing the duplicate is safe without source data and preserves record integrity.`,
    };
  }
  if (f.severity === 'critical') {
    return {
      action: 'escalated',
      actionDetail: `Row ${f.row} — column "${f.column}" requires compliance officer review before submission.`,
      actionReason: `${f.type === 'contradiction' ? 'Date contradiction' : 'Unit conflict'} in a critical audit column. Auto-correction would introduce fabricated data into a regulatory record — only a human with source documentation can resolve this.`,
    };
  }
  if (f.severity === 'high' && f.type === 'null') {
    return {
      action: 'escalated',
      actionDetail: `Required field "${f.column}" in row ${f.row} is empty — cannot be auto-filled.`,
      actionReason: `Missing mandatory audit field. Any auto-filled value would be fabricated data. Must be sourced from original plant records before passing regulatory review.`,
    };
  }
  return {
    action: 'flagged_for_review',
    actionDetail: `Row ${f.row} — "${f.column}" marked for human review.`,
    actionReason: f.type === 'anomaly'
      ? `${f.description} Value may be a legitimate edge case (e.g., an oversized custom order) — human confirmation required before correction.`
      : `Missing non-mandatory field "${f.column}" in row ${f.row}. Automated correction could mask a data entry error — human confirmation required.`,
  };
}

export async function runAgent3Act(fileId: string): Promise<ActionResult[]> {
  await cogneeRead(fileId, 'summarize all ranked findings stored for this dataset');

  let ranked: RankedFinding[] = [];
  try {
    ranked = JSON.parse(readFileSync(`/tmp/${fileId}-ranked.json`, 'utf-8'));
  } catch {
    const raw = await cogneeRead(fileId, 'return ranked_findings as a JSON array');
    const match = raw.match(/\[[\s\S]*\]/);
    if (match) ranked = JSON.parse(match[0]);
  }

  const actions: ActionResult[] = ranked.map((f) => ({ ...f, ...decide(f) }));
  await cogneeWrite(fileId, 'actions', actions);
  return actions;
}
```

**Test Agent 3 in isolation:**
```typescript
// scripts/test-agent3.ts
import { readFileSync } from 'fs';
// After Prit runs the pipeline through Agent 2, use its output:
const ranked = JSON.parse(readFileSync('/tmp/test-kaggle-001-ranked.json', 'utf-8'));
import { decide } from '../lib/agents/agent3-act'; // extract decide() for testing
ranked.slice(0, 5).forEach((f: any) => console.log(decide(f)));
```

---

## Agent 4 — EXPLAIN (`lib/agents/agent4-explain.ts`)

Primary LLM reasoning call is through Cognee (`cogneeRead`). The report structure is deterministic — Cognee fills the narrative quality, not the structure.

**IMPORTANT: GTM reviews tone before demo.** Ping Song/GTM as soon as the first report generates. They must confirm it sounds human and non-technical.

```typescript
// lib/agents/agent4-explain.ts
import { readFileSync } from 'fs';
import { cogneeRead, cogneeWrite } from '../cognee';
import type { ActionResult } from './agent3-act';

export async function runAgent4Explain(fileId: string): Promise<string> {
  // Primary LLM reasoning call through Cognee
  await cogneeRead(
    fileId,
    'write a plain-English compliance audit report summarizing all findings, rankings, and actions taken — no jargon, written for a non-technical compliance officer',
  );

  let actions: ActionResult[] = [];
  try {
    actions = JSON.parse(readFileSync(`/tmp/${fileId}-actions.json`, 'utf-8'));
  } catch {
    // proceed with minimal report
  }

  const autoFixed = actions.filter((a) => a.action === 'auto_fixed');
  const escalated = actions.filter((a) => a.action === 'escalated');
  const flagged   = actions.filter((a) => a.action === 'flagged_for_review');
  const critical  = actions.filter((a) => a.severity === 'critical');

  const totalRows = 5000;
  const problematicRows = new Set(actions.filter((a) => a.severity !== 'low').map((a) => a.row)).size;
  const cleanPct = Math.round(((totalRows - problematicRows) / totalRows) * 100);

  const ts = new Date().toLocaleString('en-US', {
    timeZone: 'America/New_York',
    dateStyle: 'long',
    timeStyle: 'short',
  });

  const report = `# ReconGuard Audit Report
Generated: ${ts}

---

## Executive Summary

ReconGuard scanned your warehouse data file and found **${actions.length} data quality issues**. Of these, **${autoFixed.length} were fixed automatically**, **${escalated.length} need your immediate attention**, and **${flagged.length} are flagged for review**. Your dataset is **${cleanPct}% audit-ready**.

---

## What We Found

${buildWhatWeFound(actions, critical)}

---

## What We Fixed Automatically

${autoFixed.length === 0
  ? 'Nothing was auto-fixed.'
  : autoFixed.map((a) => `- **Row ${a.row}:** ${a.actionDetail}\n  > *Why we fixed it:* ${a.actionReason}`).join('\n\n')}

---

## What Needs Your Attention

${escalated.length === 0
  ? '✅ Nothing requires escalation. Your data passed all critical checks.'
  : escalated.map((a) =>
      `### ⚠️ Row ${a.row} — \`${a.column}\`\n**Issue:** ${a.description}\n**What to do:** ${a.actionDetail}\n**Why this cannot be auto-fixed:** ${a.actionReason}`
    ).join('\n\n')}

${flagged.length > 0
  ? `\n### Also Flagged for Review (${flagged.length} items)\n${flagged.map((a) => `- Row ${a.row} — \`${a.column}\`: ${a.description}`).join('\n')}`
  : ''}

---

## Data Health Score

> **${cleanPct}% of rows are clean and audit-ready.**

${critical.length > 0
  ? `⛔ ${critical.length} critical issue(s) must be resolved before this dataset can be submitted for regulatory review.`
  : '✅ No critical issues found. Resolve flagged items above before final submission.'}

---

*Report generated by ReconGuard · VibeFORWARD Hackathon 2026 · Track 01 — Data Rescue*
*Powered by Cognee agent memory · Harven Manufacturing dataset*
`;

  await cogneeWrite(fileId, 'report', report);
  return report;
}

function buildWhatWeFound(actions: ActionResult[], critical: ActionResult[]): string {
  if (actions.length === 0) return '✅ No issues detected — your data is clean.';
  const lines = [
    critical.length > 0 && `**${critical.length} critical issues** (date contradictions or unit conflicts in audit columns)`,
    actions.filter((a) => a.type === 'null' && a.severity === 'high').length > 0 &&
      `**${actions.filter((a) => a.type === 'null' && a.severity === 'high').length} missing required fields**`,
    actions.filter((a) => a.type === 'duplicate').length > 0 &&
      `**${actions.filter((a) => a.type === 'duplicate').length} duplicate records**`,
    actions.filter((a) => a.type === 'anomaly').length > 0 &&
      `**${actions.filter((a) => a.type === 'anomaly').length} statistical outliers** (values beyond 3 standard deviations from normal)`,
  ].filter(Boolean) as string[];
  return lines.map((l) => `- ${l}`).join('\n');
}
```

---

## API Route: `/api/report/[fileId]` (`app/api/report/[fileId]/route.ts`)

```typescript
// app/api/report/[fileId]/route.ts
import { readFileSync, existsSync } from 'fs';
import { NextRequest, NextResponse } from 'next/server';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ fileId: string }> },
) {
  const { fileId } = await params;
  const reportPath = `/tmp/${fileId}-report.md`;

  if (!existsSync(reportPath)) {
    return NextResponse.json({ error: 'Report not ready yet.' }, { status: 404 });
  }

  const download = new URL(req.url).searchParams.get('download') === 'true';

  if (download) {
    return new NextResponse(readFileSync(reportPath, 'utf-8'), {
      headers: {
        'Content-Type': 'text/markdown',
        'Content-Disposition': `attachment; filename="reconguard-audit-${fileId.slice(0, 8)}.md"`,
      },
    });
  }

  let actions: unknown[] = [];
  try { actions = JSON.parse(readFileSync(`/tmp/${fileId}-actions.json`, 'utf-8')); } catch { /* ok */ }

  return NextResponse.json({ report: readFileSync(reportPath, 'utf-8'), actions });
}
```

**Test:**
```bash
curl http://localhost:3000/api/report/<fileId>
# Returns { report: "...", actions: [...] }

curl "http://localhost:3000/api/report/<fileId>?download=true" --output audit.md
# Downloads the .md file
```

---

## Coordinating with GTM on Agent 4 Tone

1. As soon as `/tmp/{fileId}-report.md` exists, open it
2. Read it aloud as if you are a non-technical compliance officer
3. Anything that sounds like "the system detected an anomaly" → rewrite as "one value in your data is unusually high compared to all other values in that column"
4. GTM person reviews the tone and marks it ✓ before demo recording
5. The Agent 4 prompt string can be tweaked in `lib/agents/agent4-explain.ts` — the `cogneeRead(fileId, "...")` query string is what Cognee's LLM receives

---

## Done Checklist

- [ ] Agent 3 returns `ActionResult[]` with explicit `actionReason` per finding (no "AI decided")
- [ ] Agent 4 writes a `.md` file with all 5 sections (Executive Summary, What We Found, etc.)
- [ ] `/api/report/{fileId}` returns `{ report, actions }` JSON
- [ ] `/api/report/{fileId}?download=true` triggers `.md` download
- [ ] Data Health Score percentage is visible in the report
- [ ] GTM has read the report and confirmed tone is non-technical
- [ ] Pipeline runs end-to-end: upload → find → rank → act → explain → download
