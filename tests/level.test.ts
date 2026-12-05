import { describe, it, expect } from 'vitest';
import { LEVELS, LevelLoader, buildLevelState, validateLevel, type LevelDef } from '../src/game/LevelLoader';
import balance from '../src/data/balance.json';

function custom(overrides: Partial<LevelDef> = {}): LevelDef {
  return {
    id: 99,
    gridWidth: 4,
    gridHeight: 4,
    tiles: [{ x: 0, y: 0, kind: 'tree' }],
    nutcracker: { x: 1, y: 1 },
    waves: [],
    storyBefore: null,
    storyAfter: null,
    ...overrides,
  };
}

describe('LevelLoader: все уровни из levels.json', () => {
  it('в файле 5 уровней с id 1..5', () => {
    expect(LEVELS.map((l) => l.id)).toEqual([1, 2, 3, 4, 5]);
  });

  it.each([1, 2, 3, 4, 5])('уровень %i загружается без ошибок', (id) => {
    expect(() => LevelLoader.load(id)).not.toThrow();
  });

  it.each(LEVELS.map((l) => [l.id]))('уровень %i: клетки, спавны и Щелкунчик внутри поля', (id) => {
    const def = LevelLoader.def(id);
    const s = LevelLoader.load(id);
    for (const t of def.tiles) expect(s.grid.inBounds(t.x, t.y)).toBe(true);
    for (const w of def.waves) expect(s.grid.inBounds(w.spawn.x, w.spawn.y)).toBe(true);
    expect(s.grid.inBounds(def.nutcracker.x, def.nutcracker.y)).toBe(true);
  });

  it.each(LEVELS.map((l) => [l.id]))('уровень %i: Щелкунчик не на ёлке и не в норе', (id) => {
    const s = LevelLoader.load(id);
    const nut = s.units.find((u) => u.kind === 'nutcracker')!;
    const kind = s.grid.get(nut.pos.x, nut.pos.y).kind;
    expect(kind).not.toBe('tree');
    expect(kind).not.toBe('nora');
  });

  it('уровень 5 при загрузке содержит только Щелкунчика: король приходит волной на ходу 1', () => {
    const s = LevelLoader.load(5);
    expect(s.units).toHaveLength(1);
    expect(s.units[0]!.kind).toBe('nutcracker');
    expect(LevelLoader.def(5).waves.some((w) => w.type === 'mouseKing' && w.turn === 1)).toBe(true);
  });

  it('стартовые значения из balance.json', () => {
    const s = LevelLoader.load(1);
    expect(s.turn).toBe(1);
    expect(s.snow).toBe(balance.snow.start);
    expect(s.hearts).toBe(balance.hearts);
    expect(s.status).toBe('playing');
    expect(s.actionsUsedThisTurn).toBe(false);
    expect(s.pushUsedThisTurn).toBe(false);
    expect(s.score).toBe(0);
  });

  it('волны не добавляются в units при загрузке', () => {
    expect(LevelLoader.load(2).units).toHaveLength(1);
  });

  it('уровень 3 содержит minHeartsToWin: 2', () => {
    expect(LevelLoader.def(3).minHeartsToWin).toBe(2);
  });
});

describe('LevelLoader: проверка описания уровня', () => {
  it('клетка вне поля → понятная ошибка с id уровня', () => {
    const bad = custom({ tiles: [{ x: 4, y: 0, kind: 'ice' }] });
    expect(() => buildLevelState(bad)).toThrow(/Уровень 99: клетка \(4, 0\) вне поля 4×4/);
  });

  it('спавн волны вне поля → ошибка', () => {
    const bad = custom({ waves: [{ turn: 1, type: 'mouse', spawn: { x: 0, y: 9 } }] });
    expect(() => validateLevel(bad)).toThrow(/Уровень 99: спавн волны/);
  });

  it('Щелкунчик на ёлке → ошибка', () => {
    const bad = custom({ nutcracker: { x: 0, y: 0 } });
    expect(() => validateLevel(bad)).toThrow(/Щелкунчик стоит на клетке «tree»/);
  });

  it('Щелкунчик в норе → ошибка', () => {
    const bad = custom({ tiles: [{ x: 1, y: 1, kind: 'nora' }] });
    expect(() => validateLevel(bad)).toThrow(/Щелкунчик стоит на клетке «nora»/);
  });

  it('неизвестный вид клетки → ошибка', () => {
    const bad = custom({ tiles: [{ x: 2, y: 2, kind: 'lava' as never }] });
    expect(() => validateLevel(bad)).toThrow(/неизвестный вид клетки «lava»/);
  });

  it('неизвестный id уровня → ошибка', () => {
    expect(() => LevelLoader.load(42)).toThrow(/Уровень 42 не найден/);
  });
});
