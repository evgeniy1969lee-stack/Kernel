// Катить ком: летит по прямой, пока не попадёт в мышь или препятствие. Урон считает tick.
import balance from '../../data/balance.json';
import type { Dir } from '../Grid';
import { makeUnit } from '../units';
import type { GameState } from '../types';
import { type ActionResult, fail, getNutcracker, isBlockedTile, nextId, pay, unavailableReason, unitAt } from './common';

export function rollSnowball(state: GameState, dir?: Dir): ActionResult {
  const reason = unavailableReason(state, 'rollSnowball');
  if (reason) return fail(reason);
  const nut = getNutcracker(state);
  if (!nut) return fail('на поле нет Щелкунчика');
  const d = dir ?? nut.dir;
  if (d.dx === 0 && d.dy === 0) return fail('нет направления');
  const next = { x: nut.pos.x + d.dx, y: nut.pos.y + d.dy };
  if (!state.grid.inBounds(next.x, next.y) || isBlockedTile(state.grid.get(next.x, next.y))) {
    return fail('впереди препятствие');
  }
  if (unitAt(state.units, next)?.kind === 'snowman') return fail('впереди снеговик');
  nut.dir = d;
  const ball = makeUnit(nextId(state, 'snowball'), 'snowball', nut.pos, balance.actions.rollSnowball.damage);
  ball.dir = d;
  state.units.push(ball);
  pay(state, 'rollSnowball');
  return {
    ok: true,
    events: [{ type: 'snowballFired', unitId: ball.id, from: { ...nut.pos }, dir: d }],
  };
}
