import balance from '../../data/balance.json';
import type { GameEvent, GameState, Pos, Unit } from '../types';
import { findNoraPositions, posKey } from './pathfinding';
import type { StepResult } from './moveMice';

export function findMouseKing(state: GameState): Unit | null {
  return state.units.find((u) => u.kind === 'mouseKing' && u.hp > 0) ?? null;
}

/**
 * Множитель урона по Мышиному Королю (C3 может использовать при расчёте урона).
 * Если Король оглушён и в balance.json включён doubleDamageWhenStunned — возвращает 2.
 */
export function getKingDamageMultiplier(king: Unit): number {
  if (
    king.kind === 'mouseKing' &&
    balance.king.doubleDamageWhenStunned &&
    king.stunned > 0
  ) {
    return 2;
  }
  return 1;
}

function pickSummonNora(state: GameState): Pos | null {
  const noras = findNoraPositions(state.grid);
  if (noras.length === 0) return null;

  const occupied = new Set(state.units.map((u) => posKey(u.pos)));
  const freeNora = noras.find((pos) => !occupied.has(posKey(pos)));
  return freeNora ?? noras[0]!;
}

/**
 * Чистая (иммутабельная) версия хода Мышиного Короля.
 * Каждые `balance.king.summonEveryTurns` ходов призывает обычную мышь из норы.
 * Если Король оглушён (`stunned > 0`), призыв пропускается, а `stunned` уменьшается на 1.
 */
export function stepKingTurn(state: GameState): StepResult {
  const kingIndex = state.units.findIndex((u) => u.kind === 'mouseKing' && u.hp > 0);
  if (kingIndex === -1) {
    return { state, events: [] };
  }

  const nextUnits = state.units.map((u) => ({ ...u, pos: { ...u.pos } }));
  const king = nextUnits[kingIndex]!;

  if (king.stunned > 0) {
    king.stunned -= 1;
    return {
      state: { ...state, units: nextUnits },
      events: [],
    };
  }

  const interval = balance.king.summonEveryTurns;
  const shouldSummon = state.turn > 0 && state.turn % interval === 0;
  if (!shouldSummon) {
    return {
      state: { ...state, units: nextUnits },
      events: [],
    };
  }

  const spawnPos = pickSummonNora(state);
  if (!spawnPos) {
    return {
      state: { ...state, units: nextUnits },
      events: [],
    };
  }

  const existingSummons = nextUnits.filter((u) => u.id.startsWith('king-mouse-')).length;
  const newMouse: Unit = {
    id: `king-mouse-${state.turn}-${existingSummons + 1}`,
    kind: 'mouse',
    pos: { ...spawnPos },
    hp: balance.mice.normal.hp,
    stunned: 0,
  };

  nextUnits.push(newMouse);

  return {
    state: { ...state, units: nextUnits },
    events: [{ type: 'summon', unitId: newMouse.id, pos: { ...spawnPos } }],
  };
}

/**
 * Экспорт для TurnManager (C4): выполняет ход Мышиного Короля,
 * обновляет `state.units` и возвращает события хода.
 */
export function kingTurn(state: GameState): GameEvent[] {
  const result = stepKingTurn(state);
  state.units = result.state.units;
  return result.events;
}
