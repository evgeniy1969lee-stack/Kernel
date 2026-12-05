// Общие проверки и хелперы для четырёх действий (задача C3). Без Phaser.

import type { GameEvent, GameState, Pos, Tile, Unit, UnitKind } from '../types';

export type ActionResult =
  | { ok: true; state: GameState; events: GameEvent[] }
  | { ok: false; reason: string };

export const MOUSE_KINDS: ReadonlySet<UnitKind> = new Set<UnitKind>([
  'mouse',
  'candleMouse',
  'minerMouse',
  'mouseKing',
]);

export function fail(reason: string): ActionResult {
  return { ok: false, reason };
}

export function samePos(a: Pos, b: Pos): boolean {
  return a.x === b.x && a.y === b.y;
}

export function getNutcracker(state: GameState): Unit | undefined {
  return state.units.find((u) => u.kind === 'nutcracker');
}

export function unitAt(units: readonly Unit[], pos: Pos): Unit | undefined {
  return units.find((u) => samePos(u.pos, pos));
}

/** Клетка, через которую нельзя пройти: сугроб или ёлка. */
export function isBlockedTile(tile: Tile): boolean {
  return tile.snowdrift !== null || tile.kind === 'tree';
}

/** Уникальный id для нового юнита на этом ходу. */
export function nextId(state: GameState, prefix: string): string {
  let n = 0;
  while (state.units.some((u) => u.id === `${prefix}-${state.turn}-${n}`)) n++;
  return `${prefix}-${state.turn}-${n}`;
}

/** Проверки для платного действия: статус, одно действие за ход, хватает снега. */
export function checkPaid(state: GameState, cost: number): ActionResult | null {
  if (state.status !== 'playing') return fail('уровень уже завершён');
  if (state.actionsUsedThisTurn) return fail('в этом ходу уже было платное действие');
  if (state.snow < cost) return fail(`не хватает снега: нужно ${cost}, есть ${state.snow}`);
  return null;
}
