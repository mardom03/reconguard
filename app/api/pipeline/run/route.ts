// Prit owns this file.
import { writeFileSync, readFileSync, existsSync } from 'fs';
import { NextRequest, NextResponse } from 'next/server';
import { runAgent1Find } from '@/lib/agents/agent1-find';
import { runAgent2Rank } from '@/lib/agents/agent2-rank';
import { runAgent3Act } from '@/lib/agents/agent3-act';
import { runAgent4Explain } from '@/lib/agents/agent4-explain';

type AgentKey = 'find' | 'rank' | 'act' | 'explain';
type AgentStatus = 'pending' | 'running' | 'done' | 'error';

type PipelineState = {
  fileId: string;
  agents: Record<AgentKey, AgentStatus>;
  error?: string;
  completedAt?: string;
};

function statusPath(fileId: string) {
  return `/tmp/${fileId}-status.json`;
}

function readState(fileId: string): PipelineState {
  try {
    return JSON.parse(readFileSync(statusPath(fileId), 'utf-8'));
  } catch {
    return { fileId, agents: { find: 'pending', rank: 'pending', act: 'pending', explain: 'pending' } };
  }
}

function patch(fileId: string, updates: Partial<PipelineState['agents']>) {
  const state = readState(fileId);
  state.agents = { ...state.agents, ...updates };
  writeFileSync(statusPath(fileId), JSON.stringify(state));
}

export async function POST(req: NextRequest) {
  const { fileId } = await req.json();
  if (!fileId) return NextResponse.json({ error: 'fileId required' }, { status: 400 });

  const initial: PipelineState = {
    fileId,
    agents: { find: 'pending', rank: 'pending', act: 'pending', explain: 'pending' },
  };
  writeFileSync(statusPath(fileId), JSON.stringify(initial));

  // Fire-and-forget — safe in Next.js dev server (local demo only)
  runPipeline(fileId).catch(console.error);

  return NextResponse.json({ status: 'started', fileId });
}

async function runPipeline(fileId: string) {
  try {
    patch(fileId, { find: 'running' });
    const findings = await runAgent1Find(fileId);
    writeFileSync(`/tmp/${fileId}-findings.json`, JSON.stringify(findings));
    patch(fileId, { find: 'done', rank: 'running' });

    const ranked = await runAgent2Rank(fileId);
    writeFileSync(`/tmp/${fileId}-ranked.json`, JSON.stringify(ranked));
    patch(fileId, { rank: 'done', act: 'running' });

    const actions = await runAgent3Act(fileId);
    writeFileSync(`/tmp/${fileId}-actions.json`, JSON.stringify(actions));
    patch(fileId, { act: 'done', explain: 'running' });

    const report = await runAgent4Explain(fileId);
    writeFileSync(`/tmp/${fileId}-report.md`, report);
    patch(fileId, { explain: 'done' });

    const state = readState(fileId);
    state.completedAt = new Date().toISOString();
    writeFileSync(statusPath(fileId), JSON.stringify(state));
  } catch (err) {
    const state = readState(fileId);
    state.error = err instanceof Error ? err.message : String(err);
    writeFileSync(statusPath(fileId), JSON.stringify(state));
  }
}
