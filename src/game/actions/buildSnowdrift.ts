// Построить сугроб (задача C3). Блокирует пустую клетку, на тёплой тает за 2 хода.

import balance from '../../data/balance.json';
import type { GameState, Pos } from '../types';
import { type ActionResult, checkPaid, fail, unitAt } from './common';

const COST = balance.actions.buildSnowdrift.cost;
const MELT_TURNS = balance.actions.buildSnowdrift.meltTurns;

export function buildSnowdrift(state: GameState, pos: Pos): ActionResult {
  const blocked = checkPaid(state, COST);
  if (blocked) return blocked;

  if (!state.grid.inBounds(pos.x, pos.y)) return fail('клетка вне поля');
  const tile = state.grid.get(pos.x, pos.y);
  if (tile.kind === 'tree') return fail('на ёлку сугроб не ставится');
  if (tile.kind === 'nora') return fail('в нору сугроб не ставится');
  if (tile.snowdrift) return fail('здесь уже есть сугроб');
  if (unitAt(state.units, pos)) return fail('клетка занята');

  const meltTurnsLeft = tile.kind === 'warm' ? MELT_TURNS : null;
  const grid = state.grid.set(pos.x, pos.y, { ...tile, snowdrift: { meltTurnsLeft } });

  return {
    ok: true,
    state: { ...state, grid, snow: state.snow - COST, actionsUsedThisTurn: true },
    events: [],
  };
}
