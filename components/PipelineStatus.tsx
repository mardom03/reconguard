'use client';
// Song owns this file.
import { useEffect, useState } from 'react';

type S = 'pending' | 'running' | 'done' | 'error';
type State = { agents: { find: S; rank: S; act: S; explain: S }; error?: string; completedAt?: string };

const STEPS = [
  { key: 'find' as const,    label: 'Agent 1 — FIND',    desc: 'Scanning for duplicates, nulls, unit conflicts, and anomalies' },
  { key: 'rank' as const,    label: 'Agent 2 — RANK',    desc: 'Sorting issues worst-first with an explicit reason per finding' },
  { key: 'act' as const,     label: 'Agent 3 — ACT',     desc: 'Auto-fixing safe issues, escalating critical ones' },
  { key: 'explain' as const, label: 'Agent 4 — EXPLAIN', desc: 'Writing your plain-English compliance report' },
];

function Badge({ s }: { s: S }) {
  const cls = {
    pending: 'bg-gray-100 text-gray-400',
    running: 'bg-blue-100 text-blue-700 animate-pulse',
    done:    'bg-green-100 text-green-700',
    error:   'bg-red-100 text-red-600',
  }[s];
  const label = { pending: 'Waiting', running: 'Running…', done: 'Done ✓', error: 'Error' }[s];
  return <span className={`px-3 py-1 rounded-full text-xs font-semibold ${cls}`}>{label}</span>;
}

export function PipelineStatus({ fileId, onComplete }: { fileId: string; onComplete: () => void }) {
  const [state, setState] = useState<State | null>(null);

  useEffect(() => {
    const iv = setInterval(async () => {
      const res = await fetch(`/api/pipeline/status/${fileId}`);
      if (!res.ok) return;
      const data: State = await res.json();
      setState(data);
      if (data.completedAt || data.error) {
        clearInterval(iv);
        if (data.completedAt) onComplete();
      }
    }, 2000);
    return () => clearInterval(iv);
  }, [fileId, onComplete]);

  if (!state) return <p className="text-gray-400 text-sm">Starting pipeline…</p>;

  return (
    <div className="space-y-2">
      {STEPS.map(({ key, label, desc }) => (
        <div key={key} className="flex items-center justify-between bg-white border border-gray-200 rounded-xl px-5 py-4">
          <div>
            <p className="font-semibold text-gray-900 text-sm">{label}</p>
            <p className="text-xs text-gray-400 mt-0.5">{desc}</p>
          </div>
          <Badge s={state.agents[key]} />
        </div>
      ))}
      {state.error && (
        <p className="text-red-500 text-sm px-1">Pipeline error: {state.error}</p>
      )}
    </div>
  );
}
