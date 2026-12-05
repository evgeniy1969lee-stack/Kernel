import balance from '../data/balance.json';

export interface ScoreInput {
  readonly hearts: number;
  readonly snowLeft: number;
  readonly miceKilled: number;
  readonly iceStuns: number;
}

/**
 * Calculates a score from confirmed counts. Each count must be a non-negative
 * safe integer; invalid counts or an unsafe total throw RangeError. Counts are
 * not capped: their gameplay limits and timing belong to the game engine.
 */
export function calculateScore(input: ScoreInput): number {
  const { hearts, snowLeft, miceKilled, iceStuns } = input;
  for (const value of [hearts, snowLeft, miceKilled, iceStuns]) {
    if (!Number.isSafeInteger(value) || value < 0) throw new RangeError('Score counts must be non-negative safe integers');
  }
  const score = hearts * balance.score.heart + snowLeft * balance.score.snowLeft
    + miceKilled * balance.score.miceKilled + iceStuns * balance.score.iceStun;
  if (!Number.isSafeInteger(score)) throw new RangeError('Score must be a safe integer');
  return score;
}
