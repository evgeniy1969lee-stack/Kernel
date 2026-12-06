// Поставить снеговика: 3 снега, перезарядка 10 с, максимум 2 на уровень.
import balance from '../../data/balance.json';
import type { GameState, Pos } from '../types';
import { makeUnit } from '../units';
import { isBuildable } from './buildSnowdrift';
import { type ActionResult, fail, nextId, pay, unavailableReason } from './common';

const CFG = balance.actions.placeSnowman;

export function placeSnowman(state: GameState, pos: Pos): ActionResult {
  const reason = unavailableReason(state, 'placeSnowman');
  if (reason) return fail(reason);
  const bad = isBuildable(state, pos, CFG.range);
  if (bad) return fail(bad);
  const snowman = makeUnit(nextId(state, 'snowman'), 'snowman', pos, 1);
  snowman.timerMs = CFG.attackEveryMs;
  state.units.push(snowman);
  state.snowmenPlaced++;
  pay(state, 'placeSnowman');
  return { ok: true, events: [{ type: 'snowmanPlaced', unitId: snowman.id, pos: { ...pos } }] };
}
