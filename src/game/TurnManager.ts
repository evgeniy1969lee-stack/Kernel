// Порядок конца хода (задача C4). Контрактный файл, владелец — Жанзак.
// Чистая логика без Phaser: тестируется в Node.

import balance from '../data/balance.json';
import type { Dir } from './Grid';
import { getKingDamageMultiplier, kingTurn } from './mice/kingTurn';
import { isMouseUnit, moveMice } from './mice/moveMice';
import type { GameEvent, GameState, Pos, Unit } from './types';

export interface TurnOptions {
  /** Урон снеговика за выстрел. Передаёт вызывающий код, в balance.json ключа нет. */
  snowmanDamage: number;
  /** true, пока есть ещё не появившиеся волны мышей (победы быть не может). */
  hasPendingWaves?: boolean;
}

export interface TurnResult {
  state: GameState;
  events: GameEvent[];
}

/**
 * Контекст фаз. ctx.state — приватная копия, которую можно менять: функции D5
 * (moveMice, kingTurn) мутируют переданный state, поэтому входной state им не отдаём.
 */
interface Ctx {
  state: GameState;
  events: GameEvent[];
  options: TurnOptions;
}

type Phase = (ctx: Ctx) => Ctx;

const DIRS: readonly Dir[] = [
  { dx: 0, dy: -1 }, // вверх
  { dx: 0, dy: 1 }, // вниз
  { dx: -1, dy: 0 }, // влево
  { dx: 1, dy: 0 }, // вправо
];

/** Цель снеговика: мыши и Мышиный Король (isMouseUnit короля не включает). */
function isSnowmanTarget(u: Unit): boolean {
  return u.hp > 0 && (isMouseUnit(u.kind) || u.kind === 'mouseKing');
}

interface Shot {
  target: Unit;
  distance: number;
}

/** Ближайшая цель снеговика по четырём прямым лучам; тай-брейк: меньший y, затем меньший x. */
function pickTarget(state: GameState, snowman: Unit): Shot | null {
  const range = balance.actions.placeSnowman.range;
  let best: Shot | null = null;

  for (const dir of DIRS) {
    // Grid.line останавливается перед сугробом или ёлкой, поэтому за ними целей нет.
    const cells: Pos[] = state.grid.line(snowman.pos, dir, range);
    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i]!;
      const target = state.units.find((u) => isSnowmanTarget(u) && u.pos.x === cell.x && u.pos.y === cell.y);
      if (!target) continue;
      const shot: Shot = { target, distance: i + 1 };
      if (best === null || isBetter(shot, best)) best = shot;
      break; // первая цель на луче
    }
  }
  return best;
}

function isBetter(a: Shot, b: Shot): boolean {
  if (a.distance !== b.distance) return a.distance < b.distance;
  if (a.target.pos.y !== b.target.pos.y) return a.target.pos.y < b.target.pos.y;
  return a.target.pos.x < b.target.pos.x;
}

/** Фаза 2: снеговики бьют ближайшую цель. Оглушённый снеговик не стреляет, его stunned падает. */
const attackSnowmen: Phase = (ctx) => {
  const { state, events, options } = ctx;
  const snowmen = state.units.filter((u) => u.kind === 'snowman');

  for (const snowman of snowmen) {
    if (snowman.hp <= 0) continue;
    if (snowman.stunned > 0) {
      snowman.stunned = Math.max(0, snowman.stunned - 1);
      continue;
    }
    const shot = pickTarget(state, snowman);
    if (!shot) continue;

    const multiplier = shot.target.kind === 'mouseKing' ? getKingDamageMultiplier(shot.target) : 1;
    const damage = options.snowmanDamage * multiplier;
    shot.target.hp -= damage;
    events.push({ type: 'hit', unitId: shot.target.id, damage });
    // Убитых убираем сразу, чтобы следующий снеговик не бил мёртвую цель.
    state.units = state.units.filter((u) => u.hp > 0);
  }
  return ctx;
};

