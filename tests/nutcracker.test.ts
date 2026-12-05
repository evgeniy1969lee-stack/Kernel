import { describe, it, expect } from 'vitest';
import { Grid } from '../src/game/Grid';
import {
  clampToGrid,
  directionToTarget,
  faceTarget,
  nutcrackerOf,
} from '../src/game/Nutcracker';
import type { GameState, Tile, Unit } from '../src/game/types';

const plain: Tile = { kind: 'path', snowdrift: null };

function makeState(units: Unit[], width = 6, height = 6): GameState {
  return {
    levelId: '2',
    turn: 1,
    snow: 4,
    hearts: 4,
    units,
    grid: Grid.create(width, height, () => plain),
    actionsUsedThisTurn: false,
    pushUsedThisTurn: false,
    score: 0,
    status: 'playing',
  };
}

describe('Nutcracker logic (D7)', () => {
  it('nutcrackerOf возвращает корректный юнит Щелкунчика из GameState', () => {
    const state = makeState([
      { id: 'm1', kind: 'mouse', pos: { x: 4, y: 2 }, hp: 1, stunned: 0 },
      { id: 'hero', kind: 'nutcracker', pos: { x: 1, y: 2 }, hp: 4, stunned: 0 },
    ]);

    const info = nutcrackerOf(state);

    expect(info).not.toBeNull();
    expect(info!.unit.id).toBe('hero');
    expect(info!.unit.kind).toBe('nutcracker');
    expect(info!.pos).toEqual({ x: 1, y: 2 });
    expect(info!.facing).toBe('right');
  });

  it('nutcrackerOf возвращает null, если Щелкунчика нет в units', () => {
    const state = makeState([
      { id: 'm1', kind: 'mouse', pos: { x: 4, y: 2 }, hp: 1, stunned: 0 },
    ]);

    expect(nutcrackerOf(state)).toBeNull();
  });

  it('позиция не выходит за границы поля (clampToGrid и nutcrackerOf)', () => {
    const grid = Grid.create(4, 4, () => plain);
    expect(clampToGrid(grid, { x: -3, y: 10 })).toEqual({ x: 0, y: 3 });
    expect(clampToGrid(grid, { x: 5, y: -1 })).toEqual({ x: 3, y: 0 });

    const state = makeState(
      [{ id: 'hero', kind: 'nutcracker', pos: { x: 9, y: -2 }, hp: 4, stunned: 0 }],
      4,
      4,
    );

    const info = nutcrackerOf(state);
    expect(info!.pos).toEqual({ x: 3, y: 0 });
    expect(state.grid.inBounds(info!.pos.x, info!.pos.y)).toBe(true);
  });

  it('направление взгляда меняется после выбора цели по всем 4 сторонам', () => {
    const state = makeState([
      { id: 'hero', kind: 'nutcracker', pos: { x: 2, y: 2 }, hp: 4, stunned: 0 },
    ]);

    expect(faceTarget(state, { x: 4, y: 2 })).toBe('right');
    expect(faceTarget(state, { x: 0, y: 2 })).toBe('left');
    expect(faceTarget(state, { x: 2, y: 0 })).toBe('up');
    expect(faceTarget(state, { x: 2, y: 5 })).toBe('down');
    // Та же клетка сохраняет текущее направление
    expect(directionToTarget({ x: 2, y: 2 }, { x: 2, y: 2 }, 'left')).toBe('left');
    // Цель вне поля не меняет текущее направление
    expect(faceTarget(state, { x: 99, y: 2 }, 'up')).toBe('up');
  });
});
