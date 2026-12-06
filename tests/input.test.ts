import { afterEach, describe, expect, it, vi } from 'vitest';
import { keyboardCommand, moveCursor } from '../src/ui/input/keyboard';
import { finishGesture, movedPastThreshold, swipeDirection, updateGesture, SWIPE_THRESHOLD, type DirectionVector, type Gesture } from '../src/ui/input/gesture';
import { isoLayoutFor, tileToScreen } from '../src/ui/iso';
import { deferTouchEndCleanup } from '../src/ui/input/touchEndCleanup';

const event = (code: string, key = code, repeat = false) => ({ code, key, repeat });

describe('keyboard input', () => {
  it.each([
    ['ArrowUp', 'KeyW', { x: 0, y: -1 }],
    ['ArrowDown', 'KeyS', { x: 0, y: 1 }],
    ['ArrowLeft', 'KeyA', { x: -1, y: 0 }],
    ['ArrowRight', 'KeyD', { x: 1, y: 0 }],
  ])('maps %s and %s to one grid step', (arrow, letter, delta) => {
    expect(keyboardCommand(event(arrow))).toEqual({ type: 'move', delta });
    expect(keyboardCommand(event(letter, 'ц'))).toEqual({ type: 'move', delta });
    expect(keyboardCommand(event(letter, 'ә', true))).toEqual({ type: 'move', delta });
    expect(moveCursor({ x: 2, y: 2 }, delta, 5, 5)).toEqual({ x: 2 + delta.x, y: 2 + delta.y });
  });

  it.each(['Enter', 'NumpadEnter', 'Space'])('confirms once for %s', (code) => {
    expect(keyboardCommand(event(code))).toEqual({ type: 'confirm' });
    expect(keyboardCommand(event(code, code, true))).toBeNull();
  });

  it('uses physical E for ending a turn and ignores repeats and unknown keys', () => {
    expect(keyboardCommand(event('KeyE', 'у'))).toEqual({ type: 'endTurn' });
    expect(keyboardCommand(event('KeyE', 'у', true))).toBeNull();
    expect(keyboardCommand(event('KeyQ', 'q'))).toBeNull();
  });

  it('clamps all four grid edges', () => {
    expect(moveCursor({ x: 0, y: 0 }, { x: -1, y: 0 }, 4, 3)).toEqual({ x: 0, y: 0 });
    expect(moveCursor({ x: 0, y: 0 }, { x: 0, y: -1 }, 4, 3)).toEqual({ x: 0, y: 0 });
    expect(moveCursor({ x: 3, y: 2 }, { x: 1, y: 0 }, 4, 3)).toEqual({ x: 3, y: 2 });
    expect(moveCursor({ x: 3, y: 2 }, { x: 0, y: 1 }, 4, 3)).toEqual({ x: 3, y: 2 });
  });
});

