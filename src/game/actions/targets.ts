// Единая точка применения действий к клетке-прицелу (курсор или тап). Без Phaser.
import type { Dir } from '../Grid';
import type { ActionKind, GameState, Pos } from '../types';
import { buildSnowdrift } from './buildSnowdrift';
import { type ActionResult, fail, getNutcracker } from './common';
import { placeSnowman } from './placeSnowman';
import { pushToIce } from './pushToIce';
import { rollSnowball } from './rollSnowball';

/** Направление кома к клетке-прицелу: по большей оси (при равенстве — по горизонтали). null — прицел на самом Щелкунчике. */
export function aimDirection(from: Pos, aim: Pos): Dir | null {
  const dx = aim.x - from.x;
  const dy = aim.y - from.y;
  if (dx === 0 && dy === 0) return null;
  if (Math.abs(dx) >= Math.abs(dy)) return { dx: dx > 0 ? 1 : -1, dy: 0 };
  return { dx: 0, dy: dy > 0 ? 1 : -1 };
}

/** Применяет действие к клетке. Ком: направление задаёт клетка-прицел, летит по прямой до препятствия или мыши. */
export function actionAt(state: GameState, kind: ActionKind, pos: Pos): ActionResult {
  const nut = getNutcracker(state);
  if (!nut) return fail('noHero');
  if (!state.grid.inBounds(pos.x, pos.y)) return fail('outOfField');
  switch (kind) {
    case 'rollSnowball': {
      const d = aimDirection(nut.pos, pos);
      return d ? rollSnowball(state, d) : fail('noDirection');
    }
    case 'buildSnowdrift':
      return buildSnowdrift(state, pos);
    case 'pushToIce':
      return pushToIce(state, pos);
    case 'placeSnowman':
      return placeSnowman(state, pos);
  }
}
