import type { Dir } from '../../game/Grid';
import type { ActionKind } from '../../game/types';

export interface KeyboardInput {
  key: string;
  code: string;
  repeat?: boolean;
}

/** WASD двигает Щелкунчика. */
const MOVE_KEYS: Record<string, Dir> = {
  KeyW: { dx: 0, dy: -1 },
  KeyS: { dx: 0, dy: 1 },
  KeyA: { dx: -1, dy: 0 },
  KeyD: { dx: 1, dy: 0 },
};

/** Стрелки двигают курсор-прицел. */
const CURSOR_KEYS: Record<string, Dir> = {
  ArrowUp: { dx: 0, dy: -1 },
  ArrowDown: { dx: 0, dy: 1 },
  ArrowLeft: { dx: -1, dy: 0 },
  ArrowRight: { dx: 1, dy: 0 },
};

const ACTION_KEYS: Record<string, ActionKind> = {
  Digit1: 'rollSnowball', Numpad1: 'rollSnowball',
  Digit2: 'buildSnowdrift', Numpad2: 'buildSnowdrift',
  Digit3: 'pushToIce', Numpad3: 'pushToIce',
  Digit4: 'placeSnowman', Numpad4: 'placeSnowman',
};

/** Физические клавиши букв не зависят от раскладки. */
export function moveDirectionForKey(event: KeyboardInput): Dir | null {
  return MOVE_KEYS[event.code] ?? null;
}

/** Стрелки: сдвиг курсора-прицела на клетку. */
export function cursorDirectionForKey(event: KeyboardInput): Dir | null {
  return CURSOR_KEYS[event.code] ?? CURSOR_KEYS[event.key] ?? null;
}

/** Клавиши 1–4 выбирают действие. */
export function actionForKey(event: KeyboardInput): ActionKind | null {
  return ACTION_KEYS[event.code] ?? null;
}

/** Space и Enter применяют выбранное действие. */
export function isApplyKey(event: KeyboardInput): boolean {
  return event.code === 'Space' || event.code === 'Enter' || event.code === 'NumpadEnter' || event.key === ' ';
}

/** Клавиши, для которых нужно отключить прокрутку страницы. */
export function isGameKey(event: KeyboardInput): boolean {
  return (
    moveDirectionForKey(event) !== null ||
    cursorDirectionForKey(event) !== null ||
    isApplyKey(event) ||
    actionForKey(event) !== null
  );
}

/** Удерживаемые клавиши движения в порядке нажатия. */
export class HeldKeys {
  private readonly order: string[] = [];

  press(code: string): void {
    if (!MOVE_KEYS[code]) return;
    const i = this.order.indexOf(code);
    if (i >= 0) this.order.splice(i, 1);
    this.order.push(code);
  }

  release(code: string): void {
    const i = this.order.indexOf(code);
    if (i >= 0) this.order.splice(i, 1);
  }

  clear(): void {
    this.order.length = 0;
  }

  /** Направление последней нажатой из удерживаемых клавиш или null. */
  direction(): Dir | null {
    const last = this.order[this.order.length - 1];
    return last ? MOVE_KEYS[last]! : null;
  }
}
