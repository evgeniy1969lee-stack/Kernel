// Расписание появления мышей по времени. Чистая логика, без Phaser.

import balance from '../data/balance.json';
import { findNoraPositions } from './mice/pathfinding';
import { makeUnit } from './units';
import { randomInt } from './rng';
import type { GameEvent, GameState, Pos, SpawnEvent, Unit, UnitKind } from './types';

export type SpawnType = SpawnEvent['type'];

export interface SpawnConfig {
  /** Время первого появления, мс. */
  firstMs: number;
  /** Начальный интервал между появлениями, мс. */
  intervalMs: number;
  /** Нижняя граница интервала, мс. */
  minIntervalMs: number;
  /** Множитель интервала на каждое следующее появление (< 1 — волны ускоряются). */
  accel: number;
  count: number;
  types: SpawnType[];
}

const HP: Record<SpawnType, number> = {
  mouse: balance.mice.normal.hp,
  candleMouse: balance.mice.candle.hp,
  minerMouse: balance.mice.miner.hp,
};

/** Интервал перед появлением номер k (k = 1 — между первым и вторым). */
export function intervalAt(cfg: SpawnConfig, k: number): number {
  return Math.max(cfg.minIntervalMs, Math.round(cfg.intervalMs * Math.pow(cfg.accel, k - 1)));
}

/**
 * Строит расписание: время растёт, интервал сокращается. Тип и нора выбираются
 * seeded RNG из state.rng (меняет его), поэтому расписание воспроизводимо.
 */
export function buildSpawnSchedule(state: GameState, cfg: SpawnConfig): SpawnEvent[] {
  const noras = findNoraPositions(state.grid);
  const out: SpawnEvent[] = [];
  let at = cfg.firstMs;
  for (let i = 0; i < cfg.count; i++) {
    if (i > 0) at += intervalAt(cfg, i);
    out.push({
      atMs: at,
      type: cfg.types[randomInt(state, cfg.types.length)]!,
      nora: { ...noras[randomInt(state, noras.length)]! },
    });
  }
  return out;
}

function occupied(state: GameState, pos: Pos): boolean {
  return state.units.some((u) => u.kind !== 'snowball' && u.pos.x === pos.x && u.pos.y === pos.y);
}

/** Выпускает мышь в норе. null, если нора занята (повторим на следующем шаге). */
export function spawnUnit(state: GameState, kind: UnitKind, hp: number, nora: Pos, idPrefix: string): Unit | null {
  if (occupied(state, nora)) return null;
  const unit = makeUnit(`${idPrefix}-${state.nextUnitId++}`, kind, nora, hp);
  unit.dir = { dx: -1, dy: 0 };
  state.units.push(unit);
  return unit;
}

/** Спавн по таймеру: все запланированные появления, время которых наступило. */
export function processSpawns(state: GameState, events: GameEvent[]): void {
  const { spawns } = state.rules;
  while (state.spawnsDone < spawns.length) {
    const next = spawns[state.spawnsDone]!;
    if (next.atMs > state.timeMs) break;
    const unit = spawnUnit(state, next.type, HP[next.type], next.nora, next.type);
    if (!unit) break; // нора занята: ждём, порядок сохраняется
    state.spawnsDone++;
    events.push({ type: 'spawn', unitId: unit.id, pos: { ...unit.pos } });
  }
}

/** Есть ли ещё не появившиеся мыши. */
export function hasPendingSpawns(state: GameState): boolean {
  return state.spawnsDone < state.rules.spawns.length;
}
