// Run with: npx tsx scripts/test-agent1.ts
// Tests all detection functions against the Kaggle CSV — no Cognee required.
import { copyFileSync, writeFileSync } from 'fs';
import { readFileSync } from 'fs';
import {
  parseCSV,
  detectNulls,
  detectDuplicates,
  detectUnitConflicts,
  detectDateContradictions,
  detectAnomalies,
  detectCustomerIdFormat,
  type Finding,
} from '../lib/csv-parser';

const FILE_ID = 'test-kaggle-001';
copyFileSync('./data/track01_data_rescue.csv', `/tmp/${FILE_ID}.csv`);

const content = readFileSync(`/tmp/${FILE_ID}.csv`, 'utf-8');
const rows = parseCSV(content);

console.log(`\nParsed ${rows.length} rows from track01_data_rescue.csv\n`);

const nulls      = detectNulls(rows);
const dupes      = detectDuplicates(rows);
const units      = detectUnitConflicts(rows);
const dates      = detectDateContradictions(rows);
const anomalies  = detectAnomalies(rows, ['weight_kg', 'quantity']);
const cidFormat  = detectCustomerIdFormat(rows);

const findings: Finding[] = [...nulls, ...dupes, ...units, ...dates, ...anomalies, ...cidFormat];

console.log('=== Agent 1 FIND Results ===');
console.log(`  nulls:               ${nulls.length}`);
console.log(`  duplicates:          ${dupes.length}`);
console.log(`  unit_conflicts:      ${units.length}`);
console.log(`  contradictions:      ${dates.length}`);
console.log(`  anomalies (3σ):      ${anomalies.length}`);
console.log(`  customer_id format:  ${cidFormat.length}`);
console.log(`  ─────────────────────────`);
console.log(`  TOTAL:               ${findings.length}`);

console.log('\n--- First 5 findings ---');
console.log(JSON.stringify(findings.slice(0, 5), null, 2));

if (dates.length > 0) {
  console.log('\n--- First contradiction (critical) ---');
  console.log(JSON.stringify(dates[0], null, 2));
}

if (anomalies.length > 0) {
  console.log('\n--- First anomaly ---');
  console.log(JSON.stringify(anomalies[0], null, 2));
}

writeFileSync(`/tmp/${FILE_ID}-findings.json`, JSON.stringify(findings, null, 2));
console.log(`\nFull results saved to /tmp/${FILE_ID}-findings.json`);
