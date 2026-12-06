import type { Grid } from '../Grid';
import type { Pos, Tile } from '../types';

export interface PathOptions {
  /** Разрешать ли проходить сквозь сугробы (например, для мыши со свечой или fallback при тупике). */
  passThroughSnowdrifts?: boolean;
  /** Дополнительные заблокированные клетки (формат "x,y"). */
  blockedKeys?: ReadonlySet<string>;
}

export function posKey(pos: Pos): string {
  return `${pos.x},${pos.y}`;
}

export function samePos(a: Pos, b: Pos): boolean {
  return a.x === b.x && a.y === b.y;
}

export function findTreePos(grid: Grid): Pos | null {
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      if (grid.get(x, y).kind === 'tree') {
        return { x, y };
      }
    }
  }
  return null;
}

export function findNoraPositions(grid: Grid): Pos[] {
  const result: Pos[] = [];
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      if (grid.get(x, y).kind === 'nora') {
        result.push({ x, y });
      }
    }
  }
  return result;
}

function isTileWalkable(tile: Tile, passThroughSnowdrifts: boolean): boolean {
  // Ёлка здесь не проходная: цель пути проверяется отдельно и пропускает эту проверку.
  if (tile.kind === 'rock' || tile.kind === 'tree') return false;
  if (!passThroughSnowdrifts && tile.snowdrift !== null) return false;
  return true;
}

/**
 * Поиск кратчайшего пути по сетке (BFS) от `from` до `target`.
 * Возвращает массив шагов `[step1, ..., target]` (без `from`) или `null`, если путь не найден.
 */
export function findShortestPath(
  grid: Grid,
  from: Pos,
  target: Pos,
  options: PathOptions = {},
): Pos[] | null {
  if (!grid.inBounds(from.x, from.y) || !grid.inBounds(target.x, target.y)) {
    return null;
  }
  if (samePos(from, target)) {
    return [];
  }

  const passThroughSnowdrifts = options.passThroughSnowdrifts ?? false;
  const blockedKeys = options.blockedKeys;
  const startKey = posKey(from);
  const targetKey = posKey(target);

  const visited = new Set<string>([startKey]);
  const parent = new Map<string, Pos>();
  const queue: Pos[] = [from];

  let head = 0;
  while (head < queue.length) {
    const current = queue[head++]!;

    for (const next of grid.neighbors(current.x, current.y)) {
      const key = posKey(next);
      if (visited.has(key)) continue;

      const isTarget = key === targetKey;
      if (!isTarget) {
        if (blockedKeys?.has(key)) continue;
        if (!isTileWalkable(grid.get(next.x, next.y), passThroughSnowdrifts)) continue;
      }

      visited.add(key);
      parent.set(key, current);

      if (isTarget) {
        const path: Pos[] = [];
        let cursor: Pos = next;
        while (!samePos(cursor, from)) {
          path.push(cursor);
          const prev = parent.get(posKey(cursor));
          if (!prev) break;
          cursor = prev;
        }
        path.reverse();
        return path;
      }

      queue.push(next);
    }
  }

  return null;
}
