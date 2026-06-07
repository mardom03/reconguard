// Prit owns this file.
import { readFileSync, existsSync } from 'fs';
import { NextRequest, NextResponse } from 'next/server';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ fileId: string }> },
) {
  const { fileId } = await params;
  const sp = `/tmp/${fileId}-status.json`;

  if (!existsSync(sp)) {
    return NextResponse.json({ error: 'Pipeline not found.' }, { status: 404 });
  }

  return NextResponse.json(JSON.parse(readFileSync(sp, 'utf-8')));
}
