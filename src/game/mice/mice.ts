// Движение мышей в реальном времени. Чистая логика, без Phaser.
// Мышь идёт по BFS к ёлке, путь пересчитывается перед каждым шагом (то есть при любом
// изменении препятствий). Тупик: ломает ближайший сугроб за breakDriftMs.

import balance from '../../data/balance.json';
import type { GameEvent, GameState, Unit, UnitKind } from '../types';
import { dirBetween, isMouseUnit, posKey, unitAt } from '../units';
import { findShortestPath, findTreePos } from './pathfinding';

export { isMouseUnit };

export function cellsPerSecond(kind: UnitKind): number {
  switch (kind) {
    case 'candleMouse':
      return balance.mice.candle.cellsPerSecond;
    case 'minerMouse':
      return balance.mice.miner.cellsPerSecond;
    default:
      return balance.mice.normal.cellsPerSecond;
  }
}

/** Клетки с неподвижными юнитами: снеговики и Король — их обходим, а не ждём. */
function staticBlocks(state: GameState): Set<string> {
  const keys = new Set<string>();
  for (const u of state.units) {
    if (u.kind === 'snowman' || u.kind === 'mouseKing') keys.add(posKey(u.pos));
  }
  return keys;
}

/** Начинает шаг или ломку сугроба. false — мышь стоит (ждёт, ломает, нет пути). */
function startStep(state: GameState, mouse: Unit, events: GameEvent[]): boolean {
  const tree = findTreePos(state.grid);
  if (!tree) return false;
  const candle = mouse.kind === 'candleMouse';
  const blockedKeys = staticBlocks(state);

  // Щелкунчик — подвижное препятствие: обходим его, если есть обход, иначе ждём, пока отойдёт.
  const hero = state.units.find((u) => u.kind === 'nutcracker');
  const aroundHero = new Set(blockedKeys);
  if (hero) aroundHero.add(posKey(hero.pos));
  let path =
    findShortestPath(state.grid, mouse.pos, tree, { passThroughSnowdrifts: candle, blockedKeys: aroundHero }) ??
    findShortestPath(state.grid, mouse.pos, tree, { passThroughSnowdrifts: candle, blockedKeys });
  if (!path && !candle) {
    // Тупик: идём к ближайшему сугробу на пути и ломаем его.
    const through = findShortestPath(state.grid, mouse.pos, tree, { passThroughSnowdrifts: true, blockedKeys });
    if (!through) return false;
    const idx = through.findIndex((p) => state.grid.get(p.x, p.y).snowdrift !== null);
    if (idx === 0) {
      mouse.dir = dirBetween(mouse.pos, through[0]!);
      mouse.breakLeftMs = balance.mice.breakDriftMs;
      events.push({ type: 'breakStart', unitId: mouse.id, pos: { ...through[0]! } });
      return false;
    }
    path = through;
  }
  if (!path || path.length === 0) return false;

  const next = path[0]!;
  const isTree = state.grid.get(next.x, next.y).kind === 'tree';
  if (!isTree && unitAt(state.units, next, mouse.id)) return false; // клетка занята: ждём

  const tile = state.grid.get(next.x, next.y);
  if (candle && tile.snowdrift) {
    state.grid = state.grid.set(next.x, next.y, { ...tile, snowdrift: null });
    events.push({ type: 'melt', pos: { ...next } });
  }
  mouse.dir = dirBetween(mouse.pos, next);
  mouse.move = {
    from: { ...mouse.pos },
    elapsedMs: 0,
    totalMs: Math.round(1000 / (cellsPerSecond(mouse.kind) * (state.mouseSpeedScale ?? 1))),
  };
  mouse.pos = { ...next };
  return true;
}

/** Мышь дошла до клетки: ёлка (сердце), лёд (оглушение). true — мышь больше не двигается. */
function arrive(state: GameState, mouse: Unit, events: GameEvent[]): boolean {
  const tile = state.grid.get(mouse.pos.x, mouse.pos.y);
  if (tile.kind === 'tree') {
    state.hearts = Math.max(0, state.hearts - 1);
    state.units = state.units.filter((u) => u.id !== mouse.id);
    events.push({ type: 'heartLost', remaining: state.hearts });
    return true;
  }
  if (tile.kind === 'ice') {
    mouse.stunned = balance.mice.iceStunMs;
    events.push({ type: 'stunned', unitId: mouse.id, ms: mouse.stunned });
    return true;
  }
  return false;
}

/** Один шаг времени для всех мышей. */
export function stepMice(state: GameState, dtMs: number, events: GameEvent[]): void {
  for (const mouse of [...state.units]) {
    if (!isMouseUnit(mouse.kind) || mouse.hp <= 0) continue;

    if (mouse.stunned > 0) {
      mouse.stunned = Math.max(0, mouse.stunned - dtMs);
      // Оглушённая мышь не идёт; шаг, прерванный толчком, считаем законченным.
      if (mouse.move) mouse.move.elapsedMs = Math.min(mouse.move.totalMs, mouse.move.elapsedMs + dtMs);
      if (mouse.move && mouse.move.elapsedMs >= mouse.move.totalMs) mouse.move = null;
      continue;
    }

    if (mouse.breakLeftMs !== null) {
      mouse.breakLeftMs -= dtMs;
      if (mouse.breakLeftMs <= 0) {
        mouse.breakLeftMs = null;
        const x = mouse.pos.x + mouse.dir.dx;
        const y = mouse.pos.y + mouse.dir.dy;
        if (state.grid.inBounds(x, y) && state.grid.get(x, y).snowdrift) {
          state.grid = state.grid.set(x, y, { ...state.grid.get(x, y), snowdrift: null });
          events.push({ type: 'melt', pos: { x, y } });
        }
      }
      continue;
    }

    let remaining = dtMs;
    for (let guard = 0; guard < 8; guard++) {
      if (mouse.move) {
        const need = mouse.move.totalMs - mouse.move.elapsedMs;
        if (remaining < need) {
          mouse.move.elapsedMs += remaining;
          break;
        }
        remaining -= need;
        mouse.move = null;
        if (arrive(state, mouse, events)) break;
      } else if (!startStep(state, mouse, events)) {
        break;
      }
    }
  }
}
