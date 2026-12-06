import { describe, expect, it } from 'vitest';
import balance from '../src/data/balance.json';
import { buildLevelState, getLevelDef, LEVELS, LevelLoader, validateLevel, type LevelDef } from '../src/game/LevelLoader';

function custom(over: Partial<LevelDef> = {}): LevelDef {
  return { ...structuredClone(getLevelDef(1)), ...over };
}

describe('levels.json', () => {
  it('пять уровней, лимиты времени 60/60/60/75/75 с', () => {
    expect(LEVELS.map((l) => l.id)).toEqual([1, 2, 3, 4, 5]);
    expect(LEVELS.map((l) => l.timeLimitSec)).toEqual([60, 60, 60, 75, 75]);
  });

  it('камни есть на уровнях 2–5 и нет на уровне 1', () => {
    const rocks = LEVELS.map((l) => l.tiles.filter((t) => t.kind === 'rock').length);
    expect(rocks[0]).toBe(0);
    for (const n of rocks.slice(1)) expect(n).toBeGreaterThan(0);
  });

  it('все уровни валидны, у каждого есть нора и ёлка; Король только на уровне 5', () => {
    for (const def of LEVELS) {
      expect(() => validateLevel(def)).not.toThrow();
      expect(def.king !== undefined).toBe(def.id === 5);
    }
  });

  it('стартовое состояние: сердца, снег, Щелкунчик, перезарядки готовы', () => {
    const s = LevelLoader.load(1);
    expect(s.hearts).toBe(balance.hearts);
    expect(s.snow).toBe(balance.snow.start);
    expect(s.units.find((u) => u.kind === 'nutcracker')!.pos).toEqual(getLevelDef(1).nutcracker);
    expect(Object.values(s.cooldowns).every((c) => c === 0)).toBe(true);
    expect(s.rules.timeLimitMs).toBe(60000);
    expect(s.rules.winOn).toBe('clear');
    expect(LevelLoader.load(5).rules.winOn).toBe('king');
  });

  it('валидация ловит неверные описания', () => {
    expect(() => buildLevelState(custom({ nutcracker: { x: 0, y: 1 } }))).toThrow(/ёлк|tree/);
    expect(() => buildLevelState(custom({ nutcracker: { x: 9, y: 9 } }))).toThrow(/вне поля/);
    expect(() => buildLevelState(custom({ tiles: [{ x: 0, y: 1, kind: 'tree' }] }))).toThrow(/нет норы/);
    expect(() => buildLevelState(custom({ king: { x: 1, y: 1 } }))).toThrow(/Король/);
    expect(() => getLevelDef(42)).toThrow(RangeError);
  });
});
