'use client';
// Song owns this file.
import { useRouter } from 'next/navigation';
import { UploadZone } from '@/components/UploadZone';

export default function HomePage() {
  const router = useRouter();

  return (
    <main className="min-h-screen bg-gradient-to-b from-slate-50 to-white flex flex-col items-center justify-center p-8">
      <div className="max-w-2xl w-full">
        <div className="text-center mb-10">
          <h1 className="text-5xl font-bold text-gray-900 tracking-tight mb-3">ReconGuard</h1>
          <p className="text-xl text-gray-500 leading-relaxed">
            Upload your data file. Four agents find every issue, fix what they can,
            and hand you a plain-English report — ready for your auditor.
          </p>
        </div>
        <UploadZone onUploadComplete={(fileId) => router.push(`/results/${fileId}`)} />
        <p className="text-center text-xs text-gray-300 mt-6">
          Supports CSV files · Powered by Cognee · VibeFORWARD NYC 2026
        </p>
      </div>
    </main>
  );
}
