// Isayah owns this file.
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
    const report = readFileSync(reportPath, 'utf-8');
    return new NextResponse(report, {
      headers: {
        'Content-Type': 'text/markdown',
        'Content-Disposition': `attachment; filename="reconguard-audit-${fileId.slice(0, 8)}.md"`,
      },
    });
  }

  let actions: unknown[] = [];
  try {
    actions = JSON.parse(readFileSync(`/tmp/${fileId}-actions.json`, 'utf-8'));
  } catch { /* no actions yet */ }

  const report = readFileSync(reportPath, 'utf-8');
  return NextResponse.json({ report, actions });
}
