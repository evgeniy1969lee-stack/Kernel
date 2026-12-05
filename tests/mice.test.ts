import { describe, it, expect } from 'vitest';
import { Grid } from '../src/game/Grid';
import type { GameState, Tile, Unit } from '../src/game/types';
import { moveMice } from '../src/game/mice/moveMice';

const pathTile: Tile = { kind: 'path', snowdrift: null };
const treeTile: Tile = { kind: 'tree', snowdrift: null };
const iceTile: Tile = { kind: 'ice', snowdrift: null };
const driftTile: Tile = { kind: 'snow', snowdrift: { meltTurnsLeft: null } };

function makeState(grid: Grid, units: Unit[], turn = 1): GameState {
  return {
    levelId: '1',
    turn,
    snow: 4,
    hearts: 4,
    units,
    grid,
    actionsUsedThisTurn: false,
    pushUsedThisTurn: false,
    score: 0,
    status: 'playing',
  };
}

describe('moveMice (D5)', () => {
  it('обычная мышь обходит сугроб по кратчайшему пути к ёлке', () => {
    // 3x3: ёлка в (0,1), сугроб в (1,1), мышь в (2,1) -> должна обойти сверху (2,0) или снизу (2,2)
    let grid = Grid.create(3, 3, () => pathTile);
    grid = grid.set(0, 1, treeTile).set(1, 1, driftTile);

    const state = makeState(grid, [
      { id: 'm1', kind: 'mouse', pos: { x: 2, y: 1 }, hp: 1, stunned: 0 },
    ]);

    const events = moveMice(state);

    expect(events).toEqual([]);
    expect(state.units[0]!.pos.x).toBe(2);
    expect([0, 2]).toContain(state.units[0]!.pos.y);
    // Сугроб не сломан, мышь обошла его
    expect(state.grid.get(1, 1).snowdrift).not.toBeNull();
  });

  it('ломает сугроб за 1 ход, если путь к ёлке полностью закрыт (правило от тупика)', () => {
    // Коридор 3x1: ёлка (0,0), сугроб (1,0), мышь (2,0)
    let grid = Grid.create(3, 1, () => pathTile);
    grid = grid.set(0, 0, treeTile).set(1, 0, driftTile);

    const state = makeState(grid, [
      { id: 'm1', kind: 'mouse', pos: { x: 2, y: 0 }, hp: 1, stunned: 0 },
    ]);

    const events = moveMice(state);

    expect(state.grid.get(1, 0).snowdrift).toBeNull();
    expect(events).toContainEqual({ type: 'melt', pos: { x: 1, y: 0 } });
    // Поломка тратит ход — мышь остаётся на месте
    expect(state.units[0]!.pos).toEqual({ x: 2, y: 0 });
  });

  it('оглушённая мышь пропускает ход и уменьшает stunned на 1', () => {
    let grid = Grid.create(3, 1, () => pathTile);
    grid = grid.set(0, 0, treeTile).set(2, 0, iceTile);

    const state = makeState(grid, [
      { id: 'm1', kind: 'mouse', pos: { x: 2, y: 0 }, hp: 1, stunned: 1 },
    ]);

    const events = moveMice(state);

    expect(events).toEqual([]);
    expect(state.units[0]!.pos).toEqual({ x: 2, y: 0 });
    expect(state.units[0]!.stunned).toBe(0);
  });

  it('мышь, шагнувшая на лёд, получает оглушение и пропускает следующий ход', () => {
    let grid = Grid.create(4, 1, () => pathTile);
    grid = grid.set(0, 0, treeTile).set(2, 0, iceTile);

    const state = makeState(grid, [
      { id: 'm1', kind: 'mouse', pos: { x: 3, y: 0 }, hp: 1, stunned: 0 },
    ]);

    // Ход 1: заходит на лёд и получает stunned = 1
    const events1 = moveMice(state);
    expect(state.units[0]!.pos).toEqual({ x: 2, y: 0 });
    expect(state.units[0]!.stunned).toBe(1);
    expect(events1).toContainEqual({ type: 'stunned', unitId: 'm1', turns: 1 });

    // Ход 2: пропускает шаг, stunned сбрасывается до 0
    const events2 = moveMice(state);
    expect(events2).toEqual([]);
    expect(state.units[0]!.pos).toEqual({ x: 2, y: 0 });
    expect(state.units[0]!.stunned).toBe(0);

    // Ход 3: выходит со льда к ёлке
    moveMice(state);
    expect(state.units[0]!.pos).toEqual({ x: 1, y: 0 });
  });

  it('мышь со свечой растапливает сугроб сразу при проходе и генерирует melt', () => {
    let grid = Grid.create(3, 1, () => pathTile);
    grid = grid.set(0, 0, treeTile).set(1, 0, driftTile);

    const state = makeState(grid, [
      { id: 'c1', kind: 'candleMouse', pos: { x: 2, y: 0 }, hp: 2, stunned: 0 },
    ]);

    const events = moveMice(state);

    expect(state.grid.get(1, 0).snowdrift).toBeNull();
    expect(state.units[0]!.pos).toEqual({ x: 1, y: 0 });
    expect(events).toContainEqual({ type: 'melt', pos: { x: 1, y: 0 } });
  });

  it('шахтёрская мышь делает 2 шага за ход и теряет второй шаг при попадании на лёд', () => {
    let grid = Grid.create(5, 1, () => pathTile);
    grid = grid.set(0, 0, treeTile);

    const state = makeState(grid, [
      { id: 'mn1', kind: 'minerMouse', pos: { x: 4, y: 0 }, hp: 2, stunned: 0 },
    ]);

    moveMice(state);
    expect(state.units[0]!.pos).toEqual({ x: 2, y: 0 });

    // Если на следующем шаге лёд (1,0), шахтёрская мышь останавливается и оглушается
    state.grid = state.grid.set(1, 0, iceTile);
    const events = moveMice(state);
    expect(state.units[0]!.pos).toEqual({ x: 1, y: 0 });
    expect(state.units[0]!.stunned).toBe(1);
    expect(events).toContainEqual({ type: 'stunned', unitId: 'mn1', turns: 1 });
  });

  it('мышь, дошедшая до ёлки, исчезает и отнимает 1 сердце', () => {
    let grid = Grid.create(2, 1, () => pathTile);
    grid = grid.set(0, 0, treeTile);

    const state = makeState(grid, [
      { id: 'm1', kind: 'mouse', pos: { x: 1, y: 0 }, hp: 1, stunned: 0 },
    ]);

    const events = moveMice(state);

    expect(state.units).toHaveLength(0);
    expect(state.hearts).toBe(3);
    expect(events).toContainEqual({ type: 'heartLost', remaining: 3 });
  });
});
