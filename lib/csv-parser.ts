// Martin owns this file.

export type Row = Record<string, string> & { _rowIndex: string };

export function parseCSV(content: string): Row[] {
  const lines = content.trim().split('\n');
  const headers = lines[0].split(',').map((h) => h.trim());
  return lines.slice(1).map((line, idx) => {
    const values = splitCSVLine(line);
    const row: Row = { _rowIndex: String(idx + 2) };
    headers.forEach((h, i) => {
      row[h] = (values[i] ?? '').trim();
    });
    return row;
  });
}

function splitCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (const char of line) {
    if (char === '"') { inQuotes = !inQuotes; continue; }
    if (char === ',' && !inQuotes) { result.push(current); current = ''; continue; }
    current += char;
  }
  result.push(current);
  return result;
}

// ── Detection functions ──────────────────────────────────────────────────────

export type FindingType = 'duplicate' | 'null' | 'unit_conflict' | 'contradiction' | 'anomaly';

export type Finding = {
  id: string;
  type: FindingType;
  row: number;
  column: string;
  description: string;
  rawValue: string;
};

const REQUIRED_FIELDS = [
  'record_id', 'part_number', 'customer_id',
  'production_date', 'ship_date', 'status', 'plant_id',
];

export function detectNulls(rows: Row[]): Finding[] {
  const findings: Finding[] = [];
  rows.forEach((row, idx) => {
    const rowNum = idx + 2;
    REQUIRED_FIELDS.forEach((field) => {
      if (!row[field] || row[field].trim() === '') {
        findings.push({
          id: `NULL-${rowNum}-${field}`,
          type: 'null',
          row: rowNum,
          column: field,
          description: `Required field "${field}" is empty in row ${rowNum}.`,
          rawValue: '',
        });
      }
    });
  });
  return findings;
}

export function detectDuplicates(rows: Row[]): Finding[] {
  const seen = new Map<string, number>();
  const findings: Finding[] = [];
  rows.forEach((row, idx) => {
    const rowNum = idx + 2;
    const key = `${row.part_number}|${row.customer_id}|${row.production_date}|${row.plant_id}`;
    if (seen.has(key)) {
      const origRow = seen.get(key)! + 2;
      findings.push({
        id: `DUP-${rowNum}`,
        type: 'duplicate',
        row: rowNum,
        column: 'record_id',
        description: `Row ${rowNum} duplicates row ${origRow}: identical part_number (${row.part_number}), customer_id (${row.customer_id}), production_date (${row.production_date}), and plant_id (${row.plant_id}).`,
        rawValue: row.record_id,
      });
    } else {
      seen.set(key, idx);
    }
  });
  return findings;
}

const LENGTH_UNITS = new Set(['mm', 'cm', 'm', 'inch', 'ft', 'in']);

export function detectUnitConflicts(rows: Row[]): Finding[] {
  const findings: Finding[] = [];
  rows.forEach((row, idx) => {
    const rowNum = idx + 2;
    const unit = (row.unit ?? '').toLowerCase().trim();
    const partName = (row.part_name ?? '').toLowerCase();
    const partNum = (row.part_number ?? '').toLowerCase();

    // Quantity columns should use count units, not length units
    if (LENGTH_UNITS.has(unit)) {
      const qty = parseFloat(row.quantity);
      // Bolts/screws/nuts/assemblies measured in mm is a unit conflict
      const isAssemblyPart =
        partName.includes('assembly') ||
        partName.includes('bolt') ||
        partName.includes('nut') ||
        partNum.startsWith('bolt');
      if (isAssemblyPart && !isNaN(qty)) {
        findings.push({
          id: `UNIT-${rowNum}`,
          type: 'unit_conflict',
          row: rowNum,
          column: 'unit',
          description: `Part "${row.part_name}" (row ${rowNum}) has quantity unit "${row.unit}" — a length unit applied to a countable assembly part. Expected "pcs" or "units".`,
          rawValue: row.unit,
        });
      }
    }
  });
  return findings;
}

export function detectDateContradictions(rows: Row[]): Finding[] {
  const findings: Finding[] = [];
  rows.forEach((row, idx) => {
    const rowNum = idx + 2;
    const prod = new Date(row.production_date);
    const ship = new Date(row.ship_date);
    const modified = new Date(row.last_modified);

    if (!isNaN(prod.getTime()) && !isNaN(ship.getTime()) && ship < prod) {
      findings.push({
        id: `DATE-SHIP-${rowNum}`,
        type: 'contradiction',
        row: rowNum,
        column: 'ship_date',
        description: `ship_date (${row.ship_date}) precedes production_date (${row.production_date}) in row ${rowNum} — a part cannot ship before it is produced.`,
        rawValue: row.ship_date,
      });
    }

    if (!isNaN(ship.getTime()) && !isNaN(modified.getTime()) && modified < ship) {
      findings.push({
        id: `DATE-MOD-${rowNum}`,
        type: 'contradiction',
        row: rowNum,
        column: 'last_modified',
        description: `last_modified (${row.last_modified}) precedes ship_date (${row.ship_date}) in row ${rowNum} — record was last modified before it shipped, which is logically impossible for a shipped record.`,
        rawValue: row.last_modified,
      });
    }
  });
  return findings;
}

export function detectAnomalies(rows: Row[], columns: string[]): Finding[] {
  const findings: Finding[] = [];

  for (const col of columns) {
    const values = rows
      .map((r) => parseFloat(r[col]))
      .filter((v) => !isNaN(v));

    if (values.length < 10) continue;

    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const variance = values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length;
    const stddev = Math.sqrt(variance);
    if (stddev === 0) continue;

    rows.forEach((row, idx) => {
      const val = parseFloat(row[col]);
      if (isNaN(val)) return;
      const z = Math.abs((val - mean) / stddev);
      if (z > 3) {
        const rowNum = idx + 2;
        findings.push({
          id: `ANOM-${col}-${rowNum}`,
          type: 'anomaly',
          row: rowNum,
          column: col,
          description: `Value ${val} in "${col}" at row ${rowNum} is ${z.toFixed(1)}σ from the column mean (μ=${mean.toFixed(2)}, σ=${stddev.toFixed(2)}) — exceeds the 3-sigma outlier threshold.`,
          rawValue: row[col],
        });
      }
    });
  }

  return findings;
}

export function detectCustomerIdFormat(rows: Row[]): Finding[] {
  // Track 01 dataset: valid customer IDs follow pattern CU-XXXX or CX-XXXX
  const VALID_PATTERN = /^C[UX]-[A-Z0-9]{4}$/;
  const findings: Finding[] = [];
  rows.forEach((row, idx) => {
    const rowNum = idx + 2;
    const cid = (row.customer_id ?? '').trim();
    if (cid && !VALID_PATTERN.test(cid)) {
      findings.push({
        id: `FMT-CID-${rowNum}`,
        type: 'anomaly',
        row: rowNum,
        column: 'customer_id',
        description: `customer_id "${cid}" in row ${rowNum} does not match the expected format "CU-XXXX" or "CX-XXXX". May be a data entry error or orphaned reference.`,
        rawValue: cid,
      });
    }
  });
  return findings;
}
