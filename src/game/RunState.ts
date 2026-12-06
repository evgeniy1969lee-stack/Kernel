// Забег (задача C5): уровни по порядку, очки, итог. Чистая логика, без Phaser.

import { DEFAULT_SEED, getLevelDef, LEVELS, LevelLoader, type LevelDef } from './LevelLoader';
import { calculateScore } from './score';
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

/** Сессия одного уровня: всё, что нужно для игры. Не содержит Phaser-объектов. */
export interface LevelSession {
  run: RunState;
  def: LevelDef;
  state: GameState;
}

export type TickOutcome = 'playing' | 'advance' | 'finished';

export interface AppliedTick {
  session: LevelSession;
  outcome: TickOutcome;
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

/** Убитые мыши по событиям. Король не входит в miceKilled. */
export function countMiceKilled(events: readonly GameEvent[]): number {
  return events.filter((e) => e.type === 'hit' && e.killed && e.kind !== 'mouseKing').length;
}

/** Оглушения (лёд, толчок): каждое событие stunned. */
export function countIceStuns(events: readonly GameEvent[]): number {
  return events.filter((e) => e.type === 'stunned').length;
}

/** Прибавляет счётчики шага к забегу. Новый объект. */
export function recordEvents(run: RunState, events: readonly GameEvent[]): RunState {
  return {
    ...run,
    counters: {
      miceKilled: run.counters.miceKilled + countMiceKilled(events),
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

/** Открывает текущий уровень забега. Seed делает прохождение воспроизводимым. */
export function openLevel(run: RunState, seed: number = DEFAULT_SEED): LevelSession {
  const def = getLevelDef(run.levelIndex);
  return { run, def, state: LevelLoader.load(run.levelIndex, seed + run.levelIndex) };
}

/**
 * Обрабатывает события шагов tick: копит счётчики и проверяет исход уровня.
 * Пока уровень идёт, возвращает 'playing'. При победе/поражении переводит забег дальше:
 * 'advance' — открыть следующий уровень через openLevel, 'finished' — забег закончен.
 */
export function applyTick(
  session: LevelSession,
  events: readonly GameEvent[],
  onFinished: (run: RunState) => void = noopFinished,
): AppliedTick {
  if (session.run.status !== 'running') return { session, outcome: 'finished' };

  const run1 = recordEvents(session.run, events);
  const result = evaluateLevel(session.state, session.def);

  if (result === 'playing') {
    return { session: { ...session, run: run1 }, outcome: 'playing' };
  }

  const run2 = finishLevel(run1, session.state, result, onFinished);
  return { session: { ...session, run: run2 }, outcome: run2.status === 'running' ? 'advance' : 'finished' };
}
