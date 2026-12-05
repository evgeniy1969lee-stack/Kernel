import { describe, it, expect } from 'vitest';
import { Grid } from '../src/game/Grid';
import type { GameState, Tile, Unit } from '../src/game/types';
import { getKingDamageMultiplier, kingTurn } from '../src/game/mice/kingTurn';

const pathTile: Tile = { kind: 'path', snowdrift: null };
const noraTile: Tile = { kind: 'nora', snowdrift: null };

function makeKingState(turn: number, kingStunned = 0): GameState {
  let grid = Grid.create(5, 5, () => pathTile);
  grid = grid.set(4, 1, noraTile).set(4, 3, noraTile);

  const king: Unit = {
    id: 'king',
    kind: 'mouseKing',
    pos: { x: 4, y: 2 },
    hp: 5,
    stunned: kingStunned,
  };

  return {
    levelId: '5',
    turn,
    snow: 4,
    hearts: 4,
    units: [king],
    grid,
    actionsUsedThisTurn: false,
    pushUsedThisTurn: false,
    score: 0,
    status: 'playing',
  };
}

describe('kingTurn (D5)', () => {
  it('Король призывает мышь каждые 2 хода, не чаще', () => {
    const state = makeKingState(1);

    // Ход 1 — без призыва
    expect(kingTurn(state)).toEqual([]);
    expect(state.units).toHaveLength(1);

    // Ход 2 — призывает мышь из норы
    state.turn = 2;
    const events2 = kingTurn(state);
    expect(events2).toHaveLength(1);
    expect(events2[0]!.type).toBe('summon');
    expect(state.units).toHaveLength(2);
    expect(state.units[1]!.kind).toBe('mouse');
    expect(state.units[1]!.pos).toEqual({ x: 4, y: 1 });

    // Ход 3 — без призыва
    state.turn = 3;
    expect(kingTurn(state)).toEqual([]);
    expect(state.units).toHaveLength(2);

    // Ход 4 — снова призывает (в свободную нору (4,3))
    state.turn = 4;
    const events4 = kingTurn(state);
    expect(events4).toHaveLength(1);
    expect(events4[0]!.type).toBe('summon');
    expect(state.units).toHaveLength(3);
    expect(state.units[2]!.pos).toEqual({ x: 4, y: 3 });
  });

  it('оглушённый Король не призывает мышей даже в чётный ход', () => {
    const state = makeKingState(2, 1);

    const events = kingTurn(state);

    expect(events).toEqual([]);
    expect(state.units).toHaveLength(1);
    expect(state.units[0]!.stunned).toBe(0);
  });

  it('оглушённый Король получает двойной множитель урона', () => {
    const normalKing = makeKingState(2, 0).units[0]!;
    const stunnedKing = makeKingState(2, 1).units[0]!;

    expect(getKingDamageMultiplier(normalKing)).toBe(1);
    expect(getKingDamageMultiplier(stunnedKing)).toBe(2);
  });
});
