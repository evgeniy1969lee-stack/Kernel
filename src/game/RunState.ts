// Забег (задача C5): уровни по порядку, очки, итог. Чистая логика, без Phaser.

import { getLevelDef, LEVELS, LevelLoader, type LevelDef } from './LevelLoader';
import { isMouseUnit } from './mice/moveMice';
import { calculateScore } from './score';
import { NO_CARRY, spawnDueWaves, type WaveCarry } from './waves';
import type { GameEvent, GameState } from './types';
import type { AddRecordResult } from '../storage/records';

export type RunStatus = 'running' | 'won' | 'lost';
export type LevelResult = 'playing' | 'won' | 'lost';

/** Счётчики текущего уровня для очков. Копятся из событий, сбрасываются при переходе. */
export interface LevelCounters {
  miceKilled: number;
  iceStuns: number;
}

/** Итог завершённого забега: что записали в рекорды и что вернулось из хранилища. */
export interface RunFinishResult {
  /** 'won' | 'lost' для завершённого забега, null для незавершённого. */
  status: 'won' | 'lost' | null;
  score: number;
  record: { score: number; name: string } | undefined;
  recordsResult: AddRecordResult | undefined;
}

export interface RunState {
  runId: string;
  /** Номер текущего уровня (id из levels.json). */
  levelIndex: number;
  levelsTotal: number;
  /** Сумма очков завершённых выигранных уровней. */
  score: number;
  status: RunStatus;
  counters: LevelCounters;
  /** Выставляется в onRunFinished. Рекорд пишется ровно один раз. */
  finished: boolean;
  /** Результат, сохранённый при первом вызове onRunFinished. */
  finishResult?: RunFinishResult;
}

/** Пустой хук конца забега по умолчанию. */
const noopFinished = (_run: RunState): void => {};

/** Сессия одного уровня: всё, что нужно для хода. Не содержит Phaser-объектов. */
export interface LevelSession {
  run: RunState;
  def: LevelDef;
  state: GameState;
  carry: WaveCarry;
  /** Состояние на начало хода: от него считаются убитые мыши. */
  turnBase: GameState;
}

export type TurnOutcome = 'playing' | 'advance' | 'finished';

export interface AppliedTurn {
  session: LevelSession;
  outcome: TurnOutcome;
}

/** Уникальный id забега. */
export function makeRunId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Новый забег: уровень 1, очков нет. */
export function startRun(runId: string = makeRunId()): RunState {
  return {
    runId,
    levelIndex: LEVELS[0]!.id,
    levelsTotal: LEVELS.length,
    score: 0,
    status: 'running',
    counters: { miceKilled: 0, iceStuns: 0 },
    finished: false,
  };
}

/**
 * Итог уровня по состоянию после хода. Победа засчитывается, только если
 * hearts >= minHeartsToWin (если поле задано), иначе уровень проигран.
 */
export function evaluateLevel(state: GameState, def: LevelDef): LevelResult {
  if (state.status === 'lost') return 'lost';
  if (state.status === 'playing') return 'playing';
  if (def.minHeartsToWin !== undefined && state.hearts < def.minHeartsToWin) return 'lost';
  return 'won';
}

/**
 * Мыши, убитые за ход: сумма урона из hit по id ≥ hp юнита из состояния
 * на начало хода. Мыши, дошедшие до ёлки, исчезают без hit и не считаются.
 * Короли не входят в miceKilled.
 */
export function countMiceKilled(turnBase: GameState, events: readonly GameEvent[]): number {
  const damage = new Map<string, number>();
  for (const e of events) {
    if (e.type === 'hit') damage.set(e.unitId, (damage.get(e.unitId) ?? 0) + e.damage);
  }
  let killed = 0;
  for (const [id, total] of damage) {
    const unit = turnBase.units.find((u) => u.id === id);
    if (unit && isMouseUnit(unit.kind) && total >= unit.hp) killed++;
  }
  return killed;
}

/** Оглушения на льду за ход: каждое событие stunned. */
export function countIceStuns(events: readonly GameEvent[]): number {
  return events.filter((e) => e.type === 'stunned').length;
}

