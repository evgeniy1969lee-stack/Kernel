import { describe, expect, it } from 'vitest';
import { LEVELS, LevelLoader } from '../src/game/LevelLoader';
import { TICK_MS, tick } from '../src/game/tick';
import { botAct } from './helpers/bot';

describe('автопрохождение 5 уровней (фиксированный dt)', () => {
  for (const def of LEVELS) {
    it(`уровень ${def.id}: победа в лимит времени`, () => {
      const state = LevelLoader.load(def.id);
      const limit = state.rules.timeLimitMs!;
      let ticks = 0;
      while (state.status === 'playing' && ticks < limit / TICK_MS + 10) {
        botAct(state);
        tick(state, TICK_MS);
        ticks++;
      }
      console.log(`level ${def.id}: ${state.status} t=${state.timeMs / 1000}s hearts=${state.hearts} snow=${state.snow}`);
      expect(state.status).toBe('won');
      expect(state.timeMs).toBeLessThanOrEqual(limit);
      if (def.minHeartsToWin !== undefined) expect(state.hearts).toBeGreaterThanOrEqual(def.minHeartsToWin);
    });
  }
});
