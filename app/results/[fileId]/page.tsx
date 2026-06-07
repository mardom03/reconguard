'use client';
// Song owns this file.
import { useState, useCallback } from 'react';
import { useParams } from 'next/navigation';
import { PipelineStatus } from '@/components/PipelineStatus';
import { FindingCard, type ActionResult } from '@/components/FindingCard';
import { ReportViewer } from '@/components/ReportViewer';

export default function ResultsPage() {
  const { fileId } = useParams<{ fileId: string }>();
  const [done, setDone] = useState(false);
  const [data, setData] = useState<{ report: string; actions: ActionResult[] } | null>(null);

  const handleComplete = useCallback(async () => {
    setDone(true);
    const res = await fetch(`/api/report/${fileId}`);
    if (res.ok) setData(await res.json());
  }, [fileId]);

  const critical = data?.actions.filter((a) => a.severity === 'critical').length ?? 0;
  const total = data?.actions.length ?? 0;

  return (
    <main className="min-h-screen bg-slate-50 p-8">
      <div className="max-w-3xl mx-auto space-y-8">

        <div>
          <a href="/" className="text-blue-500 text-sm hover:underline">← Upload another file</a>
          <h1 className="text-2xl font-bold text-gray-900 mt-2">Analysis in Progress</h1>
          <p className="text-xs text-gray-400 font-mono mt-1">File ID: {fileId}</p>
        </div>

        <section>
          <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-3">Pipeline</h2>
          <PipelineStatus fileId={fileId} onComplete={handleComplete} />
        </section>

        {done && data && (
          <>
            <section>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wider">
                  Issues Found ({total})
                </h2>
                {critical > 0 && (
                  <span className="text-xs bg-red-100 text-red-700 font-semibold px-3 py-1 rounded-full">
                    {critical} critical
                  </span>
                )}
              </div>
              <div className="space-y-2">
                {data.actions.map((a) => <FindingCard key={a.id} finding={a} />)}
                {data.actions.length === 0 && (
                  <p className="text-green-600 text-sm">✅ No issues found — your data is clean.</p>
                )}
              </div>
            </section>

            <section>
              <ReportViewer fileId={fileId} report={data.report} />
            </section>
          </>
        )}
      </div>
    </main>
  );
}
