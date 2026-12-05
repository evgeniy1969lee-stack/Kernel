// Контракт игры «Щелкунчик: Всё решает снег» (задача C1).
// Этот файл владеет Жанзак. Меняется только с его согласия.
// Без импортов Phaser: логика должна тестироваться в Node.

import type { Grid } from './Grid';

export interface Pos {
  x: number;
  y: number;
}

export type TileKind =
  | 'snow'
  | 'ice'
  | 'warm' // тёплая клетка у камина: растапливает сугробы
  | 'path'
  | 'nora' // нора, из которой лезут мыши
  | 'tree'; // ёлка

export interface Snowdrift {
  /** Сколько ходов осталось до таяния. null — сугроб не тает (клетка не тёплая). */
  meltTurnsLeft: number | null;
}

export interface Tile {
  kind: TileKind;
  snowdrift: Snowdrift | null;
}

export type UnitKind =
  | 'nutcracker'
  | 'snowman'
  | 'snowball'
  | 'mouse'
  | 'candleMouse'
  | 'minerMouse'
  | 'mouseKing';

export interface Unit {
  id: string;
  kind: UnitKind;
  pos: Pos;
  hp: number;
  /** Сколько ходов юнит пропустит. 0 — не оглушён. */
  stunned: number;
  /** Размер кома. Только для snowball. */
  size?: number;
}

export type ActionKind = 'rollSnowball' | 'buildSnowdrift' | 'pushToIce' | 'placeSnowman';

export type LevelStatus = 'playing' | 'won' | 'lost';

export interface GameState {
  levelId: string;
  turn: number;
  snow: number;
  hearts: number;
  units: Unit[];
  /** Сетка неизменяемая: при изменении создаётся новый Grid (см. Grid.ts). */
  grid: Grid;
  /** Платное действие (ком, сугроб, снеговик) уже сделано в этом ходу. */
  actionsUsedThisTurn: boolean;
  /** Бесплатный толчок уже сделан в этом ходу (не тратит платное действие). */
  pushUsedThisTurn: boolean;
  score: number;
  status: LevelStatus;
}

/** События хода: UI и звук реагируют на них, состояние не меняют. */
export type GameEvent =
  | { type: 'hit'; unitId: string; damage: number }
  | { type: 'melt'; pos: Pos }
  | { type: 'heartLost'; remaining: number }
  | { type: 'stunned'; unitId: string; turns: number }
  | { type: 'summon'; unitId: string; pos: Pos }
  | { type: 'win' }
  | { type: 'lose' };
