// Общие проверки и хелперы действий. Без Phaser.
// Действия МЕНЯЮТ переданный state (tick тоже мутирует): вызывать на «живом» состоянии.
import balance from '../../data/balance.json';
import type { ActionKind, GameEvent, GameState, Unit } from '../types';
import { isBlockedTile, samePos, unitAt } from '../units';

export { isBlockedTile, samePos, unitAt };

/** Код причины отказа: UI показывает короткий текст по коду (i18n `reason.<код>`). */
export type FailCode =
  | 'finished'
  | 'cooldown'
  | 'noSnow'
  | 'limit'
  | 'outOfField'
  | 'blocked'
  | 'occupied'
  | 'tooFar'
  | 'noMouse'
  | 'noDirection'
  | 'pushBlocked'
  | 'noHero';

export type ActionResult = { ok: true; events: GameEvent[] } | { ok: false; code: FailCode; reason: string };

export function fail(code: FailCode, reason: string = code): ActionResult {
  return { ok: false, code, reason };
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

/** Код, по которому действие недоступно сейчас, или null, если готово. */
export function unavailableCode(state: GameState, kind: ActionKind): FailCode | null {
  if (state.status !== 'playing') return 'finished';
  if (state.cooldowns[kind] > 0) return 'cooldown';
  if (state.snow < costOf(kind)) return 'noSnow';
  if (kind === 'placeSnowman' && state.snowmenPlaced >= balance.actions.placeSnowman.maxPerLevel) return 'limit';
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
