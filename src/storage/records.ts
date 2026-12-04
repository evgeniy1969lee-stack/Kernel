export const RECORDS_KEY = 'nutcracker-snow-tactics.records.v1';
const LIMIT = 5;

export interface RecordEntry {
  readonly score: number;
  readonly name?: string;
}

export interface AddRecordResult {
  readonly qualified: boolean;
  readonly records: RecordEntry[];
  /** False if storage could not be accessed, read or written. */
  readonly available: boolean;
}

function validEntry(value: unknown): value is RecordEntry {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const entry = value as Record<string, unknown>;
  return typeof entry.score === 'number' && Number.isSafeInteger(entry.score) && entry.score >= 0
    && (entry.name === undefined || typeof entry.name === 'string');
}

function copy(entry: RecordEntry): RecordEntry {
  return entry.name === undefined ? { score: entry.score } : { score: entry.score, name: entry.name };
}

function read(): { records: RecordEntry[]; available: boolean } {
  let raw: string | null;
  try {
    raw = globalThis.localStorage.getItem(RECORDS_KEY);
  } catch {
    return { records: [], available: false };
  }
  if (raw === null) return { records: [], available: true };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || !parsed.every(validEntry)) return { records: [], available: true };
    return { records: parsed.map(copy).sort((a, b) => b.score - a.score).slice(0, LIMIT), available: true };
  } catch {
    return { records: [], available: true };
  }
}

/** Returns a fresh snapshot; reading never writes to storage. */
export function getRecords(): RecordEntry[] {
  return read().records;
}

export function getBestRecord(): RecordEntry | undefined {
  return getRecords()[0];
}

/** Equal scores retain insertion order. A failed write returns an empty table. */
export function addRecord(entry: RecordEntry): AddRecordResult {
  const current = read();
  if (!current.available) return { qualified: false, records: [], available: false };
  if (!validEntry(entry)) return { qualified: false, records: current.records, available: true };
  const candidate = copy(entry);
  const records = [...current.records];
  const index = records.findIndex(record => record.score < candidate.score);
  records.splice(index < 0 ? records.length : index, 0, candidate);
  const qualified = records.indexOf(candidate) < LIMIT;
  if (!qualified) return { qualified: false, records: current.records, available: true };
  records.length = Math.min(records.length, LIMIT);
  try {
    globalThis.localStorage.setItem(RECORDS_KEY, JSON.stringify(records));
    return { qualified: true, records: records.map(copy), available: true };
  } catch {
    return { qualified: false, records: [], available: false };
  }
}
