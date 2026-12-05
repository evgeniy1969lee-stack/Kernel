// Решатель выигрышных ходов. Не запускается в обычном npm test.
// Перегенерация fixtures:  REGEN_SOLUTIONS=1 npx vitest run tests/solver.test.ts
// Использует те же функции, что сцена и тесты: действия, endTurn, applyTurn, спавн волн.
// Поиск лучом (beam search) детерминирован: порядок перебора и сортировка фиксированы.

import { describe, it } from 'vitest';
import balance from '../src/data/balance.json';
import { buildSnowdrift, pushToIce, placeSnowman, rollSnowball } from '../src/game/actions';
import { LEVELS } from '../src/game/LevelLoader';
import { applyTurn, openLevel, startRun, type LevelSession } from '../src/game/RunState';
import { endTurn } from '../src/game/TurnManager';
import { hasPendingWaves } from '../src/game/waves';
import type { GameEvent, GameState, Pos } from '../src/game/types';

type Paid =
  | { kind: 'rollSnowball'; dir: { dx: -1 | 0 | 1; dy: -1 | 0 | 1 } }
  | { kind: 'buildSnowdrift'; pos: Pos }
  | { kind: 'placeSnowman'; pos: Pos };

export interface Step {
  push?: Pos;
  paid?: Paid;
}

/** Ширина луча. Фиксирована: от неё зависит результат решателя. */
const BEAM = 300;
const MAX_TURNS = 40;

const DIRS = [
  { dx: 0, dy: -1 },
  { dx: 0, dy: 1 },
  { dx: -1, dy: 0 },
  { dx: 1, dy: 0 },
] as const;

const MICE = new Set(['mouse', 'candleMouse', 'minerMouse']);

/** Применяет толчок и платное действие. null — ход недопустим. */
function applyStep(state: GameState, step: Step): { state: GameState; events: GameEvent[] } | null {
  let s = state;
  const events: GameEvent[] = [];
  if (step.push) {
    const r = pushToIce(s, step.push);
    if (!r.ok) return null;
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
    if (!r.ok) return null;
    s = r.state;
    events.push(...r.events);
  }
  return { state: s, events };
}

/** Все допустимые варианты хода: толчок (или нет) × платное действие (или нет). Порядок фиксирован. */
function candidateSteps(state: GameState): Step[] {
  const nut = state.units.find((u) => u.kind === 'nutcracker')!;
  const pushes: Array<Pos | undefined> = [undefined];
  for (const u of state.units) {
    if (MICE.has(u.kind) || u.kind === 'mouseKing') {
      if (Math.abs(u.pos.x - nut.pos.x) + Math.abs(u.pos.y - nut.pos.y) === 1) pushes.push(u.pos);
    }
  }
  const paids: Array<Paid | undefined> = [undefined];
  for (const dir of DIRS) paids.push({ kind: 'rollSnowball', dir });
  for (let y = 0; y < state.grid.height; y++) {
    for (let x = 0; x < state.grid.width; x++) {
      paids.push({ kind: 'buildSnowdrift', pos: { x, y } });
      paids.push({ kind: 'placeSnowman', pos: { x, y } });
    }
  }
  const out: Step[] = [];
  for (const push of pushes) for (const paid of paids) out.push({ push, paid });
  return out;
}

/** Эвристика (меньше — лучше): сердца важнее, затем король, мыши, отложенные волны, снег. */
function heuristic(s: LevelSession): number {
  const st = s.state;
  const king = st.units.find((u) => u.kind === 'mouseKing');
  const kingHp = king ? king.hp : 0;
  const mice = st.units.filter((u) => MICE.has(u.kind) && u.hp > 0).length;
  const snowmen = st.units.filter((u) => u.kind === 'snowman').length;
  return -st.hearts * 100 + kingHp * 60 + mice * 25 + s.carry.waiting.length * 10 - st.snow * 2 - snowmen * 5;
}

function stateKey(s: LevelSession): string {
  const st = s.state;
  return JSON.stringify([st.turn, st.hearts, st.snow, st.units, st.grid, s.carry.waiting.length]);
}

interface Node {
  session: LevelSession;
  steps: Step[];
  h: number;
}

/**
 * Ищет выигрышную последовательность для одного уровня (с нуля, отдельным забегом).
 * Возвращает ходы, после которых уровень засчитан как победа (applyTurn: advance или finished/won).
 */
export function solveLevel(levelId: number): Step[] | null {
  let beam: Node[] = [{ session: openLevel({ ...startRun(`solve-${levelId}`), levelIndex: levelId }), steps: [], h: 0 }];

  for (let depth = 0; depth < MAX_TURNS; depth++) {
    const next = new Map<string, Node>();
    for (const node of beam) {
      const st = node.session.state;
      for (const step of candidateSteps(st)) {
        const applied = applyStep(st, step);
        if (!applied) continue;
        const endRes = endTurn(applied.state, {
          snowmanDamage: balance.actions.placeSnowman.damage,
          hasPendingWaves: hasPendingWaves(applied.state, node.session.def, node.session.carry),
        });
        const turn = applyTurn(node.session, endRes, applied.events);
        const steps = [...node.steps, step];
        if (turn.outcome === 'advance') return steps;
        if (turn.outcome === 'finished') {
          // Последний уровень забега: победа засчитана, если забег won.
          if (turn.session.run.status === 'won') return steps;
          continue; // поражение
        }
        const cand: Node = { session: turn.session, steps, h: heuristic(turn.session) };
        const k = stateKey(turn.session);
        const prev = next.get(k);
        if (!prev || cand.h < prev.h) next.set(k, cand);
      }
    }
    // Сортировка стабильна: при равной эвристике сохраняется порядок вставки (детерминизм).
    beam = [...next.values()].sort((a, b) => a.h - b.h).slice(0, BEAM);
    if (beam.length === 0) return null;
  }
  return null;
}

// Node-модули подключаем без @types/node (зависимость не добавляем): имя модуля — строка,
// тип объявляем здесь. Тест идёт в Node через Vitest.
type FsLike = { writeFileSync: (file: unknown, data: string) => void };
const NODE_FS = 'node:fs';
const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};
const enabled = Boolean(env.REGEN_SOLUTIONS);

describe.skipIf(!enabled)('регенерация выигрышных ходов (REGEN_SOLUTIONS)', () => {
  it('находит решения для всех уровней и пишет tests/fixtures/solutions.json', async () => {
    const results: Record<string, Step[]> = {};
    const report: string[] = [];
    for (const lvl of LEVELS) {
      const t0 = Date.now();
      const steps = solveLevel(lvl.id);
      const ms = Date.now() - t0;
      if (!steps) throw new Error(`уровень ${lvl.id}: решение не найдено при BEAM=${BEAM}, MAX_TURNS=${MAX_TURNS}`);
      results[String(lvl.id)] = steps;
      report.push(`уровень ${lvl.id}: ${steps.length} ход(ов), ${ms} мс`);
      console.log(report[report.length - 1]);
    }
    const out = new URL('./fixtures/solutions.json', import.meta.url);
    const fs = (await import(/* @vite-ignore */ NODE_FS)) as FsLike;
    fs.writeFileSync(out, JSON.stringify(results, null, 2) + '\n');
    console.log(`записано: ${out.pathname}`);
  }, 3_600_000);
});
