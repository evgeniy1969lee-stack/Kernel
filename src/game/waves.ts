// Спавн мышиных волн по ходу (задача C5). Чистая логика, без Phaser.

import balance from '../data/balance.json';
import { isBlockedTile, unitAt } from './actions/common';
import type { LevelDef, WaveDef, WaveType } from './LevelLoader';
import type { GameState, Pos, Unit, UnitKind } from './types';

/** Волна, которая не смогла появиться в свой ход (нет свободной клетки). */
export interface PendingWave {
  index: number;
  wave: WaveDef;
}

/** Волны, отложенные на следующие ходы. Хранится вне GameState. */
export interface WaveCarry {
  readonly waiting: readonly PendingWave[];
}

export const NO_CARRY: WaveCarry = { waiting: [] };

export interface SpawnResult {
  state: GameState;
  carry: WaveCarry;
}

const KIND_BY_TYPE: Record<WaveType, UnitKind> = {
  mouse: 'mouse',
  candleMouse: 'candleMouse',
  minerMouse: 'minerMouse',
  mouseKing: 'mouseKing',
};

function hpOf(type: WaveType): number {
  switch (type) {
    case 'candleMouse':
      return balance.mice.candle.hp;
    case 'minerMouse':
      return balance.mice.miner.hp;
    case 'mouseKing':
      return balance.king.hp;
    case 'mouse':
    default:
      return balance.mice.normal.hp;
  }
}

/**
 * Свободная клетка для спавна: начиная с клетки спавна, построчно (слева направо,
 * сверху вниз), с переходом с конца поля в начало. Свободна клетка без сугроба,
 * не ёлка и без другого юнита. Норы можно занимать.
 */
export function findSpawnCell(state: GameState, spawn: Pos): Pos | null {
  const { grid } = state;
  const total = grid.width * grid.height;
  const start = spawn.y * grid.width + spawn.x;
  for (let k = 0; k < total; k++) {
    const idx = (start + k) % total;
    const pos = { x: idx % grid.width, y: Math.floor(idx / grid.width) };
    if (isBlockedTile(grid.get(pos.x, pos.y))) continue;
    if (unitAt(state.units, pos)) continue;
    return pos;
  }
  return null;
}

/**
 * Добавляет юниты волн, которые должны появиться в state.turn, плюс отложенные ранее.
 * Возвращает новый state и новый carry. Входной state не меняется.
 */
export function spawnDueWaves(state: GameState, level: LevelDef, carry: WaveCarry = NO_CARRY): SpawnResult {
  const due: PendingWave[] = [
    ...carry.waiting,
    ...level.waves.map((wave, index) => ({ index, wave })).filter((p) => p.wave.turn === state.turn),
  ];

  let current: GameState = { ...state };
  const waiting: PendingWave[] = [];

  for (const p of due) {
    const cell = findSpawnCell(current, p.wave.spawn);
    if (!cell) {
      waiting.push(p);
      continue;
    }
    const unit: Unit = {
      id: `${p.wave.type}-${level.id}-${p.wave.turn}-${p.index}`,
      kind: KIND_BY_TYPE[p.wave.type],
      pos: cell,
      hp: hpOf(p.wave.type),
      stunned: 0,
    };
    current = { ...current, units: [...current.units, unit] };
  }

  return { state: current, carry: { waiting } };
}

/** Есть ли волны, которые ещё не появились: в будущих ходах или отложенные. */
export function hasPendingWaves(state: GameState, level: LevelDef, carry: WaveCarry = NO_CARRY): boolean {
  return carry.waiting.length > 0 || level.waves.some((w) => w.turn > state.turn);
}