describe('touch release lifecycle', () => {
  afterEach(() => vi.useRealTimers());

  const setup = () => {
    vi.useFakeTimers();
    let pending: object | null = {};
    let stop: (() => void) | null = null;
    const apply = vi.fn();
    const cancel = () => { stop?.(); stop = null; pending = null; };
    return {
      current: () => pending,
      begin: () => { pending = {}; return pending; },
      capture: () => {
        if (pending) { stop?.(); stop = deferTouchEndCleanup(pending, () => pending, cancel); }
      },
      confirm: () => { if (pending) { cancel(); apply(); } },
      cancel,
      shutdown: cancel,
      apply,
    };
  };

  it('keeps a valid release pending through microtasks until confirmation', async () => {
    const input = setup();
    const pending = input.current();
    input.capture();
    await Promise.resolve();
    expect(input.current()).toBe(pending);
    input.confirm();
    expect(input.apply).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('cleans up an unhandled release in the fallback task', () => {
    const input = setup();
    input.capture();
    expect(input.current()).not.toBeNull();
    vi.runAllTimers();
    expect(input.current()).toBeNull();
    expect(input.apply).not.toHaveBeenCalled();
  });

  it('does not clear a newer gesture from an old release callback', () => {
    const input = setup();
    input.capture();
    const newer = input.begin();
    vi.runAllTimers();
    expect(input.current()).toBe(newer);
  });

  it('cannot confirm an already confirmed release twice', () => {
    const input = setup();
    input.capture();
    input.confirm();
    vi.runAllTimers();
    input.confirm();
    expect(input.apply).toHaveBeenCalledTimes(1);
  });

  it('cannot confirm a canceled gesture and removes its fallback', () => {
    const input = setup();
    input.capture();
    input.cancel();
    expect(vi.getTimerCount()).toBe(0);
    input.confirm();
    vi.runAllTimers();
    expect(input.apply).not.toHaveBeenCalled();
  });

  it('disposes old scene work before new input can start', () => {
    const input = setup();
    input.capture();
    input.shutdown();
    expect(vi.getTimerCount()).toBe(0);
    const nextSceneInput = input.begin();
    vi.runAllTimers();
    expect(input.current()).toBe(nextSceneInput);
    expect(input.apply).not.toHaveBeenCalled();
  });
});

describe('touch gestures', () => {
  const layout = isoLayoutFor(6, 6);
  const origin = tileToScreen({ x: 2, y: 2 }, layout);
  const dirs = [{ dx: 1, dy: 0 }, { dx: -1, dy: 0 }, { dx: 0, dy: 1 }, { dx: 0, dy: -1 }] as const;
  const vectors = (scale = 1): DirectionVector[] => dirs.map((direction) => {
    const point = tileToScreen({ x: 2 + direction.dx, y: 2 + direction.dy }, layout);
    return { direction, vector: { x: (point.x - origin.x) * scale, y: (point.y - origin.y) * scale } };
  });
  const makeGesture = (): Gesture => ({ id: 1, start: { x: 0, y: 0 }, tile: { x: 2, y: 2 }, action: 'rollSnowball', directions: vectors(), crossed: false, consumed: false });

  it.each(dirs)('maps projected direction %j at multiple zooms', (direction) => {
    const vector = vectors().find((entry) => entry.direction.dx === direction.dx && entry.direction.dy === direction.dy)!.vector;
    for (const scale of [0.7, 1, 1.8]) expect(swipeDirection({ x: 0, y: 0 }, vector, vectors(scale))).toEqual(direction);
  });
  it('recognizes the threshold and rejects short or ambiguous vectors', () => {
    expect(movedPastThreshold({ x: 0, y: 0 }, { x: 23.99, y: 0 })).toBe(false);
    expect(movedPastThreshold({ x: 0, y: 0 }, { x: SWIPE_THRESHOLD, y: 0 })).toBe(true);
    expect(swipeDirection({ x: 0, y: 0 }, { x: 0, y: 0 }, vectors())).toBeNull();
    expect(swipeDirection({ x: 0, y: 0 }, { x: 23, y: 0 }, vectors())).toBeNull();
    expect(swipeDirection({ x: 0, y: 0 }, { x: 50, y: 0 }, vectors())).toBeNull();
    const v = vectors()[0].vector;
    const length = Math.hypot(v.x, v.y);
    expect(swipeDirection({ x: 0, y: 0 }, { x: v.x * SWIPE_THRESHOLD / length, y: v.y * SWIPE_THRESHOLD / length }, vectors())).toEqual(dirs[0]);
  });
  it('recognizes a tap and consumes it once', () => {
    const g = makeGesture();
    expect(finishGesture(g, 1, { x: 4, y: 3 }, 'rollSnowball', true, false)).toEqual({ type: 'tap' });
    expect(finishGesture(g, 1, { x: 4, y: 3 }, 'rollSnowball', true, false)).toEqual({ type: 'cancel' });
  });
  it('does not turn a long movement back into a tap', () => {
    const g = makeGesture();
    updateGesture(g, { x: 40, y: 0 });
    expect(finishGesture(g, 1, { x: 0, y: 0 }, 'rollSnowball', true, false)).toEqual({ type: 'cancel' });
  });
  it('rejects cancellation, a different id, changed action and blocked input', () => {
    expect(finishGesture(makeGesture(), 1, { x: 0, y: 0 }, 'rollSnowball', true, true)).toEqual({ type: 'cancel' });
    expect(finishGesture(makeGesture(), 2, { x: 0, y: 0 }, 'rollSnowball', true, false)).toEqual({ type: 'cancel' });
    expect(finishGesture(makeGesture(), 1, { x: 0, y: 0 }, 'pushToIce', true, false)).toEqual({ type: 'cancel' });
    expect(finishGesture(makeGesture(), 1, { x: 0, y: 0 }, 'rollSnowball', false, false)).toEqual({ type: 'cancel' });
  });
  it('rejects movement for touch actions without swipe permission', () => {
    const g = makeGesture();
    g.directions = null;
    expect(finishGesture(g, 1, { x: 80, y: 40 }, 'rollSnowball', true, false)).toEqual({ type: 'cancel' });
  });
});
