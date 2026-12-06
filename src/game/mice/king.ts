// Мышиный Король: стоит в норе, призывает мышь каждые summonEveryMs. Оглушён — не призывает.
import balance from '../../data/balance.json';
import { spawnUnit } from '../spawn';
import { randomInt } from '../rng';
import type { GameEvent, GameState, Unit } from '../types';
import { unitAt } from '../units';
import { findNoraPositions } from './pathfinding';

export function findMouseKing(state: GameState): Unit | null {
  return state.units.find((u) => u.kind === 'mouseKing' && u.hp > 0) ?? null;
}

export function stepKing(state: GameState, dtMs: number, events: GameEvent[]): void {
  const king = findMouseKing(state);
  if (!king) return;
  if (king.stunned > 0) {
    king.stunned = Math.max(0, king.stunned - dtMs);
    return; // таймер призыва стоит, пока Король оглушён
  }
  state.kingSummonMs -= dtMs;
  if (state.kingSummonMs > 0) return;
  const free = findNoraPositions(state.grid).filter((p) => !unitAt(state.units, p));
  if (free.length === 0) return; // повторим на следующем шаге
  const nora = free[randomInt(state, free.length)]!;
  const mouse = spawnUnit(state, 'mouse', balance.mice.normal.hp, nora, 'summon');
  if (!mouse) return;
  state.kingSummonMs += balance.king.summonEveryMs;
  events.push({ type: 'summon', unitId: mouse.id, pos: { ...nora } });
}
