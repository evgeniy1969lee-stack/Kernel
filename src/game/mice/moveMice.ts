import balance from '../../data/balance.json';
import type { GameEvent, GameState, Pos, Unit, UnitKind } from '../types';
import { findShortestPath, findTreePos, samePos } from './pathfinding';

export interface StepResult {
  state: GameState;
  events: GameEvent[];
}

const MOUSE_KINDS: ReadonlySet<UnitKind> = new Set<UnitKind>([
  'mouse',
  'candleMouse',
  'minerMouse',
]);

export function isMouseUnit(kind: UnitKind): boolean {
  return MOUSE_KINDS.has(kind);
}

function getStepsPerTurn(kind: UnitKind): number {
  switch (kind) {
    case 'candleMouse':
      return balance.mice.candle.stepsPerTurn;
    case 'minerMouse':
      return balance.mice.miner.stepsPerTurn;
    case 'mouse':
    default:
      return balance.mice.normal.stepsPerTurn;
  }
}

/**
 * Чистая (иммутабельная) версия шага всех мышей на поле.
 * Возвращает новое состояние и список событий хода.
 */
export function stepMice(state: GameState): StepResult {
  const events: GameEvent[] = [];
  let grid = state.grid;
  let hearts = state.hearts;
  const treePos = findTreePos(grid);

  const nextUnits: Unit[] = [];

  for (const rawUnit of state.units) {
    if (!isMouseUnit(rawUnit.kind) || rawUnit.hp <= 0) {
      nextUnits.push({ ...rawUnit, pos: { ...rawUnit.pos } });
      continue;
    }

    const unit: Unit = { ...rawUnit, pos: { ...rawUnit.pos } };

    // Оглушённая мышь пропускает ход, счётчик оглушения уменьшается на 1
    if (unit.stunned > 0) {
      unit.stunned -= 1;
      nextUnits.push(unit);
      continue;
    }

    if (!treePos) {
      nextUnits.push(unit);
      continue;
    }

    const steps = getStepsPerTurn(unit.kind);
    let reachedTree = false;

    for (let step = 0; step < steps; step++) {
      if (unit.stunned > 0) break;

      const isCandle = unit.kind === 'candleMouse';
      let nextPos: Pos | null = null;

      if (isCandle) {
        // Мышь со свечой идёт напрямую, растапливая сугробы на пути
        const path = findShortestPath(grid, unit.pos, treePos, {
          passThroughSnowdrifts: true,
        });
        nextPos = path && path.length > 0 ? path[0]! : null;
      } else {
        // Обычная и шахтёрская мыши сначала ищут путь в обход сугробов
        const clearPath = findShortestPath(grid, unit.pos, treePos, {
          passThroughSnowdrifts: false,
        });
        if (clearPath && clearPath.length > 0) {
          nextPos = clearPath[0]!;
        } else {
          // Правило от тупика: если путь полностью перекрыт сугробами,
          // идём к ближайшему сугробу на пути к ёлке и ломаем его за 1 ход
          const blockedPath = findShortestPath(grid, unit.pos, treePos, {
            passThroughSnowdrifts: true,
          });
          if (blockedPath && blockedPath.length > 0) {
            const candidate = blockedPath[0]!;
            const candidateTile = grid.get(candidate.x, candidate.y);
            if (candidateTile.snowdrift !== null) {
              grid = grid.set(candidate.x, candidate.y, {
                ...candidateTile,
                snowdrift: null,
              });
              events.push({ type: 'melt', pos: { ...candidate } });
              // Поломка сугроба тратит ход мыши
              break;
            }
            nextPos = candidate;
          }
        }
      }

      if (!nextPos) break;

      const targetTile = grid.get(nextPos.x, nextPos.y);

      // Мышь со свечой растапливает сугроб при входе на клетку
      if (isCandle && targetTile.snowdrift !== null) {
        grid = grid.set(nextPos.x, nextPos.y, {
          ...targetTile,
          snowdrift: null,
        });
        events.push({ type: 'melt', pos: { ...nextPos } });
      }

      unit.pos = { ...nextPos };

      // Мышь дошла до ёлки: исчезает, ёлка теряет сердце
      if (samePos(unit.pos, treePos)) {
        hearts = Math.max(0, hearts - 1);
        events.push({ type: 'heartLost', remaining: hearts });
        reachedTree = true;
        break;
      }

      // Мышь, попавшая на лёд, получает оглушение и прекращает движение в этом ходу
      if (grid.get(unit.pos.x, unit.pos.y).kind === 'ice') {
        const stunTurns = balance.actions.pushToIce.stunTurns;
        unit.stunned = stunTurns;
        events.push({ type: 'stunned', unitId: unit.id, turns: stunTurns });
        break;
      }
    }

    if (!reachedTree) {
      nextUnits.push(unit);
    }
  }

  return {
    state: {
      ...state,
      grid,
      hearts,
      units: nextUnits,
    },
    events,
  };
}

/**
 * Экспорт для TurnManager (C4): выполняет шаг мышей, обновляет поля state
 * (с неизменяемым новым Grid и новым массивом units) и возвращает события хода.
 */
export function moveMice(state: GameState): GameEvent[] {
  const result = stepMice(state);
  state.grid = result.state.grid;
  state.hearts = result.state.hearts;
  state.units = result.state.units;
  return result.events;
}
