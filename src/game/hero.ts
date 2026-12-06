// Движение Щелкунчика (управляет игрок): удержание направления и тап по клетке. Без Phaser.
import balance from '../data/balance.json';
import type { Dir } from './Grid';
import { findShortestPath } from './mice/pathfinding';
import type { GameState, Pos, Unit } from './types';
import { dirBetween, isBlockedTile, posKey, samePos, unitAt } from './units';

export const HERO_STEP_MS = Math.round(1000 / balance.hero.cellsPerSecond);

export function getHero(state: GameState): Unit | undefined {
  return state.units.find((u) => u.kind === 'nutcracker');
}

/**
 * Один шаг (WASD): ставит направление в очередь и поворачивает Щелкунчика.
 * Удержание клавиши повторяет вызов каждые HERO_REPEAT_MS. Отменяет путь по тапу.
 */
export function nudgeHero(state: GameState, dir: Dir): void {
  state.hero.queued = dir;
  state.hero.target = null;
  const hero = getHero(state);
  if (hero) hero.dir = dir;
}

/** Период повтора шага при удержании WASD, мс. */
export const HERO_REPEAT_MS = 250;

/** Тап по клетке: идти к ней. null — остановиться. */
export function setHeroTarget(state: GameState, target: Pos | null): void {
  state.hero.target = target ? { ...target } : null;
  if (target) state.hero.queued = null;
}

/** Может ли Щелкунчик войти в клетку: не занята, не снеговик, не камень, не сугроб, не ёлка. */
export function heroCanEnter(state: GameState, pos: Pos): boolean {
  if (!state.grid.inBounds(pos.x, pos.y)) return false;
  if (isBlockedTile(state.grid.get(pos.x, pos.y))) return false;
  return !unitAt(state.units, pos, 'nutcracker');
}

function startStep(state: GameState, hero: Unit): boolean {
  let next: Pos | null = null;
  const { queued, target } = state.hero;
  if (queued) {
    state.hero.queued = null; // одно нажатие — один шаг
    hero.dir = queued;
    next = { x: hero.pos.x + queued.dx, y: hero.pos.y + queued.dy };
  } else if (target) {
    if (samePos(target, hero.pos)) {
      state.hero.target = null;
      return false;
    }
    const blockedKeys = new Set(state.units.filter((u) => u.id !== hero.id && u.kind !== 'snowball').map((u) => posKey(u.pos)));
    blockedKeys.delete(posKey(target)); // цель-мышь: подойдём вплотную, шаг внутрь блокирует heroCanEnter
    const path = findShortestPath(state.grid, hero.pos, target, { blockedKeys });
    if (!path || path.length === 0) {
      state.hero.target = null;
      return false;
    }
    next = path[0]!;
    hero.dir = dirBetween(hero.pos, next);
  }
  if (!next) return false;
  if (!heroCanEnter(state, next)) {
    if (target && !queued) state.hero.target = null; // упёрлись: цель достигнута «вплотную»
    return false;
  }
  hero.move = { from: { ...hero.pos }, elapsedMs: 0, totalMs: HERO_STEP_MS };
  hero.pos = next;
  return true;
}

/** Один шаг времени для Щелкунчика. Остаток времени переходит в следующую клетку (плавно). */
export function stepHero(state: GameState, dtMs: number): void {
  const hero = getHero(state);
  if (!hero) return;
  let remaining = dtMs;
  for (let guard = 0; guard < 8; guard++) {
    if (hero.move) {
      const need = hero.move.totalMs - hero.move.elapsedMs;
      if (remaining < need) {
        hero.move.elapsedMs += remaining;
        return;
      }
      remaining -= need;
      hero.move = null;
      if (state.hero.target && samePos(state.hero.target, hero.pos)) state.hero.target = null;
    } else if (!startStep(state, hero)) {
      return;
    }
  }
}
