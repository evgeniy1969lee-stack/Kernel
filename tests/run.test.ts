import { describe, it, expect, vi } from 'vitest';
import { Grid } from '../src/game/Grid';
import { LEVELS } from '../src/game/LevelLoader';
import {
  applyTurn,
  countMiceKilled,
  evaluateLevel,
  finishLevel,
  onRunFinished,
  openLevel,
  startRun,
  type LevelSession,
  type RunState,
} from '../src/game/RunState';
import { calculateScore } from '../src/game/score';
import type { GameEvent, GameState } from '../src/game/types';

const ids = LEVELS.map((l) => l.id);
const LAST = ids[ids.length - 1]!;

function stateWith(overrides: Partial<GameState>): GameState {
  return {
    levelId: '1',
    turn: 3,
    snow: 2,
    hearts: 4,
    units: [],
    grid: Grid.create(3, 3, () => ({ kind: 'path', snowdrift: null })),
    actionsUsedThisTurn: false,
    pushUsedThisTurn: false,
    score: 0,
    status: 'playing',
    ...overrides,
  };
}

describe('startRun', () => {
  it('начинается с первого уровня и нулевых очков', () => {
    const run = startRun('r1');
    expect(run.levelIndex).toBe(ids[0]);
    expect(run.levelsTotal).toBe(LEVELS.length);
    expect(run.score).toBe(0);
    expect(run.status).toBe('running');
    expect(run.runId).toBe('r1');
    expect(run.finished).toBe(false);
  });

  it('runId по умолчанию уникален', () => {
    expect(startRun().runId).not.toBe(startRun().runId);
  });
});

describe('finishLevel', () => {
  it('победа на уровне 1 поднимает levelIndex до 2 и добавляет очки', () => {
    const run = startRun('r');
    const st = stateWith({ hearts: 3, snow: 5 });
    const onFinished = vi.fn();
    const next = finishLevel(run, st, 'won', onFinished);
    expect(next.levelIndex).toBe(ids[1]);
    expect(next.status).toBe('running');
    expect(next.score).toBe(calculateScore({ hearts: 3, snowLeft: 5, miceKilled: 0, iceStuns: 0 }));
    expect(onFinished).not.toHaveBeenCalled();
  });

  it('победа на последнем уровне → status won и onFinished один раз', () => {
    const run = { ...startRun('r'), levelIndex: LAST };
    const onFinished = vi.fn();
    const done = finishLevel(run, stateWith({}), 'won', onFinished);
    expect(done.status).toBe('won');
    expect(onFinished).toHaveBeenCalledTimes(1);
    expect(onFinished).toHaveBeenCalledWith(done);
  });

  it('поражение → status lost и onFinished вызван один раз', () => {
    const run = startRun('r');
    const onFinished = vi.fn();
    const done = finishLevel(run, stateWith({ hearts: 0, status: 'lost' }), 'lost', onFinished);
    expect(done.status).toBe('lost');
    expect(onFinished).toHaveBeenCalledTimes(1);
  });

  it('повторный вызов на завершённом забеге ничего не меняет и не вызывает хук', () => {
    const onFinished = vi.fn();
    const done = finishLevel(startRun('r'), stateWith({}), 'lost', onFinished);
    const again = finishLevel(done, stateWith({}), 'won', onFinished);
    expect(again).toBe(done);
    expect(onFinished).toHaveBeenCalledTimes(1);
  });

  it('проигрыш не добавляет очки', () => {
    const done = finishLevel(startRun('r'), stateWith({ hearts: 2 }), 'lost', () => {});
    expect(done.score).toBe(0);
  });

  it('счётчики уровня сбрасываются при переходе', () => {
    const run = { ...startRun('r'), counters: { miceKilled: 3, iceStuns: 2 } };
    const next = finishLevel(run, stateWith({}), 'won');
    expect(next.counters).toEqual({ miceKilled: 0, iceStuns: 0 });
  });

  it('очки уровня считаются через calculateScore с накопленными счётчиками', () => {
    const run = { ...startRun('r'), counters: { miceKilled: 2, iceStuns: 1 } };
    const next = finishLevel(run, stateWith({ hearts: 4, snow: 8 }), 'won');
    expect(next.score).toBe(calculateScore({ hearts: 4, snowLeft: 8, miceKilled: 2, iceStuns: 1 }));
  });
});

describe('evaluateLevel: минимум сердец на уровне 3', () => {
  const def3 = LEVELS.find((l) => l.id === 3)!;

  it('уровень 3 с 2 сердцами и победой → won', () => {
    expect(evaluateLevel(stateWith({ hearts: 2, status: 'won' }), def3)).toBe('won');
  });

  it('уровень 3 с 1 сердцем и формальной победой → lost', () => {
    expect(evaluateLevel(stateWith({ hearts: 1, status: 'won' }), def3)).toBe('lost');
  });

  it('уровень без minHeartsToWin: победа с 1 сердцем засчитывается', () => {
    const def1 = LEVELS.find((l) => l.id === 1)!;
    expect(def1.minHeartsToWin).toBeUndefined();
    expect(evaluateLevel(stateWith({ hearts: 1, status: 'won' }), def1)).toBe('won');
  });

  it('статус playing → playing, lost → lost', () => {
    expect(evaluateLevel(stateWith({}), def3)).toBe('playing');
    expect(evaluateLevel(stateWith({ status: 'lost' }), def3)).toBe('lost');
  });
});

