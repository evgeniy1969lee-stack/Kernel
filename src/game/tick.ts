// Шаг игры в реальном времени (заменяет endTurn). Чистая логика, без Phaser.
// tick МЕНЯЕТ state и возвращает события шага. Все таймеры в миллисекундах (целые числа),
// случайность только через state.rng, поэтому одинаковые вход и seed дают одинаковый результат.

import balance from '../data/balance.json';
import { damageUnit } from './actions/common';
import { stepHero } from './hero';
import { stepKing } from './mice/king';
import { stepMice } from './mice/mice';
import { hasPendingSpawns, processSpawns } from './spawn';
import type { ActionKind, GameEvent, GameState } from './types';
import { isEnemy, manhattan } from './units';

/** Фиксированный шаг симуляции, мс. */
export const TICK_MS = balance.tickMs;

const ACTIONS: readonly ActionKind[] = ['rollSnowball', 'buildSnowdrift', 'pushToIce', 'placeSnowman'];

/** Прирост снега и перезарядки. */
function stepResources(state: GameState, dt: number): void {
  state.snowMs += dt;
  while (state.snowMs >= balance.snow.gainEveryMs) {
    state.snowMs -= balance.snow.gainEveryMs;
    state.snow = Math.min(balance.snow.max, state.snow + balance.snow.gain);
  }
  if (state.snow >= balance.snow.max) state.snowMs = Math.min(state.snowMs, balance.snow.gainEveryMs - 1);
  for (const a of ACTIONS) state.cooldowns[a] = Math.max(0, state.cooldowns[a] - dt);
}

/** Ком летит по прямой, пока не попадёт в мышь или препятствие. */
function stepSnowballs(state: GameState, dt: number, events: GameEvent[]): void {
  const stepMs = Math.round(1000 / balance.actions.rollSnowball.flightCellsPerSecond);
  for (const ball of state.units.filter((u) => u.kind === 'snowball')) {
    ball.timerMs += dt;
    while (ball.timerMs >= stepMs && state.units.includes(ball)) {
      ball.timerMs -= stepMs;
      const x = ball.pos.x + ball.dir.dx;
      const y = ball.pos.y + ball.dir.dy;
      const remove = (): void => {
        state.units = state.units.filter((u) => u.id !== ball.id);
      };
      if (!state.grid.inBounds(x, y)) {
        events.push({ type: 'snowballImpact', pos: { ...ball.pos } });
        remove();
        break;
      }
      const tile = state.grid.get(x, y);
      const blocker = state.units.find((u) => u.kind !== 'snowball' && u.pos.x === x && u.pos.y === y);
      if (blocker && isEnemy(blocker.kind)) {
        damageUnit(state, blocker, ball.hp, events);
        events.push({ type: 'snowballImpact', pos: { x, y } });
        remove();
      } else if (blocker || tile.snowdrift || tile.kind === 'tree' || tile.kind === 'rock') {
        events.push({ type: 'snowballImpact', pos: { x, y } });
        remove();
      } else {
        ball.pos = { x, y };
      }
    }
  }
}

/** Снеговики бросают снежок в ближайшую мышь в радиусе (по дуге, преград нет). */
function stepSnowmen(state: GameState, dt: number, events: GameEvent[]): void {
  const cfg = balance.actions.placeSnowman;
  for (const snowman of state.units.filter((u) => u.kind === 'snowman')) {
    snowman.timerMs = Math.max(0, snowman.timerMs - dt);
    if (snowman.timerMs > 0) continue;
    const targets = state.units
      .filter((u) => isEnemy(u.kind) && u.hp > 0 && manhattan(u.pos, snowman.pos) <= cfg.attackRange)
      .sort(
        (a, b) =>
          manhattan(a.pos, snowman.pos) - manhattan(b.pos, snowman.pos) ||
          a.pos.y - b.pos.y ||
          a.pos.x - b.pos.x ||
          (a.id < b.id ? -1 : 1),
      );
    const target = targets[0];
    if (!target) continue;
    events.push({
      type: 'snowmanThrow',
      unitId: snowman.id,
      from: { ...snowman.pos },
      to: { ...target.pos },
      targetId: target.id,
    });
    damageUnit(state, target, cfg.damage, events);
    snowman.timerMs = cfg.attackEveryMs;
  }
}

/** Сугробы на тёплых клетках тают. */
function stepMelt(state: GameState, dt: number, events: GameEvent[]): void {
  let grid = state.grid;
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      const tile = grid.get(x, y);
      const drift = tile.snowdrift;
      if (!drift || drift.meltMsLeft === null) continue;
      const left = drift.meltMsLeft - dt;
      if (left <= 0) {
        grid = grid.set(x, y, { ...tile, snowdrift: null });
        events.push({ type: 'melt', pos: { x, y } });
      } else {
        grid = grid.set(x, y, { ...tile, snowdrift: { meltMsLeft: left } });
      }
    }
  }
  state.grid = grid;
}

/** Поражение приоритетнее победы; победы нет, пока ждут появления мышей. */
function checkStatus(state: GameState, events: GameEvent[]): void {
  if (state.hearts <= 0) {
    state.status = 'lost';
    events.push({ type: 'lose', reason: 'hearts' });
    return;
  }
  const alive = state.rules.winOn === 'king'
    ? state.units.some((u) => u.kind === 'mouseKing' && u.hp > 0)
    : state.units.some((u) => u.hp > 0 && isEnemy(u.kind)) || hasPendingSpawns(state);
  if (!alive) {
    state.status = 'won';
    events.push({ type: 'win' });
    return;
  }
  const limit = state.rules.timeLimitMs;
  if (limit !== null && state.timeMs >= limit) {
    state.status = 'lost';
    events.push({ type: 'lose', reason: 'time' });
  }
}

/**
 * Один шаг симуляции длиной dt (по умолчанию TICK_MS). Порядок фаз зафиксирован:
 * время и ресурсы → Щелкунчик → появление мышей → мыши → Король → ком → снеговики → таяние → исход.
 * Если уровень закончен, ничего не делает.
 */
export function tick(state: GameState, dt: number = TICK_MS): GameEvent[] {
  if (state.status !== 'playing') return [];
  const events: GameEvent[] = [];
  state.timeMs += dt;
  stepResources(state, dt);
  stepHero(state, dt);
  processSpawns(state, events);
  stepMice(state, dt, events);
  stepKing(state, dt, events);
  stepSnowballs(state, dt, events);
  stepSnowmen(state, dt, events);
  stepMelt(state, dt, events);
  checkStatus(state, events);
  return events;
}

/**
 * Накопитель времени для рендера: добавляет кадр и вызывает tick фиксированными шагами.
 * Возвращает остаток времени и события всех шагов. Кадры длиннее maxFrameMs обрезаются.
 */
export function advance(
  state: GameState,
  accumulatorMs: number,
  frameMs: number,
  maxFrameMs = 250,
): { accumulatorMs: number; events: GameEvent[] } {
  let acc = accumulatorMs + Math.min(frameMs, maxFrameMs);
  const events: GameEvent[] = [];
  while (acc >= TICK_MS && state.status === 'playing') {
    acc -= TICK_MS;
    events.push(...tick(state, TICK_MS));
  }
  return { accumulatorMs: acc, events };
}
