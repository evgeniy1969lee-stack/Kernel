import type { Grid } from './Grid';
import type { GameState, Pos, Unit } from './types';

export type Facing = 'up' | 'down' | 'left' | 'right';

export interface NutcrackerInfo {
  unit: Unit;
  pos: Pos;
  facing: Facing;
}

const DEFAULT_FACING: Facing = 'right';

/** Ограничивает координаты границами сетки. */
export function clampToGrid(grid: Grid, pos: Pos): Pos {
  const x = Math.max(0, Math.min(grid.width - 1, Math.trunc(pos.x)));
  const y = Math.max(0, Math.min(grid.height - 1, Math.trunc(pos.y)));
  return { x, y };
}

/** Вычисляет направление взгляда Щелкунчика от `from` к `target`. */
export function directionToTarget(
  from: Pos,
  target: Pos,
  currentFacing: Facing = DEFAULT_FACING,
): Facing {
  const dx = target.x - from.x;
  const dy = target.y - from.y;
  if (dx === 0 && dy === 0) {
    return currentFacing;
  }
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx > 0 ? 'right' : 'left';
  }
  return dy > 0 ? 'down' : 'up';
}

/**
 * Возвращает юнит Щелкунчика из GameState: позицию (в пределах поля) и направление взгляда.
 * Если передан `target`, направление пересчитывается в сторону цели.
 */
export function nutcrackerOf(
  state: GameState,
  target?: Pos,
  currentFacing: Facing = DEFAULT_FACING,
): NutcrackerInfo | null {
  const unit = state.units.find((u) => u.kind === 'nutcracker');
  if (!unit) {
    return null;
  }

  const pos = state.grid.inBounds(unit.pos.x, unit.pos.y)
    ? { x: unit.pos.x, y: unit.pos.y }
    : clampToGrid(state.grid, unit.pos);

  const facing =
    target && state.grid.inBounds(target.x, target.y)
      ? directionToTarget(pos, target, currentFacing)
      : currentFacing;

  return {
    unit: { ...unit, pos },
    pos,
    facing,
  };
}

/** Возвращает новое направление взгляда Щелкунчика после выбора клетки цели. */
export function faceTarget(
  state: GameState,
  target: Pos,
  currentFacing: Facing = DEFAULT_FACING,
): Facing {
  const info = nutcrackerOf(state, target, currentFacing);
  return info ? info.facing : currentFacing;
}
