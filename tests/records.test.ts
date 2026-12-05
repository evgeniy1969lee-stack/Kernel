import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addRecord, getBestRecord, getRecords, RECORDS_KEY } from '../src/storage/records';

let values: Map<string, string>;
let storage: { getItem: ReturnType<typeof vi.fn>; setItem: ReturnType<typeof vi.fn> };

beforeEach(() => {
  values = new Map();
  storage = {
    getItem: vi.fn((key: string) => values.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => { values.set(key, value); }),
  };
  vi.stubGlobal('localStorage', storage);
});
afterEach(() => vi.unstubAllGlobals());

describe('records storage', () => {
  it('reads an empty store without writing', () => {
    expect(getRecords()).toEqual([]);
    expect(getBestRecord()).toBeUndefined();
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it('adds and restores a first result without a name', () => {
    expect(addRecord({ score: 100 })).toEqual({ qualified: true, records: [{ score: 100 }], available: true });
    expect(JSON.parse(values.get(RECORDS_KEY)!)).toEqual([{ score: 100 }]);
    expect(getRecords()).toEqual([{ score: 100 }]);
    expect(getBestRecord()).toEqual({ score: 100 });
  });

  it('sorts, limits to five, evicts the worst and rejects a lower result', () => {
    for (const score of [10, 30, 50, 20, 40]) addRecord({ score });
    expect(getRecords().map(x => x.score)).toEqual([50, 40, 30, 20, 10]);
    expect(addRecord({ score: 35 }).records.map(x => x.score)).toEqual([50, 40, 35, 30, 20]);
    storage.setItem.mockClear();
    expect(addRecord({ score: 1 }).qualified).toBe(false);
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it('keeps earlier equal results first, including at the cutoff', () => {
    for (const name of ['a', 'b', 'c', 'd', 'e']) addRecord({ name, score: 10 });
    expect(addRecord({ name: 'f', score: 10 }).qualified).toBe(false);
    expect(getRecords().map(x => x.name)).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it('copies input and returned entries', () => {
    const entry = Object.freeze({ name: 'A', score: 5 });
    const result = addRecord(entry);
    expect(result.records[0]).not.toBe(entry);
    result.records.splice(0);
    expect(getRecords()).toEqual([entry]);
  });

  it.each(['{', '{}', '[{"score":-1}]', '[{"score":1,"name":3}]', '[null]'])('ignores corrupted data %s', raw => {
    values.set(RECORDS_KEY, raw);
    expect(getRecords()).toEqual([]);
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it.each([-1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])('rejects invalid score %s', score => {
    expect(addRecord({ score })).toEqual({ qualified: false, records: [], available: true });
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it('handles unavailable localStorage', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(getRecords()).toEqual([]);
    expect(addRecord({ score: 1 })).toEqual({ qualified: false, records: [], available: false });
  });

  it('handles a throwing localStorage accessor', () => {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new DOMException('denied', 'SecurityError'); } });
    expect(getRecords()).toEqual([]);
    expect(addRecord({ score: 1 }).available).toBe(false);
  });

  it('handles read errors without writing', () => {
    storage.getItem.mockImplementation(() => { throw new DOMException('denied', 'SecurityError'); });
    expect(addRecord({ score: 1 })).toEqual({ qualified: false, records: [], available: false });
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it('handles write errors', () => {
    storage.setItem.mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError'); });
    expect(addRecord({ score: 1 })).toEqual({ qualified: false, records: [], available: false });
  });
});
