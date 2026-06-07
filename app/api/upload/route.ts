// Prit owns this file.
import { writeFileSync } from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  const formData = await req.formData();
  const file = formData.get('file') as File | null;

  if (!file) {
    return NextResponse.json({ error: 'No file provided.' }, { status: 400 });
  }
  if (!file.name.endsWith('.csv')) {
    return NextResponse.json({ error: 'Only CSV files are supported.' }, { status: 400 });
  }

  const fileId = randomUUID();
  const buffer = Buffer.from(await file.arrayBuffer());
  writeFileSync(path.join('/tmp', `${fileId}.csv`), buffer);

  return NextResponse.json({ fileId });
}
