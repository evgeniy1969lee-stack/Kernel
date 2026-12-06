// Толкнуть соседнюю мышь на клетку дальше. Если там лёд, мышь оглушена. Бесплатно, но с перезарядкой.
import balance from '../../data/balance.json';
import type { GameEvent, GameState, Pos } from '../types';
import { dirBetween, isEnemy, manhattan } from '../units';
import { type ActionResult, fail, getNutcracker, isBlockedTile, pay, samePos, unavailableReason, unitAt } from './common';

const STUN_MS = balance.actions.pushToIce.stunMs;
const SLIDE_MS = 160;

export function pushToIce(state: GameState, mousePos: Pos): ActionResult {
  const reason = unavailableReason(state, 'pushToIce');
  if (reason) return fail(reason);
  const nut = getNutcracker(state);
  if (!nut) return fail('на поле нет Щелкунчика');
  if (manhattan(nut.pos, mousePos) !== 1) return fail('толкать можно только соседнюю мышь');
  const mouse = state.units.find((u) => isEnemy(u.kind) && samePos(u.pos, mousePos));
  if (!mouse) return fail('на этой клетке нет мыши');

  const dir = dirBetween(nut.pos, mousePos);
  const to: Pos = { x: mouse.pos.x + dir.dx, y: mouse.pos.y + dir.dy };
  if (!state.grid.inBounds(to.x, to.y)) return fail('мышь упрётся в край поля');
  const tile = state.grid.get(to.x, to.y);
  if (isBlockedTile(tile)) return fail('за мышью препятствие');
  if (unitAt(state.units, to)) return fail('за мышью другой юнит');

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
