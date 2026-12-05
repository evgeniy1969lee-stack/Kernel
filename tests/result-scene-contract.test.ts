import { describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => ({ default: { Scene: class {}, GameObjects: { Container: class {} } } }));

import { isResultSceneData, resultView } from '../src/scenes/ResultScene';

describe('result scene contract', () => {
  it.each(['won', 'lost'] as const)('accepts a finished %s run with the supplied score', status => {
    const data = { status, score: 485, record: { score: 485, name: 'Игрок' }, recordsResult: undefined };
    expect(isResultSceneData(data)).toBe(true);
    expect(resultView(data)).toEqual({ records: [], best: undefined, noticeKey: undefined });
  });

  it('uses the returned top-five snapshot and qualification instead of treating the candidate as the best record', () => {
    const records = [{ score: 900, name: 'Лидер' }, { score: 485, name: 'Игрок' }];
    const data = { status: 'won' as const, score: 485, record: { score: 485, name: 'Игрок' },
      recordsResult: { available: true, qualified: true, records } };
    expect(isResultSceneData(data)).toBe(true);
    expect(resultView(data)).toEqual({ records, best: 900, noticeKey: 'records.qualified' });
    expect(resultView({ ...data, score: 10, recordsResult: { ...data.recordsResult, qualified: false } }).noticeKey)
      .toBe('records.notQualified');
  });

  it('shows a new best record from the saved snapshot', () => {
    const record = { score: 485, name: 'Игрок' };
    const data = { status: 'won' as const, score: 485, record,
      recordsResult: { available: true, qualified: true, records: [record] } };
    expect(resultView(data)).toEqual({ records: [record], best: 485, noticeKey: 'records.qualified' });
  });

  it('does not show the attempted record as saved when storage is unavailable', () => {
    const data = { status: 'lost' as const, score: 100, record: { score: 100, name: 'Игрок' },
      recordsResult: { available: false, qualified: false, records: [] } };
    expect(resultView(data)).toEqual({ records: [], best: undefined, noticeKey: 'records.unavailable' });
    expect(resultView({ ...data, recordsResult: { ...data.recordsResult, available: true } }))
      .toEqual({ records: [], best: undefined, noticeKey: 'records.notQualified' });
  });

  it.each([
    null, [], {}, { status: null, score: 5 }, { status: 'won', score: -1 },
    { status: 'lost', score: NaN }, { status: 'won', score: 2, record: 100 },
    { status: 'won', score: 2, record: { score: 2 } },
    { status: 'won', score: 2, recordsResult: { available: true, qualified: true, records: [{ score: -1 }] } },
  ])('rejects unfinished or invalid input: %j', input => {
    expect(isResultSceneData(input)).toBe(false);
  });
});
