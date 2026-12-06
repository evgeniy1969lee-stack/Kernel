// Построить сугроб в радиусе range от Щелкунчика. Тает за meltMs только на тёплой клетке.
import balance from '../../data/balance.json';
import type { GameState, Pos } from '../types';
import { manhattan } from '../units';
import { type ActionResult, fail, getNutcracker, pay, unavailableReason, unitAt } from './common';

const CFG = balance.actions.buildSnowdrift;

/** Можно ли поставить сугроб/снеговика на клетку (форма поля, а не перезарядка). */
export function isBuildable(state: GameState, pos: Pos, range: number): string | null {
  const nut = getNutcracker(state);
  if (!nut) return 'на поле нет Щелкунчика';
  if (!state.grid.inBounds(pos.x, pos.y)) return 'клетка вне поля';
  const d = manhattan(nut.pos, pos);
  if (d < 1 || d > range) return 'слишком далеко';
  const tile = state.grid.get(pos.x, pos.y);
  if (tile.kind === 'tree' || tile.kind === 'rock' || tile.kind === 'nora') return 'здесь не построить';
  if (tile.snowdrift) return 'здесь уже сугроб';
  if (unitAt(state.units, pos)) return 'клетка занята';
  return null;
}

export function buildSnowdrift(state: GameState, pos: Pos): ActionResult {
  const reason = unavailableReason(state, 'buildSnowdrift');
  if (reason) return fail(reason);
  const bad = isBuildable(state, pos, CFG.range);
  if (bad) return fail(bad);
  const tile = state.grid.get(pos.x, pos.y);
  state.grid = state.grid.set(pos.x, pos.y, {
    ...tile,
    snowdrift: { meltMsLeft: tile.kind === 'warm' ? CFG.meltMs : null },
  });
  pay(state, 'buildSnowdrift');
  return { ok: true, events: [{ type: 'built', pos: { ...pos } }] };
}
