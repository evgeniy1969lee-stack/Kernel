import { describe, it, expect } from 'vitest';
import balance from '../src/data/balance.json';
import { Grid } from '../src/game/Grid';
import { LevelLoader, type LevelDef } from '../src/game/LevelLoader';
import { findSpawnCell, hasPendingWaves, NO_CARRY, spawnDueWaves } from '../src/game/waves';
import type { GameState, Tile } from '../src/game/types';

const plain: Tile = { kind: 'path', snowdrift: null };

function emptyState(turn: number): GameState {
  return {
    levelId: 't',
    turn,
    snow: 4,
    hearts: 4,
    units: [],
    grid: Grid.create(5, 3, () => plain),
    actionsUsedThisTurn: false,
    pushUsedThisTurn: false,
    score: 0,
    status: 'playing',
  };
}

const level: LevelDef = {
  id: 7,
  gridWidth: 5,
  gridHeight: 3,
  tiles: [],
  nutcracker: { x: 0, y: 0 },
  waves: [
    { turn: 1, type: 'mouse', spawn: { x: 4, y: 0 } },
    { turn: 1, type: 'candleMouse', spawn: { x: 2, y: 1 } },
    { turn: 3, type: 'minerMouse', spawn: { x: 4, y: 2 } },
  ],
  storyBefore: null,
  storyAfter: null,
};

describe('spawnDueWaves: первая волна уровня 1', () => {
  it('на ходу 1 добавляет юниты первой волны уровня 1', () => {
    const def = LevelLoader.def(1);
    const s = LevelLoader.load(1);
    const { state, carry } = spawnDueWaves(s, def, NO_CARRY);
    const mice = state.units.filter((u) => u.kind === 'mouse');
    expect(mice).toHaveLength(1);
    expect(mice[0]!.pos).toEqual({ x: 2, y: 1 });
    expect(mice[0]!.hp).toBe(balance.mice.normal.hp);
    expect(mice[0]!.id).toBe('mouse-1-1-0');
    expect(carry.waiting).toHaveLength(0);
  });

  it('не мутирует входной state', () => {
    const s = LevelLoader.load(1);
    const before = JSON.stringify(s.units);
    spawnDueWaves(s, LevelLoader.def(1), NO_CARRY);
    expect(JSON.stringify(s.units)).toBe(before);
  });

  it('волны другого хода не появляются', () => {
    const s = { ...emptyState(2) };
    expect(spawnDueWaves(s, level).state.units).toHaveLength(0);
  });
});

describe('spawnDueWaves: занятая клетка', () => {
  it('занятая клетка спавна сдвигает юнит на следующую свободную по строке', () => {
    // Спавн (2,1), там уже стоит юнит. Следующая по порядку: (3,1), затем (4,1).
    let s = emptyState(1);
    s = { ...s, units: [{ id: 'x', kind: 'mouse', pos: { x: 2, y: 1 }, hp: 1, stunned: 0 }] };
    const single: LevelDef = { ...level, waves: [{ turn: 1, type: 'candleMouse', spawn: { x: 2, y: 1 } }] };
    const { state } = spawnDueWaves(s, single);
    const added = state.units.find((u) => u.kind === 'candleMouse')!;
    expect(added.pos).toEqual({ x: 3, y: 1 });
  });

  it('сдвиг переходит с конца поля в начало (wrap)', () => {
    let s = emptyState(1);
    // Спавн в последней клетке (4,2), она занята. Свободна (0,0).
    s = { ...s, units: [{ id: 'x', kind: 'mouse', pos: { x: 4, y: 2 }, hp: 1, stunned: 0 }] };
    const single: LevelDef = { ...level, waves: [{ turn: 1, type: 'mouse', spawn: { x: 4, y: 2 } }] };
    // Поле 5×3: клетки 0..14. Спавн 14 занят, идём по кругу, пока не найдём 0 — (0,0).
    expect(findSpawnCell(s, { x: 4, y: 2 })).toEqual({ x: 0, y: 0 });
    expect(spawnDueWaves(s, single).state.units.find((u) => u.id.startsWith('mouse'))!.pos).toEqual({ x: 0, y: 0 });
  });

  it('клетка с сугробом пропускается', () => {
    let s = emptyState(1);
    s = {
      ...s,
      grid: s.grid.set(3, 0, { kind: 'path', snowdrift: { meltTurnsLeft: null } }),
    };
    expect(findSpawnCell(s, { x: 3, y: 0 })).toEqual({ x: 4, y: 0 });
  });

  it('если свободных клеток нет, волна откладывается на следующий ход', () => {
    // Всё поле занято ёлками: свободной клетки нет.
    const full = Grid.create(2, 1, () => ({ kind: 'tree', snowdrift: null }));
    const s: GameState = { ...emptyState(1), grid: full, units: [] };
    const tiny: LevelDef = { ...level, gridWidth: 2, gridHeight: 1, waves: [{ turn: 1, type: 'mouse', spawn: { x: 0, y: 0 } }] };
    const r = spawnDueWaves(s, tiny);
    expect(r.state.units).toHaveLength(0);
    expect(r.carry.waiting).toHaveLength(1);
    expect(hasPendingWaves(s, tiny, r.carry)).toBe(true);
  });
});

describe('hasPendingWaves', () => {
  it('true, пока есть волны с ходом больше текущего', () => {
    expect(hasPendingWaves(emptyState(1), level)).toBe(true);
    expect(hasPendingWaves(emptyState(2), level)).toBe(true);
  });

  it('false после последней волны', () => {
    expect(hasPendingWaves(emptyState(3), level)).toBe(false);
    expect(hasPendingWaves(emptyState(9), level)).toBe(false);
  });

  it('true, если есть отложенная волна', () => {
    const carry = { waiting: [{ index: 0, wave: level.waves[0]! }] };
    expect(hasPendingWaves(emptyState(9), level, carry)).toBe(true);
  });
});
