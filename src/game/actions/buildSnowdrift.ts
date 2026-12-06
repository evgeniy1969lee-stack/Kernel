// Построить сугроб в радиусе range от Щелкунчика. Тает за meltMs только на тёплой клетке.
import balance from '../../data/balance.json';
import type { GameState, Pos } from '../types';
import { manhattan } from '../units';
import { type ActionResult, type FailCode, fail, getNutcracker, pay, unavailableCode, unitAt } from './common';

const CFG = balance.actions.buildSnowdrift;

/** Можно ли поставить сугроб/снеговика на клетку (форма поля, а не перезарядка). */
export function isBuildable(state: GameState, pos: Pos, range: number): FailCode | null {
  const nut = getNutcracker(state);
  if (!nut) return 'noHero';
  if (!state.grid.inBounds(pos.x, pos.y)) return 'outOfField';
  const d = manhattan(nut.pos, pos);
  if (d < 1 || d > range) return 'tooFar';
  const tile = state.grid.get(pos.x, pos.y);
  if (tile.kind === 'tree' || tile.kind === 'rock' || tile.kind === 'nora') return 'blocked';
  if (tile.snowdrift) return 'blocked';
  if (unitAt(state.units, pos)) return 'occupied';
  return null;
}

export function buildSnowdrift(state: GameState, pos: Pos): ActionResult {
  const code = unavailableCode(state, 'buildSnowdrift');
  if (code) return fail(code);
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
