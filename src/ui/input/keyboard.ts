import type { Pos } from '../../game/types';

export interface KeyboardInput {
  key: string;
  code: string;
  repeat: boolean;
}

export type KeyboardCommand = { type: 'move'; delta: Pos } | { type: 'confirm' } | { type: 'endTurn' };

/** Physical letter keys stay in the same place across keyboard layouts. */
export function keyboardCommand(event: KeyboardInput): KeyboardCommand | null {
  const directions: Record<string, Pos> = {
    ArrowUp: { x: 0, y: -1 }, KeyW: { x: 0, y: -1 },
    ArrowDown: { x: 0, y: 1 }, KeyS: { x: 0, y: 1 },
    ArrowLeft: { x: -1, y: 0 }, KeyA: { x: -1, y: 0 },
    ArrowRight: { x: 1, y: 0 }, KeyD: { x: 1, y: 0 },
  };
  const delta = directions[event.code] ?? directions[event.key];
  if (delta) return { type: 'move', delta };
  if (event.repeat) return null;
  if (event.code === 'Enter' || event.code === 'NumpadEnter' || event.code === 'Space' || event.key === 'Enter' || event.key === ' ') return { type: 'confirm' };
  if (event.code === 'KeyE') return { type: 'endTurn' };
  return null;
}

export function moveCursor(pos: Pos, delta: Pos, width: number, height: number): Pos {
  return {
    x: Math.max(0, Math.min(width - 1, pos.x + delta.x)),
    y: Math.max(0, Math.min(height - 1, pos.y + delta.y)),
  };
}
