import { describe, it, expect } from 'vitest';
import { Grid } from '../src/game/Grid';
import type { GameState, Tile, Unit } from '../src/game/types';
import { rollSnowball, buildSnowdrift, pushToIce, placeSnowman } from '../src/game/actions';

const path: Tile = { kind: 'path', snowdrift: null };
const warm: Tile = { kind: 'warm', snowdrift: null };
const ice: Tile = { kind: 'ice', snowdrift: null };
const tree: Tile = { kind: 'tree', snowdrift: null };
const nora: Tile = { kind: 'nora', snowdrift: null };
const drift: Tile = { kind: 'path', snowdrift: { meltTurnsLeft: null } };

const nutcracker: Unit = { id: 'nut', kind: 'nutcracker', pos: { x: 0, y: 2 }, hp: 1, stunned: 0 };
const mouse = (id: string, x: number, y: number, extra: Partial<Unit> = {}): Unit => ({
  id,
  kind: 'mouse',
  pos: { x, y },
  hp: 1,
  stunned: 0,
  ...extra,
});

function makeState(over: Partial<GameState> = {}, tiles: Array<[number, number, Tile]> = []): GameState {
  let grid = Grid.create(5, 5, () => path);
  for (const [x, y, t] of tiles) grid = grid.set(x, y, t);
  return {
    levelId: 'test',
    turn: 1,
    snow: 4,
    hearts: 4,
    units: [nutcracker],
    grid,
    actionsUsedThisTurn: false,
    pushUsedThisTurn: false,
    score: 0,
    status: 'playing',
    ...over,
  };
}

