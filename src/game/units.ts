// Общие хелперы юнитов. Без Phaser.
import type { Dir } from './Grid';
import type { Pos, Tile, Unit, UnitKind } from './types';

export const MOUSE_KINDS: ReadonlySet<UnitKind> = new Set<UnitKind>(['mouse', 'candleMouse', 'minerMouse']);

/** Обычные мыши (без Короля). */
export function isMouseUnit(kind: UnitKind): boolean {
  return MOUSE_KINDS.has(kind);
}

/** Мыши и Король: всё, что бьют снежки и снеговики. */
export function isEnemy(kind: UnitKind): boolean {
  return MOUSE_KINDS.has(kind) || kind === 'mouseKing';
}

export function makeUnit(id: string, kind: UnitKind, pos: Pos, hp: number): Unit {
  return {
    id,
    kind,
    pos: { x: pos.x, y: pos.y },
    hp,
    stunned: 0,
    dir: { dx: 1, dy: 0 },
    move: null,
    breakLeftMs: null,
    timerMs: 0,
  };
}

export function samePos(a: Pos, b: Pos): boolean {
  return a.x === b.x && a.y === b.y;
}

export function posKey(p: Pos): string {
  return `${p.x},${p.y}`;
}

export function manhattan(a: Pos, b: Pos): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

export function dirBetween(from: Pos, to: Pos): Dir {
  return {
    dx: (Math.sign(to.x - from.x) || 0) as Dir['dx'],
    dy: (Math.sign(to.y - from.y) || 0) as Dir['dy'],
  };
}

/** Юнит, занимающий клетку. Летящий ком клетку не занимает. */
export function unitAt(units: readonly Unit[], pos: Pos, ignoreId?: string): Unit | undefined {
  return units.find((u) => u.kind !== 'snowball' && u.id !== ignoreId && samePos(u.pos, pos));
}

/** Клетка, через которую нельзя пройти: сугроб, ёлка или камень. */
export function isBlockedTile(tile: Tile): boolean {
  return tile.snowdrift !== null || tile.kind === 'tree' || tile.kind === 'rock';
}
