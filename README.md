# ReconGuard
**VibeFORWARD Hackathon 2026 · NYC · Track 01 — Data Rescue**

Upload a messy CSV. Four agents find every issue, fix what they can, and produce a plain-English compliance report — ready for your auditor. No database, no SQL, no technical knowledge required.

---

## Team

| Person | Role | Files Owned |
|---|---|---|
| **Prit** | Agent Orchestration Lead | `agent1-find.ts`, `agent2-rank.ts`, `/api/upload`, `/api/pipeline/*` |
| **Isayah** | Agent Execution Lead | `agent3-act.ts`, `agent4-explain.ts`, `/api/report` |
| **Martin** | Infra & API Keys | `lib/cognee.ts`, `lib/csv-parser.ts`, `lib/geodo.ts`, `.env.local` |
| **Song** | Frontend & Demo | `components/*`, `app/page.tsx`, `app/results/[fileId]/page.tsx` |

Each person has a dedicated `.md` file: `PRIT.md`, `ISAYAH.md`, `MARTIN.md`, `SONG.md`.
**Open your file. Follow it. Do not touch files not listed in your ownership section.**

---

## Product Brief

- **Who it's for:** Compliance officers who have never opened a database
- **What it does:** Upload messy CSV → 4 agents find, rank, fix, explain → download audit report
- **What success looks like:** Non-technical user uploads, reads narrative, downloads, never touches raw data
- **What we will NOT build:** Auth, real-time DB connectors, multi-file processing, PDF output, websockets

---

## Agent Pipeline

```
Upload CSV
    ↓
Agent 1 — FIND     Detects: duplicates, nulls, unit conflicts, date contradictions, 3σ anomalies
    ↓ (writes to Cognee + /tmp/{fileId}-findings.json)
Agent 2 — RANK     Sorts worst-first. Hardcoded severity rules. Every finding gets an explicit rankReason.
    ↓ (writes to Cognee + /tmp/{fileId}-ranked.json)
Agent 3 — ACT      auto_fix / flag_for_review / escalate. Every decision has an explicit actionReason.
    ↓ (writes to Cognee + /tmp/{fileId}-actions.json)
Agent 4 — EXPLAIN  Plain-English compliance report. Cognee LLM call. GTM reviews tone.
    ↓ (writes to Cognee + /tmp/{fileId}-report.md)
Download .md report
```

**Cognee is the shared memory backbone.** Every agent reads from and writes to Cognee.
No OpenAI, Anthropic, or Groq — all LLM calls go through Cognee's model routing.

---

## API Routes

| Method | Route | Owner | Description |
|---|---|---|---|
| `POST` | `/api/upload` | Prit | Accepts CSV multipart, saves to `/tmp/{fileId}.csv`, returns `{ fileId }` |
| `POST` | `/api/pipeline/run` | Prit | Starts all 4 agents async, returns immediately |
| `GET` | `/api/pipeline/status/{fileId}` | Prit | Returns `{ agents: { find, rank, act, explain }, completedAt? }` |
| `GET` | `/api/report/{fileId}` | Isayah | Returns `{ report: string, actions: ActionResult[] }` |
| `GET` | `/api/report/{fileId}?download=true` | Isayah | Streams `.md` file download |

---

## 3-Hour Timeline

| Time | Milestone |
|---|---|
| 0:00–0:20 | Martin: Cognee trial + API key + `.env.local` · Song: `npm run dev`, preview upload page |
| 0:00–0:20 | Prit: `dhub search` · Martin: `dhub search` · Isayah: review types |
| 0:20–0:50 | Prit: Agent 1 tested on Kaggle CSV · Martin: verify Cognee write works |
| 0:50–1:20 | Prit: Agent 2 · Isayah: Agent 3 · Song: all 4 components with mock data |
| 1:20–1:50 | Isayah: Agent 4 + GTM tone review · Prit: full pipeline curl test |
| 1:50–2:10 | Song: wire components to real API · E2E test: upload → download |
| 2:10–2:40 | Bug fixes, edge cases, Geodo integration |
| 2:40–3:00 | Trupeer recording · Submit |

---

## Judging Rules (Do Not Forget)

- Every `rankReason` must be a specific sentence (e.g. `"CRITICAL: ship_date (2024-01-01) precedes production_date..."`)
- Every `actionReason` must be a specific sentence
- **"AI decided" / "model said so" / "auto-flagged" = immediate judging deduction**
- Cognee must be used for all LLM calls — no OpenAI/Anthropic/Groq imports anywhere

---

## Stack

- **Next.js 15** (App Router, TypeScript, Tailwind CSS)
- **Cognee Cloud** — agent memory + model routing (all LLM calls)
- **Geodo** — entity verification (optional, non-blocking)
- **Decision Hub (dhub)** — agent skill registry

## Local Dev

```bash
npm run dev                          # starts at http://localhost:3000
npx tsx scripts/test-agent1.ts       # test Agent 1 without Cognee
```