describe('счётчики очков из событий', () => {
  const base = stateWith({
    units: [
      { id: 'm1', kind: 'mouse', pos: { x: 0, y: 0 }, hp: 1, stunned: 0 },
      { id: 'c1', kind: 'candleMouse', pos: { x: 1, y: 0 }, hp: 2, stunned: 0 },
      { id: 'k', kind: 'mouseKing', pos: { x: 2, y: 2 }, hp: 5, stunned: 0 },
    ],
  });

  it('мышь с hp 1 и hit → убита', () => {
    const ev: GameEvent[] = [{ type: 'hit', unitId: 'm1', damage: 1 }];
    expect(countMiceKilled(base, ev)).toBe(1);
  });

  it('мышь с hp 2 и одним ударом 1 → не убита, два удара (в сумме) → убита', () => {
    expect(countMiceKilled(base, [{ type: 'hit', unitId: 'c1', damage: 1 }])).toBe(0);
    expect(
      countMiceKilled(base, [
        { type: 'hit', unitId: 'c1', damage: 1 },
        { type: 'hit', unitId: 'c1', damage: 1 },
      ]),
    ).toBe(1);
  });

  it('король не считается убитой мышью', () => {
    expect(countMiceKilled(base, [{ type: 'hit', unitId: 'k', damage: 5 }])).toBe(0);
  });

  it('мышь, которой нет на начало хода, не считается', () => {
    expect(countMiceKilled(base, [{ type: 'hit', unitId: 'ghost', damage: 9 }])).toBe(0);
  });
});

describe('applyTurn', () => {
  it('поражение → finished, onFinished вызван один раз', () => {
    const session: LevelSession = openLevel(startRun('r'));
    const onFinished = vi.fn();
    const lost = stateWith({ hearts: 0, status: 'lost' });
    const r = applyTurn(session, { state: lost, events: [{ type: 'lose' }] }, [], onFinished);
    expect(r.outcome).toBe('finished');
    expect(r.session.run.status).toBe('lost');
    expect(onFinished).toHaveBeenCalledTimes(1);
  });

  it('уровень 3 с 1 сердцем и формальной победой → finished lost (не advance)', () => {
    const run = { ...startRun('r'), levelIndex: 3 };
    const session = openLevel(run);
    const won = stateWith({ hearts: 1, status: 'won' });
    const r = applyTurn(session, { state: won, events: [{ type: 'win' }] }, [], () => {});
    expect(r.session.run.status).toBe('lost');
    expect(r.outcome).toBe('finished');
  });

  it('продолжающийся ход → playing, спавн следующего хода', () => {
    const session = openLevel({ ...startRun('r'), levelIndex: 1 });
    const cont = { ...session.state, turn: 2 };
    const r = applyTurn(session, { state: cont, events: [] });
    expect(r.outcome).toBe('playing');
    // На уровне 1 волны только на ходу 1, поэтому после хода 2 юнитов не прибавилось.
    expect(r.session.state.units).toHaveLength(session.state.units.length);
  });
});

describe('полный забег L1→L5', () => {
  it('startRun → уровни по порядку → won, onFinished один раз (через finishLevel)', () => {
    const onFinished = vi.fn();
    let run = startRun('full');
    for (const id of ids) {
      expect(run.levelIndex).toBe(id);
      const st = stateWith({ hearts: 4, snow: 8 });
      run = finishLevel(run, st, 'won', onFinished);
    }
    expect(run.status).toBe('won');
    expect(run.score).toBeGreaterThan(0);
    expect(onFinished).toHaveBeenCalledTimes(1);
  });
});

