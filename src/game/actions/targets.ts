// Единая точка применения действий: по цели-клетке (тап) и «вперёд» (клавиша Space).
import type { ActionKind, GameState, Pos } from '../types';
import { dirBetween, isEnemy, samePos } from '../units';
import { buildSnowdrift } from './buildSnowdrift';
import { type ActionResult, fail, getNutcracker } from './common';
import { placeSnowman } from './placeSnowman';
import { pushToIce } from './pushToIce';
import { rollSnowball } from './rollSnowball';

/** Применяет действие к клетке. Для кома направление берётся от Щелкунчика к клетке. */
export function actionAt(state: GameState, kind: ActionKind, pos: Pos): ActionResult {
  const nut = getNutcracker(state);
  if (!nut) return fail('на поле нет Щелкунчика');
  switch (kind) {
    case 'rollSnowball': {
      const d = dirBetween(nut.pos, pos);
      if (d.dx !== 0 && d.dy !== 0) return fail('только по прямой');
      return rollSnowball(state, d);
    }
    case 'buildSnowdrift':
      return buildSnowdrift(state, pos);
    case 'pushToIce':
      return pushToIce(state, pos);
    case 'placeSnowman':
      return placeSnowman(state, pos);
  }
}

/** Применяет действие «вперёд»: по взгляду Щелкунчика (клавиатура). Толчок ищет мышь рядом. */
export function actionFacing(state: GameState, kind: ActionKind): ActionResult {
  const nut = getNutcracker(state);
  if (!nut) return fail('на поле нет Щелкунчика');
  const ahead = { x: nut.pos.x + nut.dir.dx, y: nut.pos.y + nut.dir.dy };
  if (kind === 'rollSnowball') return rollSnowball(state, nut.dir);
  if (kind === 'pushToIce') {
    const neighbors = [ahead, ...state.grid.neighbors(nut.pos.x, nut.pos.y).filter((p) => !samePos(p, ahead))];
    const target = neighbors.find((p) => state.units.some((u) => isEnemy(u.kind) && samePos(u.pos, p)));
    return target ? pushToIce(state, target) : fail('рядом нет мыши');
  }
  return kind === 'buildSnowdrift' ? buildSnowdrift(state, ahead) : placeSnowman(state, ahead);
}