/** Фаза 3: ход мышей целиком в D5 (движение, сугробы, потеря сердец, оглушение мышей). */
const mice: Phase = (ctx) => {
  ctx.events.push(...moveMice(ctx.state));
  return ctx;
};

/** Фаза 4: Король. kingTurn сама проверяет период призыва и уменьшает stunned короля. */
const king: Phase = (ctx) => {
  ctx.events.push(...kingTurn(ctx.state));
  return ctx;
};

/** Фаза 5: таяние сугробов. Счётчик −1, при 0 сугроб исчезает (новый Grid). */
const meltSnowdrifts: Phase = (ctx) => {
  const { state, events } = ctx;
  let grid = state.grid;
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      const tile = grid.get(x, y);
      const drift = tile.snowdrift;
      if (drift === null || drift.meltTurnsLeft === null) continue;
      const left = drift.meltTurnsLeft - 1;
      if (left <= 0) {
        grid = grid.set(x, y, { ...tile, snowdrift: null });
        events.push({ type: 'melt', pos: { x, y } });
      } else {
        grid = grid.set(x, y, { ...tile, snowdrift: { ...drift, meltTurnsLeft: left } });
      }
    }
  }
  state.grid = grid;
  return ctx;
};

/** Фаза 6: прирост снега с потолком. */
const snowGain: Phase = (ctx) => {
  ctx.state.snow = Math.min(ctx.state.snow + balance.snow.perTurn, balance.snow.max);
  return ctx;
};

/** Фаза 7: новый ход, сброс флагов действий. */
const resetTurn: Phase = (ctx) => {
  ctx.state.turn += 1;
  ctx.state.actionsUsedThisTurn = false;
  ctx.state.pushUsedThisTurn = false;
  return ctx;
};

/** Фаза 8: проигрыш приоритетнее победы; победы нет, пока ждут волны мышей. */
const checkStatus: Phase = (ctx) => {
  const { state, events, options } = ctx;
  if (state.hearts <= 0) {
    state.status = 'lost';
    events.push({ type: 'lose' });
    return ctx;
  }
  const enemiesLeft = state.units.some((u) => u.hp > 0 && (isMouseUnit(u.kind) || u.kind === 'mouseKing'));
  if (!enemiesLeft && !options.hasPendingWaves) {
    state.status = 'won';
    events.push({ type: 'win' });
  }
  return ctx;
};

// ПОРЯДОК ФАЗ ЗАФИКСИРОВАН. Не менять без согласования с лидом (Жанзак).
// (Фаза 1 — действие игрока — выполняется до вызова endTurn и сюда не входит.)
export const TURN_PHASES: ReadonlyArray<readonly [string, Phase]> = [
  ['attackSnowmen', attackSnowmen], // 2
  ['mice', mice], // 3
  ['king', king], // 4
  ['meltSnowdrifts', meltSnowdrifts], // 5
  ['snowGain', snowGain], // 6
  ['resetTurn', resetTurn], // 7
  ['checkStatus', checkStatus], // 8
];

/**
 * Конец хода: прогоняет фазы в фиксированном порядке и возвращает НОВЫЙ state
 * с событиями в порядке возникновения. Входной state не меняется.
 * Если уровень уже закончен, возвращает исходный state и пустой список событий.
 */
export function endTurn(state: GameState, options: TurnOptions): TurnResult {
  if (state.status !== 'playing') {
    return { state, events: [] };
  }

  // moveMice и kingTurn мутируют state, поэтому работаем с копией. Grid неизменяем.
  const work: GameState = {
    ...state,
    units: state.units.map((u) => ({ ...u, pos: { ...u.pos } })),
  };

  let ctx: Ctx = { state: work, events: [], options };
  for (const [, phase] of TURN_PHASES) {
    ctx = phase(ctx);
  }
  return { state: ctx.state, events: ctx.events };
}
