'use client';
// Song owns this file.
import { useRef, useState } from 'react';

type Props = { onUploadComplete: (fileId: string) => void };

export function UploadZone({ onUploadComplete }: Props) {
  const [dragging, setDragging] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLInputElement>(null);

  async function handleFile(file: File) {
    if (!file.name.endsWith('.csv')) {
      setError('Only CSV files are supported.');
      return;
    }
    setFileName(file.name);
    setLoading(true);
    setError(null);

    try {
      const fd = new FormData();
      fd.append('file', file);

      const up = await fetch('/api/upload', { method: 'POST', body: fd });
      const { fileId, error: upErr } = await up.json();
      if (upErr) throw new Error(upErr);

      await fetch('/api/pipeline/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileId }),
      });

      onUploadComplete(fileId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
      setLoading(false);
    }
  }

  return (
    <div
      className={`border-2 border-dashed rounded-2xl p-14 text-center cursor-pointer transition-colors select-none ${
        dragging ? 'border-blue-500 bg-blue-50' : 'border-gray-300 hover:border-blue-400 hover:bg-gray-50'
      }`}
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => { e.preventDefault(); setDragging(false); const f = e.dataTransfer.files[0]; if (f) handleFile(f); }}
      onClick={() => ref.current?.click()}
    >
      <input ref={ref} type="file" accept=".csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }} />

      {loading ? (
        <p className="text-blue-600 font-semibold text-lg">Uploading {fileName}…</p>
      ) : fileName ? (
        <p className="text-green-600 font-semibold text-lg">✓ {fileName} — starting analysis…</p>
      ) : (
        <>
          <div className="text-5xl mb-4">📂</div>
          <p className="text-gray-800 font-semibold text-xl mb-1">Drop your data file here</p>
          <p className="text-gray-400">or click to browse — CSV files only</p>
        </>
      )}

      {error && <p className="text-red-500 text-sm mt-3">{error}</p>}
    </div>
  );
}
