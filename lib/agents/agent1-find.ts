// Prit owns this file.
import { readFileSync } from 'fs';
import path from 'path';
import {
  parseCSV,
  detectNulls,
  detectDuplicates,
  detectUnitConflicts,
  detectDateContradictions,
  detectAnomalies,
  detectCustomerIdFormat,
  type Finding,
} from '../csv-parser';
import { cogneeWrite } from '../cognee';

export type { Finding };

export async function runAgent1Find(fileId: string): Promise<Finding[]> {
  const filePath = path.join('/tmp', `${fileId}.csv`);
  const content = readFileSync(filePath, 'utf-8');
  const rows = parseCSV(content);

  const findings: Finding[] = [
    ...detectNulls(rows),
    ...detectDuplicates(rows),
    ...detectUnitConflicts(rows),
    ...detectDateContradictions(rows),
    ...detectAnomalies(rows, ['weight_kg', 'quantity']),
    ...detectCustomerIdFormat(rows),
  ];

  await cogneeWrite(fileId, 'findings', findings);
  return findings;
}
