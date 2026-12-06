import { afterEach, describe, expect, it, vi } from 'vitest';
import { actionForKey, cursorDirectionForKey, HeldKeys, isApplyKey, moveDirectionForKey } from '../src/ui/input/keyboard';
import { finishGesture, movedPastThreshold, swipeDirection, updateGesture, SWIPE_THRESHOLD, type DirectionVector, type Gesture } from '../src/ui/input/gesture';
import { isoLayoutFor, tileToScreen } from '../src/ui/iso';
import { deferTouchEndCleanup } from '../src/ui/input/touchEndCleanup';

const event = (code: string, key = code, repeat = false) => ({ code, key, repeat });

describe('keyboard input', () => {
  it.each([
    ['KeyW', { dx: 0, dy: -1 }],
    ['KeyS', { dx: 0, dy: 1 }],
    ['KeyA', { dx: -1, dy: 0 }],
    ['KeyD', { dx: 1, dy: 0 }],
  ])('WASD: %s двигает Щелкунчика, на любой раскладке', (code, dir) => {
    expect(moveDirectionForKey(event(code, 'ц'))).toEqual(dir);
    expect(cursorDirectionForKey(event(code))).toBeNull();
  });

  it.each([
    ['ArrowUp', { dx: 0, dy: -1 }],
    ['ArrowDown', { dx: 0, dy: 1 }],
    ['ArrowLeft', { dx: -1, dy: 0 }],
    ['ArrowRight', { dx: 1, dy: 0 }],
  ])('стрелка %s двигает курсор, а не Щелкунчика', (code, dir) => {
    expect(cursorDirectionForKey(event(code))).toEqual(dir);
    expect(moveDirectionForKey(event(code))).toBeNull();
  });

  it('maps 1-4 to actions and Space/Enter to apply', () => {
    expect(['Digit1', 'Digit2', 'Digit3', 'Digit4'].map((c) => actionForKey(event(c)))).toEqual([
      'rollSnowball', 'buildSnowdrift', 'pushToIce', 'placeSnowman',
    ]);
    for (const code of ['Space', 'Enter', 'NumpadEnter']) expect(isApplyKey(event(code))).toBe(true);
    expect(isApplyKey(event('KeyQ', 'q'))).toBe(false);
    expect(actionForKey(event('KeyQ', 'q'))).toBeNull();
  });

  it('HeldKeys: last pressed held key wins, releasing falls back', () => {
    const held = new HeldKeys();
    held.press('KeyD');
    held.press('KeyW');
    expect(held.direction()).toEqual({ dx: 0, dy: -1 });
    held.release('KeyW');
    expect(held.direction()).toEqual({ dx: 1, dy: 0 });
    held.release('KeyD');
    expect(held.direction()).toBeNull();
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