describe('очки при поражении (решение лида: пройденные уровни сохраняются)', () => {
  const full = (hearts = 4, snow = 8) => stateWith({ hearts, snow });

  it('поражение на уровне 3 после побед на 1 и 2: score = сумма уровней 1 и 2, не 0', () => {
    let run = startRun('lose3');
    run = finishLevel(run, full(4, 8), 'won');
    run = finishLevel(run, full(4, 8), 'won');
    expect(run.levelIndex).toBe(ids[2]);
    const expected = run.score;
    expect(expected).toBeGreaterThan(0);

    const lost = finishLevel(run, full(0, 0), 'lost');
    expect(lost.status).toBe('lost');
    expect(lost.score).toBe(expected);
    expect(lost.score).toBe(
      calculateScore({ hearts: 4, snowLeft: 8, miceKilled: 0, iceStuns: 0 }) * 2,
    );
  });

  it('поражение на уровне 1: score = 0', () => {
    const lost = finishLevel(startRun('lose1'), full(0, 0), 'lost');
    expect(lost.score).toBe(0);
    expect(lost.status).toBe('lost');
  });

  it('очки проигранного уровня не начисляются, даже при счётчиках', () => {
    const run = { ...startRun('lvl'), counters: { miceKilled: 5, iceStuns: 5 } };
    const lost = finishLevel(run, full(4, 8), 'lost');
    expect(lost.score).toBe(0);
  });

  it('onRunFinished при поражении вызван один раз и получает итоговый score', () => {
    let run = finishLevel(startRun('hook-lose'), full(4, 8), 'won');
    const onFinished = vi.fn();
    const lost = finishLevel(run, full(0, 0), 'lost', onFinished);
    expect(onFinished).toHaveBeenCalledTimes(1);
    expect(onFinished.mock.calls[0]![0]).toEqual(lost);
    expect(onFinished.mock.calls[0]![0].score).toBe(run.score);
  });

  it('onRunFinished при победе вызван один раз и получает score всех пяти уровней', () => {
    let run = startRun('hook-win');
    const onFinished = vi.fn();
    for (const id of ids) {
      run = finishLevel(run, full(4, 8), 'won', id === LAST ? onFinished : () => {});
    }
    expect(onFinished).toHaveBeenCalledTimes(1);
    const total = calculateScore({ hearts: 4, snowLeft: 8, miceKilled: 0, iceStuns: 0 }) * ids.length;
    expect(run.score).toBe(total);
    expect(onFinished.mock.calls[0]![0].score).toBe(total);
  });

  it('победа на 5 уровнях: score = сумма всех пяти', () => {
    let run = startRun('sum5');
    for (const _ of ids) run = finishLevel(run, full(3, 6), 'won');
    expect(run.status).toBe('won');
    expect(run.score).toBe(
      ids.length * calculateScore({ hearts: 3, snowLeft: 6, miceKilled: 0, iceStuns: 0 }),
    );
  });
});

describe('onRunFinished: запись рекорда', () => {
  const full = () => stateWith({ hearts: 4, snow: 8 });
  const okRecords = () => ({ qualified: true, records: [{ score: 1 }], available: true });

  function wonRun(): RunState {
    let run = startRun('rec-win');
    for (const _ of ids) run = finishLevel(run, full(), 'won');
    return run;
  }

  function lostRun(): RunState {
    return finishLevel(finishLevel(startRun('rec-lose'), full(), 'won'), full(), 'lost');
  }

  it('победа: saveRecord вызван ровно один раз с score = run.score', () => {
    const run = wonRun();
    const save = vi.fn(okRecords);
    const r = onRunFinished(run, save);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith({ score: run.score, name: 'Щелкунчик' });
    expect(r.status).toBe('won');
    expect(r.score).toBe(run.score);
    expect(r.record).toEqual({ score: run.score, name: 'Щелкунчик' });
    expect(r.recordsResult).toEqual(okRecords());
    expect(run.finished).toBe(true);
  });

  it('поражение: saveRecord вызван ровно один раз, score = сумма пройденных уровней', () => {
    const run = lostRun();
    const save = vi.fn(okRecords);
    const r = onRunFinished(run, save);
    expect(save).toHaveBeenCalledTimes(1);
    expect(run.score).toBe(calculateScore({ hearts: 4, snowLeft: 8, miceKilled: 0, iceStuns: 0 }));
    expect(save).toHaveBeenCalledWith({ score: run.score, name: 'Щелкунчик' });
    expect(r.status).toBe('lost');
    expect(r.score).toBe(run.score);
  });

  it('повторный вызов: saveRecord второй раз не вызывается, результат тот же объект', () => {
    const run = wonRun();
    const first = vi.fn(okRecords);
    const r1 = onRunFinished(run, first);
    const second = vi.fn(okRecords);
    const r2 = onRunFinished(run, second);
    expect(second).not.toHaveBeenCalled();
    expect(first).toHaveBeenCalledTimes(1);
    expect(r2).toBe(r1);
  });

  it('незавершённый забег: saveRecord не вызывается, status null', () => {
    const run = finishLevel(startRun('rec-running'), full(), 'won');
    expect(run.status).toBe('running');
    const save = vi.fn(okRecords);
    const r = onRunFinished(run, save);
    expect(save).not.toHaveBeenCalled();
    expect(r).toEqual({ status: null, score: run.score, record: undefined, recordsResult: undefined });
  });

  it('поражение на уровне 1: score = 0, запись 0 очков сохраняется один раз', () => {
    const run = finishLevel(startRun('rec-lose1'), full(), 'lost');
    const save = vi.fn(okRecords);
    const r = onRunFinished(run, save);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith({ score: 0, name: 'Щелкунчик' });
    expect(r.score).toBe(0);
    expect(r.status).toBe('lost');
  });
});
