// Тестовый «игрок» для автопрохождения. Не солвер: простая политика реального времени.
// Каждый тик: ставит снеговиков, толкает Короля на лёд, бьёт комом по линии, иначе занимает
// клетку с чистой линией огня к мыши, ближайшей к ёлке.
import { actionAt } from '../../src/game/actions';
import { getHero, setHeroTarget } from '../../src/game/hero';
import { findTreePos } from '../../src/game/mice/pathfinding';
import type { GameState, Pos } from '../../src/game/types';
import { isBlockedTile, isEnemy, manhattan, posKey, samePos, unitAt } from '../../src/game/units';

const DIRS = [
  { dx: 1, dy: 0 }, { dx: -1, dy: 0 }, { dx: 0, dy: 1 }, { dx: 0, dy: -1 },
] as const;

function lineClear(state: GameState, a: Pos, b: Pos): boolean {
  if (a.x !== b.x && a.y !== b.y) return false;
  const dx = Math.sign(b.x - a.x);
  const dy = Math.sign(b.y - a.y);
  let x = a.x + dx;
  let y = a.y + dy;
  while (x !== b.x || y !== b.y) {
    if (isBlockedTile(state.grid.get(x, y))) return false;
    if (unitAt(state.units, { x, y })) return false;
    x += dx;
    y += dy;
  }
  return true;
}

/** Расстояния BFS от клетки по свободным для Щелкунчика клеткам. */
function distances(state: GameState, from: Pos): Map<string, number> {
  const dist = new Map<string, number>([[posKey(from), 0]]);
  const queue: Pos[] = [from];
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i]!;
    for (const n of state.grid.neighbors(cur.x, cur.y)) {
      const k = posKey(n);
      if (dist.has(k) || isBlockedTile(state.grid.get(n.x, n.y))) continue;
      if (unitAt(state.units, n, 'nutcracker')) continue;
      dist.set(k, dist.get(posKey(cur))! + 1);
      queue.push(n);
    }
  }
  return dist;
}

export function botAct(state: GameState): void {
  const hero = getHero(state);
  const tree = findTreePos(state.grid);
  if (!hero || !tree) return;

  // 1. Снеговики рядом с ёлкой.
  if (state.snowmenPlaced < 2 && state.snow >= 3 && state.cooldowns.placeSnowman === 0) {
    const cells: Pos[] = [];
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) cells.push({ x: hero.pos.x + dx, y: hero.pos.y + dy });
    cells
      .filter((c) => state.grid.inBounds(c.x, c.y) && state.grid.get(c.x, c.y).kind !== 'warm')
      .sort((a, b) => manhattan(a, tree) - manhattan(b, tree))
      .some((c) => actionAt(state, 'placeSnowman', c).ok && manhattan(c, tree) >= 2);
  }

  const enemies = state.units
    .filter((u) => isEnemy(u.kind) && u.hp > 0)
    .sort((a, b) => (a.kind === 'mouseKing' ? -1 : 0) - (b.kind === 'mouseKing' ? -1 : 0) || manhattan(a.pos, tree) - manhattan(b.pos, tree));

  // 2. Толчок: Король — на лёд; любая соседняя мышь — если за ней лёд.
  if (state.cooldowns.pushToIce === 0) {
    for (const e of enemies) {
      if (manhattan(e.pos, hero.pos) !== 1) continue;
      const dx = e.pos.x - hero.pos.x;
      const dy = e.pos.y - hero.pos.y;
      const to = { x: e.pos.x + dx, y: e.pos.y + dy };
      if (state.grid.inBounds(to.x, to.y) && state.grid.get(to.x, to.y).kind === 'ice' && actionAt(state, 'pushToIce', e.pos).ok) break;
    }
  }

  // 3. Ком по линии.
  if (state.cooldowns.rollSnowball === 0 && state.snow >= 1) {
    for (const e of enemies) {
      if (lineClear(state, hero.pos, e.pos) && actionAt(state, 'rollSnowball', e.pos).ok) break;
    }
  }

  // 4. Движение к выгодной клетке.
  const target = enemies[0];
  if (!target) {
    setHeroTarget(state, { x: Math.min(tree.x + 1, state.grid.width - 1), y: tree.y });
    return;
  }
  const dist = distances(state, hero.pos);
  let best: { pos: Pos; score: number } | null = null;
  const consider = (pos: Pos, score: number): void => {
    if (!best || score < best.score) best = { pos, score };
  };
  for (const [key, d] of dist) {
    const [x, y] = key.split(',').map(Number) as [number, number];
    const pos = { x, y };
    if (target.kind === 'mouseKing') {
      for (const dir of DIRS) {
        const standing = { x: target.pos.x - dir.dx, y: target.pos.y - dir.dy };
        const to = { x: target.pos.x + dir.dx, y: target.pos.y + dir.dy };
        if (samePos(pos, standing) && state.grid.inBounds(to.x, to.y) && state.grid.get(to.x, to.y).kind === 'ice' && !unitAt(state.units, to)
          && target.stunned === 0 && state.cooldowns.pushToIce < 1500) consider(pos, d - 100);
      }
    }
    if (lineClear(state, pos, target.pos) && !samePos(pos, target.pos)) {
      consider(pos, d + manhattan(pos, target.pos) * 0.1 + (manhattan(pos, tree) > 6 ? 5 : 0));
    }
  }
  const choice = best as { pos: Pos; score: number } | null;
  if (choice && !samePos(choice.pos, hero.pos)) setHeroTarget(state, choice.pos);
  else if (choice) setHeroTarget(state, null);
}