/** Прибавляет счётчики хода к забегу. Новый объект. */
export function recordEvents(run: RunState, turnBase: GameState, events: readonly GameEvent[]): RunState {
  return {
    ...run,
    counters: {
      miceKilled: run.counters.miceKilled + countMiceKilled(turnBase, events),
      iceStuns: run.counters.iceStuns + countIceStuns(events),
    },
  };
}

/**
 * Конец забега: записывает рекорд один раз. saveRecord передаётся извне
 * (localStorage живёт в src/storage). Для незавершённого забега ничего не
 * вызывает. Повторный вызов возвращает результат первого и не пишет второй раз.
 * Мутирует run: выставляет finished и finishResult.
 */
export function onRunFinished(
  run: RunState,
  saveRecord: (entry: { score: number; name: string }) => AddRecordResult,
): RunFinishResult {
  if (run.status !== 'won' && run.status !== 'lost') {
    return { status: null, score: run.score, record: undefined, recordsResult: undefined };
  }
  if (run.finished) {
    return run.finishResult ?? { status: run.status, score: run.score, record: undefined, recordsResult: undefined };
  }
  run.finished = true;
  const entry = { score: run.score, name: 'Щелкунчик' };
  const recordsResult = saveRecord(entry);
  const result: RunFinishResult = { status: run.status, score: run.score, record: entry, recordsResult };
  run.finishResult = result;
  return result;
}

/**
 * Завершает уровень. Выигранный уровень добавляет очки и переводит на следующий.
 * Проигрыш или победа на последнем уровне завершают забег и вызывают onFinished один раз.
 * Для уже завершённого забега возвращает его без изменений.
 */
export function finishLevel(
  run: RunState,
  levelState: GameState,
  levelResult: 'won' | 'lost',
  onFinished: (run: RunState) => void = noopFinished,
): RunState {
  if (run.status !== 'running') return run;

  if (levelResult === 'won') {
    const score = run.score + calculateScore({
      hearts: levelState.hearts,
      snowLeft: levelState.snow,
      miceKilled: run.counters.miceKilled,
      iceStuns: run.counters.iceStuns,
    });
    const idx = LEVELS.findIndex((l) => l.id === run.levelIndex);
    const next = LEVELS[idx + 1];
    if (next) {
      return { ...run, score, levelIndex: next.id, counters: { miceKilled: 0, iceStuns: 0 } };
    }
    const finished: RunState = { ...run, score, status: 'won', counters: { miceKilled: 0, iceStuns: 0 } };
    onFinished(finished);
    return finished;
  }

  const finished: RunState = { ...run, status: 'lost', counters: { miceKilled: 0, iceStuns: 0 } };
  onFinished(finished);
  return finished;
}

/** Открывает текущий уровень забега: строит состояние и спавнит волны первого хода. */
export function openLevel(run: RunState): LevelSession {
  const def = getLevelDef(run.levelIndex);
  const base = LevelLoader.load(run.levelIndex);
  const spawned = spawnDueWaves(base, def, NO_CARRY);
  return { run, def, state: spawned.state, carry: spawned.carry, turnBase: spawned.state };
}

/**
 * Обрабатывает итог хода: копит счётчики, проверяет исход уровня,
 * спавнит волны следующего хода или переводит забег дальше.
 *
 * endResult — результат endTurn. actionEvents — события действий игрока за ход
 * (ком, сугроб, толчок, снеговик), которые тоже могут убить мышь.
 * Если outcome === 'advance', вызывающий код открывает следующий уровень через openLevel.
 */
export function applyTurn(
  session: LevelSession,
  endResult: { state: GameState; events: GameEvent[] },
  actionEvents: readonly GameEvent[] = [],
  onFinished: (run: RunState) => void = noopFinished,
): AppliedTurn {
  if (session.run.status !== 'running') return { session, outcome: 'finished' };

  const run1 = recordEvents(session.run, session.turnBase, [...actionEvents, ...endResult.events]);
  const result = evaluateLevel(endResult.state, session.def);

  if (result === 'playing') {
    const spawned = spawnDueWaves(endResult.state, session.def, session.carry);
    return {
      session: { ...session, run: run1, state: spawned.state, carry: spawned.carry, turnBase: spawned.state },
      outcome: 'playing',
    };
  }

  const run2 = finishLevel(run1, endResult.state, result, onFinished);
  return {
    session: { ...session, run: run2, state: endResult.state },
    outcome: run2.status === 'running' ? 'advance' : 'finished',
  };
}

