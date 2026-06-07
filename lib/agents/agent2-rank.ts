// Prit owns this file. Full implementation in PRIT.md.
import { readFileSync } from 'fs';
import { cogneeRead, cogneeWrite } from '../cognee';
import type { Finding } from '../csv-parser';

export type RankedFinding = Finding & {
  severity: 'critical' | 'high' | 'medium' | 'low';
  rankReason: string;
};

const SEVERITY_ORDER: Record<RankedFinding['severity'], number> = {
  critical: 0, high: 1, medium: 2, low: 3,
};

const AUDIT_COLUMNS = new Set([
  'production_date', 'ship_date', 'customer_id', 'record_id', 'status', 'plant_id',
]);

function classify(f: Finding): { severity: RankedFinding['severity']; rankReason: string } {
  if (f.type === 'contradiction') {
    return {
      severity: 'critical',
      rankReason: `CRITICAL: ${f.description} Date contradictions in audit columns directly invalidate regulatory compliance — they cannot be resolved without source documentation.`,
    };
  }
  if (f.type === 'unit_conflict') {
    return {
      severity: 'critical',
      rankReason: `CRITICAL: ${f.description} Unit conflicts in manufacturing records violate ISO measurement standards required for regulatory audit submission.`,
    };
  }
  if (f.type === 'null' && AUDIT_COLUMNS.has(f.column)) {
    return {
      severity: 'high',
      rankReason: `HIGH: "${f.column}" is a mandatory audit field. An empty value in row ${f.row} means the record cannot appear in a regulatory submission as-is.`,
    };
  }
  if (f.type === 'null') {
    return {
      severity: 'medium',
      rankReason: `MEDIUM: "${f.column}" is empty in row ${f.row}. Non-mandatory field — requires human review before submission but does not block processing.`,
    };
  }
  if (f.type === 'duplicate') {
    return {
      severity: 'medium',
      rankReason: `MEDIUM: Row ${f.row} is a duplicate. Duplicate records inflate compliance counts. Safe to remove with an audit trail — original row is retained.`,
    };
  }
  // anomaly (including customer_id format issues)
  return {
    severity: 'low',
    rankReason: `LOW: Statistical or format anomaly in "${f.column}" at row ${f.row}. Outlier value is outside expected bounds but may be a legitimate edge case — flagged for review.`,
  };
}

export async function runAgent2Rank(fileId: string): Promise<RankedFinding[]> {
  // Engage Cognee memory as the LLM backbone for context continuity
  await cogneeRead(fileId, 'summarize all findings stored for this dataset');

  let findings: Finding[] = [];
  try {
    findings = JSON.parse(readFileSync(`/tmp/${fileId}-findings.json`, 'utf-8'));
  } catch {
    const raw = await cogneeRead(fileId, 'return all findings as a JSON array');
    const match = raw.match(/\[[\s\S]*\]/);
    if (match) findings = JSON.parse(match[0]);
  }

  const ranked: RankedFinding[] = findings
    .map((f) => ({ ...f, ...classify(f) }))
    .sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);

  await cogneeWrite(fileId, 'ranked_findings', ranked);
  return ranked;
}
