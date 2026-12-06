// Загрузка уровней из src/data/levels.json. Без Phaser.

import balance from '../data/balance.json';
import levelsData from '../data/levels.json';
import { Grid } from './Grid';
import { makeUnit } from './units';
import { buildSpawnSchedule, type SpawnConfig } from './spawn';
import type { GameState, Pos, TileKind, Unit, UnitKind } from './types';

export interface TileDef {
  x: number;
  y: number;
  kind: TileKind;
}

export interface LevelDef {
  id: number;
  gridWidth: number;
  gridHeight: number;
  /** Клетки, отличные от snow. Остальные клетки поля — snow. */
  tiles: TileDef[];
  nutcracker: Pos;
  /** Лимит времени в секундах. Если поля нет, времени без ограничения. */
  timeLimitSec?: number;
  /** Расписание появления мышей по времени. */
  spawn: SpawnConfig;
  /** Мышиный Король: клетка старта (нора). Есть — победа только над Королём. */
  king?: Pos;
  storyBefore: string | null;
  storyAfter: string | null;
  /** Минимум сердец для победы. Если поля нет, условия нет. */
  minHeartsToWin?: number;
}

/** Seed по умолчанию: прохождение детерминировано. */
export const DEFAULT_SEED = 20240601;

const TILE_KINDS: ReadonlySet<string> = new Set(['snow', 'ice', 'warm', 'path', 'nora', 'tree', 'rock']);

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
 * неизвестный вид клетки, клетка вне поля, Щелкунчик на ёлке/камне/в норе, нет норы или ёлки.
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
  const values = [...kinds.values()];
  if (!values.includes('tree')) fail('на поле нет ёлки');
  if (!values.includes('nora')) fail('на поле нет норы');

  if (!inside(def.nutcracker)) {
    fail(`Щелкунчик (${def.nutcracker.x}, ${def.nutcracker.y}) вне поля`);
  }
  const nutKind = kinds.get(posKey(def.nutcracker)) ?? 'snow';
  if (nutKind === 'tree' || nutKind === 'nora' || nutKind === 'rock') {
    fail(`Щелкунчик стоит на клетке «${nutKind}»`);
  }
  if (def.king && kinds.get(posKey(def.king)) !== 'nora') fail('Король должен стартовать в норе');

  const s = def.spawn;
  if (!s || !Number.isInteger(s.count) || s.count < 0) fail('неверное поле spawn.count');
  if (!(s.accel > 0 && s.accel <= 1)) fail('spawn.accel должен быть в (0, 1]');
  if (!s.types?.length) fail('spawn.types не должен быть пустым');
  if (s.minIntervalMs > s.intervalMs) fail('spawn.minIntervalMs больше intervalMs');

  if (def.timeLimitSec !== undefined && (!Number.isFinite(def.timeLimitSec) || def.timeLimitSec <= 0)) {
    fail('timeLimitSec должно быть положительным числом');
  }
  if (def.minHeartsToWin !== undefined) {
    if (!Number.isInteger(def.minHeartsToWin) || def.minHeartsToWin < 0) {
      fail(`minHeartsToWin должно быть целым неотрицательным числом`);
    }
  }
}

/**
 * Строит стартовый GameState уровня: сетка, Щелкунчик, Король (если есть),
 * расписание появления мышей. Сначала проверяет описание через validateLevel.
 * Одинаковые def и seed дают одинаковое состояние.
 */
export function buildLevelState(def: LevelDef, seed: number = DEFAULT_SEED): GameState {
  validateLevel(def);

  const kinds = new Map<string, TileKind>();
  for (const t of def.tiles) kinds.set(posKey(t), t.kind);

  const grid = Grid.create(def.gridWidth, def.gridHeight, (x, y) => ({
    kind: kinds.get(posKey({ x, y })) ?? 'snow',
    snowdrift: null,
  }));

  const units: Unit[] = [makeUnit('nutcracker', 'nutcracker', def.nutcracker, 1)];
  if (def.king) units.push(makeUnit('mouseKing-0', 'mouseKing', def.king, balance.king.hp));

  const state: GameState = {
    levelId: String(def.id),
    timeMs: 0,
    snow: balance.snow.start,
    snowMs: 0,
    hearts: balance.hearts,
    units,
    grid,
    cooldowns: { rollSnowball: 0, buildSnowdrift: 0, pushToIce: 0, placeSnowman: 0 },
    snowmenPlaced: 0,
    hero: { queued: null, target: null },
    rules: {
      timeLimitMs: def.timeLimitSec !== undefined ? Math.round(def.timeLimitSec * 1000) : null,
      winOn: def.king ? 'king' : 'clear',
      minHeartsToWin: def.minHeartsToWin ?? null,
      spawns: [],
    },
    spawnsDone: 0,
    kingSummonMs: balance.king.summonEveryMs,
    nextUnitId: 1,
    rng: seed | 0,
    score: 0,
    status: 'playing',
  };
  state.rules = { ...state.rules, spawns: buildSpawnSchedule(state, def.spawn) };
  return state;
}

/** Загрузчик уровней: load(id, seed?) возвращает стартовый GameState. */
export const LevelLoader = {
  load: (levelId: number, seed: number = DEFAULT_SEED): GameState => buildLevelState(getLevelDef(levelId), seed),
  def: getLevelDef,
  ids: levelIds,
};
