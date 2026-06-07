// Martin owns this file.
// TODO(Martin): confirm GEODO_BASE_URL and request body shape from Geodo API docs.

const GEODO_KEY = process.env.GEODO_API_KEY;
const GEODO_BASE = process.env.GEODO_BASE_URL ?? 'https://api.geodo.ai';

export type GeodoResult = {
  entityId: string;
  verified: boolean;
  name?: string;
  type?: string;
  confidence?: number;
  note?: string;
};

export async function lookupEntity(entityId: string): Promise<GeodoResult> {
  if (!GEODO_KEY) {
    return { entityId, verified: false, note: 'GEODO_API_KEY not set — skipping entity check.' };
  }

  try {
    const res = await fetch(`${GEODO_BASE}/v1/entities/lookup`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${GEODO_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ id: entityId }),
    });

    if (!res.ok) {
      return { entityId, verified: false, note: `Geodo returned ${res.status}` };
    }

    const data = await res.json();
    return {
      entityId,
      verified: data.verified ?? false,
      name: data.name,
      type: data.type,
      confidence: data.confidence,
    };
  } catch (err) {
    return { entityId, verified: false, note: `Geodo lookup failed: ${String(err)}` };
  }
}
