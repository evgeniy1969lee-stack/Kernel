// Поставить снеговика (задача C3). 3 снега, максимум 2 на уровень.
// Атаку в ходе выполняет TurnManager (C4), здесь только установка.

import balance from '../../data/balance.json';
import type { GameState, Pos, Unit } from '../types';
import { type ActionResult, checkPaid, fail, isBlockedTile, nextId, unitAt } from './common';

const COST = balance.actions.placeSnowman.cost;
const MAX_PER_LEVEL = balance.actions.placeSnowman.maxPerLevel;

export function placeSnowman(state: GameState, pos: Pos): ActionResult {
  const blocked = checkPaid(state, COST);
  if (blocked) return blocked;

  const count = state.units.filter((u) => u.kind === 'snowman').length;
  if (count >= MAX_PER_LEVEL) return fail(`лимит снеговиков на уровень: ${MAX_PER_LEVEL}`);

  if (!state.grid.inBounds(pos.x, pos.y)) return fail('клетка вне поля');
  const tile = state.grid.get(pos.x, pos.y);
  if (isBlockedTile(tile) || tile.kind === 'nora') return fail('здесь снеговика не поставить');
  if (unitAt(state.units, pos)) return fail('клетка занята');

  const snowman: Unit = {
    id: nextId(state, 'snowman'),
    kind: 'snowman',
    pos,
    hp: 1,
    stunned: 0,
  };

  return {
    ok: true,
    state: {
      ...state,
      units: [...state.units, snowman],
      snow: state.snow - COST,
      actionsUsedThisTurn: true,
    },
    events: [],
  };
}
