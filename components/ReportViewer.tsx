'use client';
// Song owns this file.

export function ReportViewer({ fileId, report }: { fileId: string; report: string }) {
  return (
    <div className="bg-white border border-gray-200 rounded-2xl p-6">
      <div className="flex items-center justify-between mb-5">
        <h2 className="text-xl font-bold text-gray-900">Audit Report</h2>
        <a
          href={`/api/report/${fileId}?download=true`}
          className="inline-block bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold px-5 py-2 rounded-lg transition-colors"
          download
        >
          Download Report (.md)
        </a>
      </div>
      <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-gray-800 border-t pt-5">
        {report}
      </pre>
    </div>
  );
}
