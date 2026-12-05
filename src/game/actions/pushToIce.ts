// Толкнуть на лёд (задача C3). Бесплатно, раз в ход. Не тратит платное действие.

import balance from '../../data/balance.json';
import type { GameEvent, GameState, Pos, Unit } from '../types';
import { MOUSE_KINDS, type ActionResult, fail, getNutcracker, isBlockedTile, samePos, unitAt } from './common';

const STUN_TURNS = balance.actions.pushToIce.stunTurns;

export function pushToIce(state: GameState, mousePos: Pos): ActionResult {
  if (state.status !== 'playing') return fail('уровень уже завершён');
  if (state.pushUsedThisTurn) return fail('толчок уже использован в этом ходу');

  const nut = getNutcracker(state);
  if (!nut) return fail('на поле нет Щелкунчика');

  // Толкать можно только соседнюю по прямой мышь.
  const dx = mousePos.x - nut.pos.x;
  const dy = mousePos.y - nut.pos.y;
  if (Math.abs(dx) + Math.abs(dy) !== 1) return fail('толкать можно только соседнюю мышь');

  const mouse = state.units.find((u) => MOUSE_KINDS.has(u.kind) && samePos(u.pos, mousePos));
  if (!mouse) return fail('на этой клетке нет мыши');

  const to: Pos = { x: mouse.pos.x + dx, y: mouse.pos.y + dy };
  if (!state.grid.inBounds(to.x, to.y)) return fail('мышь упрётся в край поля');
  const tile = state.grid.get(to.x, to.y);
  if (isBlockedTile(tile)) return fail('за мышью препятствие');
  if (unitAt(state.units, to)) return fail('за мышью другой юнит');

  const onIce = tile.kind === 'ice';
  const moved: Unit = { ...mouse, pos: to, stunned: onIce ? STUN_TURNS : mouse.stunned };
  const units = state.units.map((u) => (u.id === mouse.id ? moved : u));

  const events: GameEvent[] = onIce ? [{ type: 'stunned', unitId: mouse.id, turns: STUN_TURNS }] : [];

  return {
    ok: true,
    state: { ...state, units, pushUsedThisTurn: true },
    events,
  };
}
