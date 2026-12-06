import { describe, expect, it } from 'vitest';
import { LEVELS, LevelLoader } from '../src/game/LevelLoader';
import { TICK_MS, tick } from '../src/game/tick';
import type { GameState } from '../src/game/types';
import { botAct } from './helpers/bot';

/** Полный слепок состояния: сетка, юниты, таймеры, RNG. */
function snapshot(s: GameState): string {
  const tiles: unknown[] = [];
  for (let y = 0; y < s.grid.height; y++) for (let x = 0; x < s.grid.width; x++) tiles.push(s.grid.get(x, y));
  return JSON.stringify({ ...s, grid: tiles });
}

describe('детерминизм', () => {
  for (const def of LEVELS) {
    it(`уровень ${def.id}: два прогона с одним seed дают одно состояние на каждом тике`, () => {
      const a = LevelLoader.load(def.id, 7);
      const b = LevelLoader.load(def.id, 7);
      expect(snapshot(a)).toBe(snapshot(b));
      for (let i = 0; i < 1600 && a.status === 'playing'; i++) {
        botAct(a);
        botAct(b);
        const ea = tick(a, TICK_MS);
        const eb = tick(b, TICK_MS);
        expect(JSON.stringify(ea)).toBe(JSON.stringify(eb));
        expect(snapshot(a)).toBe(snapshot(b));
      }
      expect(a.status).not.toBe('playing');
    });
  }

  it('разные seed дают разные расписания спавна', () => {
    const a = LevelLoader.load(3, 1).rules.spawns;
    const b = LevelLoader.load(3, 2).rules.spawns;
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(b));
  });

  it('интервал между появлениями мышей не растёт по времени уровня', () => {
    for (const def of LEVELS) {
      const times = LevelLoader.load(def.id).rules.spawns.map((e) => e.atMs);
      const gaps = times.slice(1).map((t, i) => t - times[i]!);
      for (let i = 1; i < gaps.length; i++) expect(gaps[i]!).toBeLessThanOrEqual(gaps[i - 1]!);
      if (gaps.length > 2) expect(gaps[gaps.length - 1]!).toBeLessThan(gaps[0]!);
    }
  });
});
