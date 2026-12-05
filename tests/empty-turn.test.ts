import { expect, it } from 'vitest';
import balance from '../src/data/balance.json';
import { Grid } from '../src/game/Grid';
import { endTurn } from '../src/game/TurnManager';
import type { GameState } from '../src/game/types';

it('an empty turn moves mice and adds snow', () => {
  const grid = Grid.create(4, 1, (x) => ({ kind: x === 0 ? 'tree' : 'path', snowdrift: null }));
  const state: GameState = {
    levelId: 'test', turn: 1, snow: 1, hearts: balance.hearts, grid,
    units: [{ id: 'mouse', kind: 'mouse', pos: { x: 3, y: 0 }, hp: 1, stunned: 0 }],
    actionsUsedThisTurn: false, pushUsedThisTurn: false, score: 0, status: 'playing',
  };
  const result = endTurn(state, { snowmanDamage: balance.actions.placeSnowman.damage, hasPendingWaves: true });
  expect(result.state.snow).toBe(1 + balance.snow.perTurn);
  expect(result.state.units.find((unit) => unit.id === 'mouse')?.pos).toEqual({ x: 2, y: 0 });
  expect(result.state.turn).toBe(2);
});
