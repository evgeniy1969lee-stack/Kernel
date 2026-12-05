// Катить снежок (задача C3). Снежок катится по прямой, сбивает первую мышь на пути.

import balance from '../../data/balance.json';
import type { Dir } from '../Grid';
import type { GameEvent, GameState, Unit } from '../types';
import { MOUSE_KINDS, type ActionResult, checkPaid, fail, getNutcracker, samePos } from './common';

const COST = balance.actions.rollSnowball.cost;

export function rollSnowball(state: GameState, dir: Dir): ActionResult {
  const blocked = checkPaid(state, COST);
  if (blocked) return blocked;

  const nut = getNutcracker(state);
  if (!nut) return fail('на поле нет Щелкунчика');

  // line() останавливается перед сугробом или ёлкой, поэтому снежок не пролетает сквозь них.
  const path = state.grid.line(nut.pos, dir, state.grid.width + state.grid.height);

  const events: GameEvent[] = [];
  let units: Unit[] = state.units;

  for (const cell of path) {
    const target = units.find((u) => MOUSE_KINDS.has(u.kind) && samePos(u.pos, cell));
    if (!target) continue;

    // Король, оглушённый толчком, получает двойной урон.
    const damage = target.kind === 'mouseKing' && target.stunned > 0 ? 2 : 1;
    const hp = target.hp - damage;
    units =
      hp <= 0
        ? units.filter((u) => u.id !== target.id)
        : units.map((u) => (u.id === target.id ? { ...u, hp } : u));
    events.push({ type: 'hit', unitId: target.id, damage });
    break; // снежок останавливается на первой мыши
  }

  return {
    ok: true,
    state: { ...state, units, snow: state.snow - COST, actionsUsedThisTurn: true },
    events,
  };
}
