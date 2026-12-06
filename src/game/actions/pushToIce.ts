// Толкнуть соседнюю мышь на клетку дальше. Если там лёд, мышь оглушена. Бесплатно, но с перезарядкой.
import balance from '../../data/balance.json';
import type { GameEvent, GameState, Pos } from '../types';
import { dirBetween, isEnemy, manhattan } from '../units';
import { type ActionResult, fail, getNutcracker, isBlockedTile, pay, samePos, unavailableCode, unitAt } from './common';

const STUN_MS = balance.actions.pushToIce.stunMs;
const SLIDE_MS = 160;

export function pushToIce(state: GameState, mousePos: Pos): ActionResult {
  const code = unavailableCode(state, 'pushToIce');
  if (code) return fail(code);
  const nut = getNutcracker(state);
  if (!nut) return fail('noHero');
  if (manhattan(nut.pos, mousePos) !== 1) return fail('tooFar');
  const mouse = state.units.find((u) => isEnemy(u.kind) && samePos(u.pos, mousePos));
  if (!mouse) return fail('noMouse');

  const dir = dirBetween(nut.pos, mousePos);
  const to: Pos = { x: mouse.pos.x + dir.dx, y: mouse.pos.y + dir.dy };
  if (!state.grid.inBounds(to.x, to.y)) return fail('pushBlocked');
  const tile = state.grid.get(to.x, to.y);
  if (isBlockedTile(tile)) return fail('pushBlocked');
  if (unitAt(state.units, to)) return fail('pushBlocked');

  const from = { ...mouse.pos };
  mouse.pos = to;
  mouse.move = { from, elapsedMs: 0, totalMs: SLIDE_MS };
  mouse.breakLeftMs = null;
  mouse.dir = dir;
  nut.dir = dir;
  const events: GameEvent[] = [{ type: 'pushed', unitId: mouse.id, from, to: { ...to } }];
  if (tile.kind === 'ice') {
    mouse.stunned = STUN_MS;
    events.push({ type: 'stunned', unitId: mouse.id, ms: STUN_MS });
  }
  pay(state, 'pushToIce');
  return { ok: true, events };
}
