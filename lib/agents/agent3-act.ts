// Isayah owns this file. Full implementation in ISAYAH.md.
import { readFileSync } from 'fs';
import { cogneeRead, cogneeWrite } from '../cognee';
import type { RankedFinding } from './agent2-rank';

export type ActionResult = RankedFinding & {
  action: 'auto_fixed' | 'flagged_for_review' | 'escalated';
  actionDetail: string;
  actionReason: string;
};

function decide(f: RankedFinding): Pick<ActionResult, 'action' | 'actionDetail' | 'actionReason'> {
  if (f.type === 'duplicate') {
    return {
      action: 'auto_fixed',
      actionDetail: `Duplicate row ${f.row} removed. Original record retained at first occurrence.`,
      actionReason: `Rows with identical part_number, customer_id, production_date, and plant_id carry no new information. Removing the duplicate preserves record integrity and is safe to do without source data.`,
    };
  }

  if (f.severity === 'critical') {
    return {
      action: 'escalated',
      actionDetail: `Row ${f.row} — column "${f.column}" requires compliance officer review before this dataset can be submitted.`,
      actionReason: `${f.type === 'contradiction' ? 'Date contradiction' : 'Unit conflict'} in a critical audit column. Auto-correction would introduce fabricated data into a regulatory record — only a human with access to source documentation can resolve this.`,
    };
  }

  if (f.severity === 'high' && f.type === 'null') {
    return {
      action: 'escalated',
      actionDetail: `Required field "${f.column}" in row ${f.row} is empty — cannot be auto-filled.`,
      actionReason: `Missing mandatory audit field. Any auto-filled value would be fabricated. This must be sourced from the original plant records before the dataset can pass regulatory review.`,
    };
  }

  return {
    action: 'flagged_for_review',
    actionDetail: `Row ${f.row} — "${f.column}" marked for human review.`,
    actionReason:
      f.type === 'anomaly'
        ? `${f.description} Outlier may be a legitimate edge case (e.g., an oversized custom order) — a human reviewer must confirm before the row is corrected or cleared.`
        : `Missing non-mandatory field "${f.column}" in row ${f.row}. Automated correction could mask a data entry error — human confirmation required.`,
  };
}

export async function runAgent3Act(fileId: string): Promise<ActionResult[]> {
  await cogneeRead(fileId, 'summarize all ranked findings stored for this dataset');

  let ranked: RankedFinding[] = [];
  try {
    ranked = JSON.parse(readFileSync(`/tmp/${fileId}-ranked.json`, 'utf-8'));
  } catch {
    const raw = await cogneeRead(fileId, 'return ranked_findings as a JSON array');
    const match = raw.match(/\[[\s\S]*\]/);
    if (match) ranked = JSON.parse(match[0]);
  }

  const actions: ActionResult[] = ranked.map((f) => ({ ...f, ...decide(f) }));
  await cogneeWrite(fileId, 'actions', actions);
  return actions;
}
