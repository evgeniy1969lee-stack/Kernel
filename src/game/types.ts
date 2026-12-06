// Контракт игры «Щелкунчик: Всё решает снег» (реальное время).
// Этот файл владеет Жанзак. Меняется только с его согласия.
// Без импортов Phaser: логика должна тестироваться в Node.

import type { Dir, Grid } from './Grid';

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
  | 'tree' // ёлка
  | 'rock'; // камень: непроходим для всех

export interface Snowdrift {
  /** Миллисекунд до таяния. null — сугроб не тает (клетка не тёплая). */
  meltMsLeft: number | null;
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

/** Плавный шаг между клетками. Unit.pos — клетка назначения, она занята сразу. */
export interface UnitMove {
  from: Pos;
  elapsedMs: number;
  totalMs: number;
}

export interface Unit {
  id: string;
  kind: UnitKind;
  /** Клетка, которую юнит занимает (при шаге — клетка назначения). */
  pos: Pos;
  hp: number;
  /** Сколько миллисекунд юнит ещё оглушён. 0 — не оглушён. */
  stunned: number;
  /** Направление взгляда или полёта. */
  dir: Dir;
  move: UnitMove | null;
  /** Мышь ломает сугроб: сколько миллисекунд осталось. null — не ломает. */
  breakLeftMs: number | null;
  /** Таймер: снеговик — до следующего броска; ком — накопленное время полёта. */
  timerMs: number;
}

export type ActionKind = 'rollSnowball' | 'buildSnowdrift' | 'pushToIce' | 'placeSnowman';

export type LevelStatus = 'playing' | 'won' | 'lost';

/** Запланированное появление мыши: время от старта уровня и нора. */
export interface SpawnEvent {
  atMs: number;
  type: 'mouse' | 'candleMouse' | 'minerMouse';
  nora: Pos;
}

/** Правила уровня, зашитые в состояние (чтобы tick зависел только от state). */
export interface LevelRules {
  timeLimitMs: number | null;
  /** 'clear' — остановить всех мышей; 'king' — победить Короля. */
  winOn: 'clear' | 'king';
  minHeartsToWin: number | null;
  spawns: readonly SpawnEvent[];
}

/** Ввод игрока: один поставленный в очередь шаг (WASD) и цель-клетка для тапа. */
export interface HeroInput {
  queued: Dir | null;
  target: Pos | null;
}

export interface GameState {
  levelId: string;
  /** Время уровня в миллисекундах. */
  timeMs: number;
  snow: number;
  /** Накопленное время до следующего снега. */
  snowMs: number;
  hearts: number;
  units: Unit[];
  /** Сетка неизменяемая: при изменении создаётся новый Grid (см. Grid.ts). */
  grid: Grid;
  /** Оставшаяся перезарядка каждого действия, мс. 0 — готово. */
  cooldowns: Record<ActionKind, number>;
  snowmenPlaced: number;
  hero: HeroInput;
  rules: LevelRules;
  /** Сколько запланированных появлений уже обработано. */
  spawnsDone: number;
  /** Время до следующего призыва Короля, мс. */
  kingSummonMs: number;
  nextUnitId: number;
  /** Множитель скорости мышей (1 по умолчанию; < 1 для узких экранов). Ставит сцена, не правила. */
  mouseSpeedScale?: number;
  /** Состояние seeded RNG (mulberry32). */
  rng: number;
  score: number;
  status: LevelStatus;
}

/** События шага: UI и звук реагируют на них, состояние не меняют. */
export type GameEvent =
  | { type: 'hit'; unitId: string; kind: UnitKind; damage: number; killed: boolean; pos: Pos }
  | { type: 'melt'; pos: Pos }
  | { type: 'heartLost'; remaining: number }
  | { type: 'stunned'; unitId: string; ms: number }
  | { type: 'summon'; unitId: string; pos: Pos }
  | { type: 'spawn'; unitId: string; pos: Pos }
  | { type: 'snowballFired'; unitId: string; from: Pos; dir: Dir }
  | { type: 'snowballImpact'; pos: Pos }
  | { type: 'snowmanThrow'; unitId: string; from: Pos; to: Pos; targetId: string }
  | { type: 'pushed'; unitId: string; from: Pos; to: Pos }
  | { type: 'built'; pos: Pos }
  | { type: 'snowmanPlaced'; unitId: string; pos: Pos }
  | { type: 'breakStart'; unitId: string; pos: Pos }
  | { type: 'kingDown' }
  | { type: 'win' }
  | { type: 'lose'; reason: 'hearts' | 'time' };
