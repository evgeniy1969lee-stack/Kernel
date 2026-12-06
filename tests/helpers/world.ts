import { buildLevelState, type LevelDef, type TileDef } from '../../src/game/LevelLoader';
import { makeUnit } from '../../src/game/units';
import type { GameState, Pos, UnitKind } from '../../src/game/types';

/** Пустое поле 6×3: ёлка слева (0,1), нора справа (5,1), Щелкунчик (1,0). Расписание мышей пустое. */
export function world(over: Partial<LevelDef> = {}, tiles: TileDef[] = []): GameState {
  const def: LevelDef = {
    id: 99,
    gridWidth: 6,
    gridHeight: 3,
    tiles: [{ x: 0, y: 1, kind: 'tree' }, { x: 5, y: 1, kind: 'nora' }, ...tiles],
    nutcracker: { x: 1, y: 0 },
    spawn: { firstMs: 0, intervalMs: 1000, minIntervalMs: 500, accel: 1, count: 0, types: ['mouse'] },
    storyBefore: null,
    storyAfter: null,
    ...over,
  };
  const state = buildLevelState(def);
  // Тесты расставляют юнитов вручную: «зависшая» победа без мышей не нужна, пока их нет.
  state.rules = { ...state.rules, winOn: 'king' };
  return state;
}

export function addUnit(state: GameState, kind: UnitKind, pos: Pos, hp = 1) {
  const unit = makeUnit(`${kind}-t${state.nextUnitId++}`, kind, pos, hp);
  state.units.push(unit);
  return unit;
}

/** Состояние, где победа считается по Королю: тестам мышей нужно, чтобы уровень не закончился. */
export function withKing(state: GameState): GameState {
  addUnit(state, 'mouseKing', { x: 5, y: 2 }, 99);
  return state;
}
