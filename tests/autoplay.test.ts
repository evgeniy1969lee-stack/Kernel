// Главная приёмка C5: выигрышные последовательности ходов по всем уровням.
// Ходы проигрываются теми же функциями, что и сцена: действия, endTurn и applyTurn.
import { describe, it, expect, vi } from 'vitest';
import solutionsJson from './fixtures/solutions.json';
import balance from '../src/data/balance.json';
import { buildSnowdrift, pushToIce, placeSnowman, rollSnowball } from '../src/game/actions';
import { LEVELS } from '../src/game/LevelLoader';
import { applyTurn, openLevel, startRun, type LevelSession, type RunState } from '../src/game/RunState';
import { endTurn } from '../src/game/TurnManager';
import { hasPendingWaves } from '../src/game/waves';
import type { GameEvent, GameState, Pos } from '../src/game/types';

type Paid =
  | { kind: 'rollSnowball'; dir: { dx: -1 | 0 | 1; dy: -1 | 0 | 1 } }
  | { kind: 'buildSnowdrift'; pos: Pos }
  | { kind: 'placeSnowman'; pos: Pos };

interface Step {
  push?: Pos;
  paid?: Paid;
}

const solutions = solutionsJson as unknown as Record<string, Step[]>;

/** Выполняет один ход игрока: свободный толчок, затем платное действие. Возвращает события и состояние. */
function playerActions(state: GameState, step: Step): { ok: true; state: GameState; events: GameEvent[] } | { ok: false; reason: string } {
  let s = state;
  const events: GameEvent[] = [];
  if (step.push) {
    const r = pushToIce(s, step.push);
    if (!r.ok) return { ok: false, reason: `толчок: ${r.reason}` };
    s = r.state;
    events.push(...r.events);
  }
  if (step.paid) {
    const p = step.paid;
    const r =
      p.kind === 'rollSnowball'
        ? rollSnowball(s, p.dir)
        : p.kind === 'buildSnowdrift'
          ? buildSnowdrift(s, p.pos)
          : placeSnowman(s, p.pos);
    if (!r.ok) return { ok: false, reason: `${p.kind}: ${r.reason}` };
    s = r.state;
    events.push(...r.events);
  }
  return { ok: true, state: s, events };
}

/** Играет один уровень по решению. Возвращает сессию после последнего хода и итог. */
function playLevel(run: RunState, levelId: number): { session: LevelSession; outcome: string } {
  const steps = solutions[String(levelId)];
  expect(steps, `нет решения для уровня ${levelId}`).toBeDefined();
  expect(steps!.length).toBeGreaterThan(0);

  let session = openLevel({ ...run, levelIndex: levelId });
  let outcome = 'playing';
  for (let i = 0; i < steps!.length; i++) {
    const step = steps![i]!;
    const acted = playerActions(session.state, step);
    expect(acted.ok, `уровень ${levelId}, ход ${i + 1}: ${!acted.ok ? acted.reason : ''}`).toBe(true);
    if (!acted.ok) throw new Error('unreachable');

    const endResult = endTurn(acted.state, {
      snowmanDamage: balance.actions.placeSnowman.damage,
      hasPendingWaves: hasPendingWaves(acted.state, session.def, session.carry),
    });
    const applied = applyTurn(session, endResult, acted.events);
    outcome = applied.outcome;
    session = applied.session;

    const last = i === steps!.length - 1;
    if (last) {
      expect(outcome, `уровень ${levelId}: последний ход должен завершить уровень победой`).not.toBe('playing');
    } else {
      expect(outcome, `уровень ${levelId}: уровень закончился раньше последнего хода (ход ${i + 1})`).toBe('playing');
    }
  }
  return { session, outcome };
}

describe('выигрышные последовательности по уровням', () => {
  it.each(LEVELS.map((l) => [l.id]))('уровень %i выигрывается по решению из fixtures', (id) => {
    const run = startRun(`level-${id}`);
    const { session, outcome } = playLevel(run, id);
    expect(outcome).not.toBe('playing');
    // Проигрыш обозначил бы забег lost. Здесь забег должен быть жив (или won на последнем уровне).
    expect(session.run.status).not.toBe('lost');
    expect(session.state.status).toBe('won');
  });

  it('уровень 3: решение оставляет не меньше minHeartsToWin сердец', () => {
    const { session } = playLevel(startRun('l3'), 3);
    expect(session.state.hearts).toBeGreaterThanOrEqual(2);
  });
});

describe('полный забег L1→L5 через RunState', () => {
  it('забег завершается won, onFinished вызывается один раз', () => {
    const onFinished = vi.fn();
    let run = startRun('full-run');
    const ids = LEVELS.map((l) => l.id);

    for (const id of ids) {
      const steps = solutions[String(id)]!;
      let session = openLevel({ ...run, levelIndex: id });
      let outcome = 'playing';
      for (const step of steps) {
        const acted = playerActions(session.state, step);
        expect(acted.ok).toBe(true);
        if (!acted.ok) throw new Error('unreachable');
        const endResult = endTurn(acted.state, {
          snowmanDamage: balance.actions.placeSnowman.damage,
          hasPendingWaves: hasPendingWaves(acted.state, session.def, session.carry),
        });
        const applied = applyTurn(session, endResult, acted.events, onFinished);
        outcome = applied.outcome;
        session = applied.session;
        if (outcome !== 'playing') break;
      }
      expect(outcome, `уровень ${id}`).not.toBe('playing');
      run = session.run;
      if (id !== ids[ids.length - 1]) {
        expect(run.status).toBe('running');
        expect(outcome).toBe('advance');
      }
    }

    expect(run.status).toBe('won');
    expect(run.score).toBeGreaterThan(0);
    expect(onFinished).toHaveBeenCalledTimes(1);
  });
});
