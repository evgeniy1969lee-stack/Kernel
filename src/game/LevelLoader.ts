// Загрузка уровней из src/data/levels.json (задача C5). Без Phaser.

import balance from '../data/balance.json';
import levelsData from '../data/levels.json';
import { Grid } from './Grid';
import type { GameState, Pos, TileKind, Unit } from './types';

export type WaveType = 'mouse' | 'candleMouse' | 'minerMouse' | 'mouseKing';

export interface TileDef {
  x: number;
  y: number;
  kind: TileKind;
}

export interface WaveDef {
  turn: number;
  type: WaveType;
  spawn: Pos;
}

export interface LevelDef {
  id: number;
  gridWidth: number;
  gridHeight: number;
  /** Клетки, отличные от snow. Остальные клетки поля — snow. */
  tiles: TileDef[];
  nutcracker: Pos;
  waves: WaveDef[];
  storyBefore: string | null;
  storyAfter: string | null;
  /** Минимум сердец для победы. Если поля нет, условия нет. */
  minHeartsToWin?: number;
}

/**
 * HP Щелкунчика. Решение лида: в balance.json ключа нет, жизни считаются в hearts.
 * Значение не влияет на игру, нужно только для формы юнита.
 */
export const NUTCRACKER_HP = 1;

const TILE_KINDS: ReadonlySet<string> = new Set(['snow', 'ice', 'warm', 'path', 'nora', 'tree']);

/** Уровни из levels.json. Структура проверяется в validateLevel. */
export const LEVELS: readonly LevelDef[] = levelsData as unknown as LevelDef[];

/** Возвращает описание уровня по id. Бросает RangeError, если уровня нет. */
export function getLevelDef(levelId: number): LevelDef {
  const def = LEVELS.find((l) => l.id === levelId);
  if (!def) throw new RangeError(`Уровень ${levelId} не найден в levels.json`);
  return def;
}

/** Все id уровней в порядке файла. */
export function levelIds(): number[] {
  return LEVELS.map((l) => l.id);
}

function posKey(p: Pos): string {
  return `${p.x},${p.y}`;
}

/**
 * Проверяет описание уровня. Бросает Error с id уровня и понятным текстом:
 * неизвестный вид клетки, клетка или спавн вне поля, Щелкунчик на ёлке или в норе.
 */
export function validateLevel(def: LevelDef): void {
  const fail = (msg: string): never => {
    throw new RangeError(`Уровень ${def.id}: ${msg}`);
  };
  const { gridWidth: w, gridHeight: h } = def;
  if (!Number.isInteger(w) || w <= 0 || !Number.isInteger(h) || h <= 0) {
    fail(`неверный размер поля ${w}×${h}`);
  }
  const inside = (p: Pos): boolean => p.x >= 0 && p.y >= 0 && p.x < w && p.y < h;

  const kinds = new Map<string, TileKind>();
  for (const t of def.tiles) {
    if (!TILE_KINDS.has(t.kind)) fail(`неизвестный вид клетки «${t.kind}»`);
    if (!inside(t)) fail(`клетка (${t.x}, ${t.y}) вне поля ${w}×${h}`);
    if (kinds.has(posKey(t))) fail(`клетка (${t.x}, ${t.y}) описана дважды`);
    kinds.set(posKey(t), t.kind);
  }

  if (!inside(def.nutcracker)) {
    fail(`Щелкунчик (${def.nutcracker.x}, ${def.nutcracker.y}) вне поля`);
  }
  const nutKind = kinds.get(posKey(def.nutcracker)) ?? 'snow';
  if (nutKind === 'tree' || nutKind === 'nora') {
    fail(`Щелкунчик стоит на клетке «${nutKind}»`);
  }

  for (const wave of def.waves) {
    if (!Number.isInteger(wave.turn) || wave.turn < 1) fail(`волна с неверным ходом ${wave.turn}`);
    if (!inside(wave.spawn)) {
      fail(`спавн волны (${wave.spawn.x}, ${wave.spawn.y}) вне поля ${w}×${h}`);
    }
  }

  if (def.minHeartsToWin !== undefined) {
    if (!Number.isInteger(def.minHeartsToWin) || def.minHeartsToWin < 0) {
      fail(`minHeartsToWin должно быть целым неотрицательным числом`);
    }
  }
}

/**
 * Строит стартовый GameState уровня. Волны сюда не входят: их спавнит waves.ts.
 * Сначала проверяет описание через validateLevel.
 */
export function buildLevelState(def: LevelDef): GameState {
  validateLevel(def);

  const kinds = new Map<string, TileKind>();
  for (const t of def.tiles) kinds.set(posKey(t), t.kind);

  const grid = Grid.create(def.gridWidth, def.gridHeight, (x, y) => ({
    kind: kinds.get(posKey({ x, y })) ?? 'snow',
    snowdrift: null,
  }));

  const nutcracker: Unit = {
    id: 'nutcracker',
    kind: 'nutcracker',
    pos: { x: def.nutcracker.x, y: def.nutcracker.y },
    hp: NUTCRACKER_HP,
    stunned: 0,
  };

  return {
    levelId: String(def.id),
    turn: 1,
    snow: balance.snow.start,
    hearts: balance.hearts,
    units: [nutcracker],
    grid,
    actionsUsedThisTurn: false,
    pushUsedThisTurn: false,
    score: 0,
    status: 'playing',
  };
}

/** Загрузчик уровней: load(id) возвращает стартовый GameState без волн. */
export const LevelLoader = {
  load: (levelId: number): GameState => buildLevelState(getLevelDef(levelId)),
  def: getLevelDef,
  ids: levelIds,
};
