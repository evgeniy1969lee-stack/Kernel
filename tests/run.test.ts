import { describe, expect, it, vi } from 'vitest';
import { LEVELS } from '../src/game/LevelLoader';
import { applyTick, evaluateLevel, finishLevel, onRunFinished, openLevel, startRun } from '../src/game/RunState';
import { calculateScore } from '../src/game/score';
import { TICK_MS, tick } from '../src/game/tick';
import type { GameEvent } from '../src/game/types';
import { botAct } from './helpers/bot';

const ids = LEVELS.map((l) => l.id);

describe('забег', () => {
  it('начинается с уровня 1 без очков', () => {
    const run = startRun('r');
    expect(run.levelIndex).toBe(ids[0]);
    expect(run.score).toBe(0);
    expect(run.status).toBe('running');
  });

  it('победа переводит на следующий уровень и начисляет очки; на последнем завершает забег один раз', () => {
    let session = openLevel(startRun('r'));
    const onFinished = vi.fn();
    const saved = vi.fn(() => ({ qualified: true, available: true, entries: [] }) as never);
    for (let level = 0; level < ids.length; level++) {
      expect(session.def.id).toBe(ids[level]);
      const events: GameEvent[] = [];
      while (session.state.status === 'playing') {
        botAct(session.state);
        events.push(...tick(session.state, TICK_MS));
      }
      const applied = applyTick(session, events, onFinished);
      expect(applied.outcome).toBe(level === ids.length - 1 ? 'finished' : 'advance');
      if (applied.outcome === 'advance') session = openLevel(applied.session.run);
      else session = applied.session;
    }
    expect(session.run.status).toBe('won');
    expect(session.run.score).toBeGreaterThan(0);
    expect(onFinished).toHaveBeenCalledTimes(1);
    const first = onRunFinished(session.run, saved);
    const second = onRunFinished(session.run, saved);
    expect(saved).toHaveBeenCalledTimes(1);
    expect(second).toBe(first);
  });

  it('очки считаются по сердцам, снегу, убитым мышам и оглушениям', () => {
    const session = openLevel(startRun('r'));
    session.state.hearts = 3;
    session.state.snow = 5;
    const run = { ...session.run, counters: { miceKilled: 4, iceStuns: 2 } };
    const next = finishLevel(run, session.state, 'won');
    expect(next.score).toBe(calculateScore({ hearts: 3, snowLeft: 5, miceKilled: 4, iceStuns: 2 }));
  });

  it('поражение завершает забег; minHeartsToWin превращает победу в поражение', () => {
    const lost = finishLevel(startRun('r'), openLevel(startRun('r')).state, 'lost');
    expect(lost.status).toBe('lost');
    const s3 = openLevel({ ...startRun('r'), levelIndex: 3 });
    s3.state.status = 'won';
    s3.state.hearts = 1;
    expect(evaluateLevel(s3.state, s3.def)).toBe('lost');
    s3.state.hearts = 2;
    expect(evaluateLevel(s3.state, s3.def)).toBe('won');
  });

  it('счётчики убитых мышей и оглушений копятся из событий (Король не считается)', () => {
    const session = openLevel(startRun('r'));
    const pos = { x: 0, y: 0 };
    const events: GameEvent[] = [
      { type: 'hit', unitId: 'a', kind: 'mouse', damage: 1, killed: true, pos },
      { type: 'hit', unitId: 'b', kind: 'candleMouse', damage: 1, killed: false, pos },
      { type: 'hit', unitId: 'k', kind: 'mouseKing', damage: 2, killed: true, pos },
      { type: 'stunned', unitId: 'a', ms: 2000 },
    ];
    session.state.status = 'playing';
    const applied = applyTick(session, events);
    expect(applied.session.run.counters).toEqual({ miceKilled: 1, iceStuns: 1 });
  });
});
