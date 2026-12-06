import type { Dir } from '../../game/Grid';
import type { ActionKind, Pos } from '../../game/types';
import type { ScreenPoint } from '../iso';

/** Phaser logical screen pixels, independent of world-camera zoom. */
export const SWIPE_THRESHOLD = 24;
const MIN_DIRECTION_GAP = 0.15;

export interface DirectionVector { direction: Dir; vector: ScreenPoint }
export interface Gesture {
  id: number;
  start: ScreenPoint;
  tile: Pos;
  action: ActionKind | null;
  directions: readonly DirectionVector[] | null;
  crossed: boolean;
  consumed: boolean;
}

export function movedPastThreshold(start: ScreenPoint, end: ScreenPoint): boolean {
  return Math.hypot(end.x - start.x, end.y - start.y) >= SWIPE_THRESHOLD;
}

export function updateGesture(gesture: Gesture, point: ScreenPoint): void {
  if (movedPastThreshold(gesture.start, point)) gesture.crossed = true;
}

export function swipeDirection(start: ScreenPoint, end: ScreenPoint, directions: readonly DirectionVector[]): Dir | null {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const length = Math.hypot(dx, dy);
  if (!Number.isFinite(length) || length < SWIPE_THRESHOLD) return null;
  const scored = directions.map(({ direction, vector }) => {
    const magnitude = Math.hypot(vector.x, vector.y);
    return { direction, score: magnitude > 0 ? (dx * vector.x + dy * vector.y) / (length * magnitude) : -Infinity };
  }).sort((a, b) => b.score - a.score);
  if (scored.length < 2 || !Number.isFinite(scored[0].score) || scored[0].score - scored[1].score < MIN_DIRECTION_GAP) return null;
  return scored[0].direction;
}

export type GestureResult = { type: 'tap' } | { type: 'swipe'; direction: Dir } | { type: 'cancel' };

/** Consumes the gesture; callers must discard their reference after this call. */
export function finishGesture(gesture: Gesture, id: number, point: ScreenPoint, action: ActionKind | null, enabled: boolean, canceled: boolean): GestureResult {
  if (gesture.consumed || id !== gesture.id) return { type: 'cancel' };
  gesture.consumed = true;
  if (!enabled || canceled || action !== gesture.action) return { type: 'cancel' };
  updateGesture(gesture, point);
  if (!gesture.crossed) return { type: 'tap' };
  const direction = gesture.directions && swipeDirection(gesture.start, point, gesture.directions);
  return direction ? { type: 'swipe', direction } : { type: 'cancel' };
}
