import { describe, expect, it } from 'vitest';
import balance from '../src/data/balance.json';
import { calculateScore, type ScoreInput } from '../src/game/score';

const zero: ScoreInput = { hearts: 0, snowLeft: 0, miceKilled: 0, iceStuns: 0 };

describe('calculateScore', () => {
  it('returns zero for zero counts', () => expect(calculateScore(zero)).toBe(0));

  it.each([
    ['hearts', balance.score.heart],
    ['snowLeft', balance.score.snowLeft],
    ['miceKilled', balance.score.miceKilled],
    ['iceStuns', balance.score.iceStun],
  ] as const)('scores %s independently', (field, coefficient) => {
    expect(calculateScore({ ...zero, [field]: 1 })).toBe(coefficient);
  });

  it('adds all contributions', () => {
    expect(calculateScore({ hearts: 2, snowLeft: 3, miceKilled: 4, iceStuns: 5 })).toBe(385);
  });

  it('accepts maximum hearts and snow from balance', () => {
    expect(calculateScore({ ...zero, hearts: balance.hearts, snowLeft: balance.snow.max })).toBe(480);
  });

  it('does not mutate the input', () => {
    const input = Object.freeze({ hearts: 1, snowLeft: 2, miceKilled: 3, iceStuns: 4 });
    calculateScore(input);
    expect(input).toEqual({ hearts: 1, snowLeft: 2, miceKilled: 3, iceStuns: 4 });
  });

  it.each(['hearts', 'snowLeft', 'miceKilled', 'iceStuns'] as const)('rejects invalid %s', field => {
    for (const value of [-1, 0.5, NaN, Infinity, -Infinity, Number.MAX_SAFE_INTEGER + 1]) {
      expect(() => calculateScore({ ...zero, [field]: value })).toThrow(RangeError);
    }
  });

  it('rejects an unsafe total', () => {
    expect(() => calculateScore({ ...zero, hearts: Number.MAX_SAFE_INTEGER })).toThrow(RangeError);
  });
});