describe('rollSnowball', () => {
  it('сбивает первую мышь на пути, тратит 1 снег и отмечает действие', () => {
    const s = makeState({ units: [nutcracker, mouse('m1', 3, 2)] });
    const r = rollSnowball(s, { dx: 1, dy: 0 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.units.find((u) => u.id === 'm1')).toBeUndefined();
    expect(r.state.snow).toBe(3);
    expect(r.state.actionsUsedThisTurn).toBe(true);
    expect(r.events).toEqual([{ type: 'hit', unitId: 'm1', damage: 1 }]);
  });

  it('без мыши на пути только тратит снег', () => {
    const s = makeState();
    const r = rollSnowball(s, { dx: 1, dy: 0 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.events).toEqual([]);
    expect(r.state.snow).toBe(3);
  });

  it('останавливается у сугроба и не сбивает мышь за ним', () => {
    const s = makeState({ units: [nutcracker, mouse('m1', 3, 2)] }, [[2, 2, drift]]);
    const r = rollSnowball(s, { dx: 1, dy: 0 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.events).toEqual([]);
    expect(r.state.units.find((u) => u.id === 'm1')?.hp).toBe(1);
  });

  it('король, оглушённый толчком, получает двойной урон', () => {
    const king = mouse('k', 3, 2, { kind: 'mouseKing', hp: 5, stunned: 1 });
    const r = rollSnowball(makeState({ units: [nutcracker, king] }), { dx: 1, dy: 0 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.units.find((u) => u.id === 'k')?.hp).toBe(3);
    expect(r.events).toEqual([{ type: 'hit', unitId: 'k', damage: 2 }]);
  });

  it('отказывает без снега, снег не уходит в минус', () => {
    const r = rollSnowball(makeState({ snow: 0 }), { dx: 1, dy: 0 });
    expect(r.ok).toBe(false);
  });

  it('отказывает, если платное действие уже сделано в этом ходу', () => {
    const r = rollSnowball(makeState({ actionsUsedThisTurn: true }), { dx: 1, dy: 0 });
    expect(r.ok).toBe(false);
  });
});

describe('buildSnowdrift', () => {
  it('ставит сугроб на пустую клетку, тратит 2 снега, на обычной клетке не тает', () => {
    const r = buildSnowdrift(makeState(), { x: 3, y: 0 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.grid.get(3, 0).snowdrift).toEqual({ meltTurnsLeft: null });
    expect(r.state.snow).toBe(2);
  });

  it('на тёплой клетке тает через 2 хода', () => {
    const r = buildSnowdrift(makeState({}, [[1, 0, warm]]), { x: 1, y: 0 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.grid.get(1, 0).snowdrift).toEqual({ meltTurnsLeft: 2 });
  });

  it('отказывает на ёлке, в норе, на занятой клетке и за полем', () => {
    expect(buildSnowdrift(makeState({}, [[1, 0, tree]]), { x: 1, y: 0 }).ok).toBe(false);
    expect(buildSnowdrift(makeState({}, [[1, 0, nora]]), { x: 1, y: 0 }).ok).toBe(false);
    expect(buildSnowdrift(makeState({ units: [nutcracker, mouse('m', 1, 0)] }), { x: 1, y: 0 }).ok).toBe(false);
    expect(buildSnowdrift(makeState(), { x: 9, y: 9 }).ok).toBe(false);
  });

  it('отказывает, если снега меньше цены', () => {
    expect(buildSnowdrift(makeState({ snow: 1 }), { x: 3, y: 0 }).ok).toBe(false);
  });
});

describe('pushToIce', () => {
  it('сдвигает соседнюю мышь от игрока, снег не тратит, толчок отмечен', () => {
    const s = makeState({ units: [nutcracker, mouse('m1', 1, 2)] });
    const r = pushToIce(s, { x: 1, y: 2 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.units.find((u) => u.id === 'm1')?.pos).toEqual({ x: 2, y: 2 });
    expect(r.state.snow).toBe(4);
    expect(r.state.pushUsedThisTurn).toBe(true);
    expect(r.state.actionsUsedThisTurn).toBe(false);
  });

  it('если мышь попала на лёд, оглушает её на 1 ход', () => {
    const s = makeState({ units: [nutcracker, mouse('m1', 1, 2)] }, [[2, 2, ice]]);
    const r = pushToIce(s, { x: 1, y: 2 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.units.find((u) => u.id === 'm1')?.stunned).toBe(1);
    expect(r.events).toEqual([{ type: 'stunned', unitId: 'm1', turns: 1 }]);
  });

  it('отказывает для мыши не рядом с игроком', () => {
    const s = makeState({ units: [nutcracker, mouse('m1', 3, 2)] });
    expect(pushToIce(s, { x: 3, y: 2 }).ok).toBe(false);
  });

  it('отказывает второй раз за ход', () => {
    const s = makeState({ units: [nutcracker, mouse('m1', 1, 2)], pushUsedThisTurn: true });
    expect(pushToIce(s, { x: 1, y: 2 }).ok).toBe(false);
  });

  it('отказывает, если за мышью препятствие', () => {
    const s = makeState({ units: [nutcracker, mouse('m1', 1, 2)] }, [[2, 2, tree]]);
    expect(pushToIce(s, { x: 1, y: 2 }).ok).toBe(false);
  });

  it('отказывает, если на клетке нет мыши', () => {
    expect(pushToIce(makeState(), { x: 1, y: 2 }).ok).toBe(false);
  });
});

describe('placeSnowman', () => {
  it('ставит снеговика, тратит 3 снега', () => {
    const r = placeSnowman(makeState(), { x: 1, y: 1 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.units.filter((u) => u.kind === 'snowman')).toHaveLength(1);
    expect(r.state.snow).toBe(1);
  });

  it('отказывает в третьем снеговике на уровне', () => {
    const two: Unit[] = [
      nutcracker,
      { id: 's1', kind: 'snowman', pos: { x: 1, y: 0 }, hp: 1, stunned: 0 },
      { id: 's2', kind: 'snowman', pos: { x: 1, y: 4 }, hp: 1, stunned: 0 },
    ];
    expect(placeSnowman(makeState({ units: two, snow: 6 }), { x: 2, y: 2 }).ok).toBe(false);
  });

  it('отказывает на занятой клетке и без снега', () => {
    expect(placeSnowman(makeState({ units: [nutcracker, mouse('m', 1, 1)] }), { x: 1, y: 1 }).ok).toBe(false);
    expect(placeSnowman(makeState({ snow: 2 }), { x: 1, y: 1 }).ok).toBe(false);
  });
});
