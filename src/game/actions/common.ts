// Общие проверки и хелперы действий. Без Phaser.
// Действия МЕНЯЮТ переданный state (tick тоже мутирует): вызывать на «живом» состоянии.
import balance from '../../data/balance.json';
import type { ActionKind, GameEvent, GameState, Unit } from '../types';
import { isBlockedTile, samePos, unitAt } from '../units';

export { isBlockedTile, samePos, unitAt };

export type ActionResult = { ok: true; events: GameEvent[] } | { ok: false; reason: string };

export function fail(reason: string): ActionResult {
  return { ok: false, reason };
}

export function getNutcracker(state: GameState): Unit | undefined {
  return state.units.find((u) => u.kind === 'nutcracker');
}

export function nextId(state: GameState, prefix: string): string {
  return `${prefix}-${state.nextUnitId++}`;
}

/** Стоимость снега действия. */
export function costOf(kind: ActionKind): number {
  return balance.actions[kind].cost;
}

/** Причина, по которой действие недоступно сейчас, или null, если готово. */
export function unavailableReason(state: GameState, kind: ActionKind): string | null {
  if (state.status !== 'playing') return 'уровень уже завершён';
  if (state.cooldowns[kind] > 0) return 'перезарядка';
  if (state.snow < costOf(kind)) return `не хватает снега: нужно ${costOf(kind)}, есть ${state.snow}`;
  if (kind === 'placeSnowman' && state.snowmenPlaced >= balance.actions.placeSnowman.maxPerLevel) {
    return `лимит снеговиков на уровень: ${balance.actions.placeSnowman.maxPerLevel}`;
  }
  return null;
}

/** Списывает снег и запускает перезарядку. */
export function pay(state: GameState, kind: ActionKind): void {
  state.snow -= costOf(kind);
  state.cooldowns[kind] = balance.actions[kind].cooldownMs;
}

/** Множитель урона по Королю: оглушён — вдвое. */
export function damageMultiplier(unit: Unit): number {
  return unit.kind === 'mouseKing' && unit.stunned > 0 && balance.king.doubleDamageWhenStunned ? 2 : 1;
}

/** Наносит урон, убирает убитого, добавляет события. Возвращает фактический урон. */
export function damageUnit(state: GameState, target: Unit, base: number, events: GameEvent[]): number {
  const damage = base * damageMultiplier(target);
  target.hp -= damage;
  const killed = target.hp <= 0;
  events.push({ type: 'hit', unitId: target.id, kind: target.kind, damage, killed, pos: { ...target.pos } });
  if (killed) {
    state.units = state.units.filter((u) => u.id !== target.id);
    if (target.kind === 'mouseKing') events.push({ type: 'kingDown' });
  }
  return damage;
}
