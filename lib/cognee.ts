// Martin owns this file. Do not edit without flagging Martin.
// TODO(Martin): verify /api/v1/add body shape against your Cognee tenant docs.

const COGNEE_BASE = process.env.COGNEE_TENANT_URL;
const COGNEE_KEY = process.env.COGNEE_API_KEY;

function headers() {
  if (!COGNEE_BASE) throw new Error('COGNEE_TENANT_URL not set — see Martin.');
  if (!COGNEE_KEY) throw new Error('COGNEE_API_KEY not set — see Martin.');
  return { 'X-Api-Key': COGNEE_KEY, 'Content-Type': 'application/json' };
}

function dataset(fileId: string) {
  return `reconguard-${fileId}`;
}

export async function cogneeWrite(fileId: string, key: string, data: unknown): Promise<void> {
  const text = `[${key}]\n${JSON.stringify(data, null, 2)}`;
  const ds = dataset(fileId);

  await fetch(`${COGNEE_BASE}/api/v1/add`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ data: text, datasets: [ds] }),
  });

  await fetch(`${COGNEE_BASE}/api/v1/cognify`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ datasets: [ds] }),
  });
}

export async function cogneeRead(fileId: string, query: string): Promise<string> {
  const res = await fetch(`${COGNEE_BASE}/api/v1/search`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ query, datasets: [dataset(fileId)] }),
  });

  const json = await res.json();
  if (typeof json === 'string') return json;
  if (Array.isArray(json)) return JSON.stringify(json);
  if (json.data) return typeof json.data === 'string' ? json.data : JSON.stringify(json.data);
  if (json.results) return JSON.stringify(json.results);
  return JSON.stringify(json);
}
