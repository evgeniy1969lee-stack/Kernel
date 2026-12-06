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

describe('медленный игрок: реакция раз в 0,5 с (средний человек)', () => {
  for (const def of LEVELS) {
    it(`уровень ${def.id}: проходим в лимит времени, ёлка не гибнет`, () => {
      const state = LevelLoader.load(def.id);
      const limit = state.rules.timeLimitMs!;
      for (let i = 0; state.status === 'playing' && i < limit / TICK_MS + 10; i++) {
        if (i % 10 === 0) botAct(state);
        tick(state, TICK_MS);
      }
      console.log(`slow level ${def.id}: ${state.status} t=${state.timeMs / 1000}s hearts=${state.hearts}`);
      expect(state.status).toBe('won');
      expect(state.hearts).toBeGreaterThanOrEqual(def.minHeartsToWin ?? 1);
    });
  }
});
