// Катить ком: летит по прямой, пока не попадёт в мышь или препятствие. Урон считает tick.
import balance from '../../data/balance.json';
import type { Dir } from '../Grid';
import { makeUnit } from '../units';
import type { GameState } from '../types';
import { type ActionResult, fail, getNutcracker, isBlockedTile, nextId, pay, unavailableCode, unitAt } from './common';

export function rollSnowball(state: GameState, dir?: Dir): ActionResult {
  const code = unavailableCode(state, 'rollSnowball');
  if (code) return fail(code);
  const nut = getNutcracker(state);
  if (!nut) return fail('noHero');
  const d = dir ?? nut.dir;
  if (d.dx === 0 && d.dy === 0) return fail('noDirection');
  const next = { x: nut.pos.x + d.dx, y: nut.pos.y + d.dy };
  if (!state.grid.inBounds(next.x, next.y) || isBlockedTile(state.grid.get(next.x, next.y))) {
    return fail('blocked');
  }
  if (unitAt(state.units, next)?.kind === 'snowman') return fail('blocked');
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
