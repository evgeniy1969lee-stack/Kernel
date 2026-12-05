import { describe, it, expect } from 'vitest';
import balance from '../src/data/balance.json';
import { Grid } from '../src/game/Grid';
import { endTurn, TURN_PHASES, type TurnOptions } from '../src/game/TurnManager';
import type { GameEvent, GameState, Tile, Unit, UnitKind } from '../src/game/types';

// Значение урона снеговика для тестов (в balance.json его нет, приходит через options).
const DAMAGE = 1;
const RANGE = balance.actions.placeSnowman.range;

const path: Tile = { kind: 'path', snowdrift: null };
const tree: Tile = { kind: 'tree', snowdrift: null };
const nora: Tile = { kind: 'nora', snowdrift: null };

function unit(id: string, kind: UnitKind, x: number, y: number, hp = 1, stunned = 0): Unit {
  return { id, kind, pos: { x, y }, hp, stunned };
}

interface Spec {
  w?: number;
  h?: number;
  tiles?: Array<[number, number, Tile]>;
  units?: Unit[];
  turn?: number;
  snow?: number;
  hearts?: number;
}

function makeState(spec: Spec = {}): GameState {
  let grid = Grid.create(spec.w ?? 9, spec.h ?? 5, () => path);
  for (const [x, y, tile] of spec.tiles ?? []) grid = grid.set(x, y, tile);
  return {
    levelId: 'test',
    turn: spec.turn ?? 1,
    snow: spec.snow ?? 4,
    hearts: spec.hearts ?? 4,
    units: spec.units ?? [],
    grid,
    actionsUsedThisTurn: true,
    pushUsedThisTurn: true,
    score: 0,
    status: 'playing',
  };
}

// По умолчанию волны ещё идут: пустое поле не означает победу.
function run(state: GameState, options: Partial<TurnOptions> = {}) {
  return endTurn(state, { snowmanDamage: DAMAGE, hasPendingWaves: true, ...options });
}

const types = (events: GameEvent[]) => events.map((e) => e.type);

describe('endTurn: порядок фаз', () => {
  it('порядок зафиксирован списком', () => {
    expect(TURN_PHASES.map(([name]) => name)).toEqual([
      'attackSnowmen',
      'mice',
      'king',
      'meltSnowdrifts',
      'snowGain',
      'resetTurn',
      'checkStatus',
    ]);
  });

  it('a) снеговик бьёт до движения мышей: убитая мышь не доходит до ёлки', () => {
    // Мышь в (1,0) шагнула бы на ёлку (0,0) и отняла сердце, если бы ходила раньше удара.
    const state = makeState({
      tiles: [[0, 0, tree]],
      units: [unit('sm', 'snowman', 1, 2), unit('m', 'mouse', 1, 0, DAMAGE)],
    });
    const { state: next, events } = run(state);
    expect(next.units.find((u) => u.id === 'm')).toBeUndefined();
    expect(events).toContainEqual({ type: 'hit', unitId: 'm', damage: DAMAGE });
    expect(types(events)).not.toContain('heartLost');
    expect(next.hearts).toBe(4);
  });

  it('b) события идут в порядке hit → heartLost → melt → lose', () => {
    const state = makeState({
      hearts: 1,
      tiles: [
        [0, 0, tree],
        [5, 3, { kind: 'warm', snowdrift: { meltTurnsLeft: 1 } }],
      ],
      units: [
        unit('sm', 'snowman', 4, 3),
        unit('a', 'mouse', 4, 1), // над снеговиком, получает удар
        unit('b', 'mouse', 1, 0), // шагает на ёлку
      ],
    });
    const { events, state: next } = run(state);
    const t = types(events);
    expect(t).toEqual(['hit', 'heartLost', 'melt', 'lose']);
    expect(t.indexOf('hit')).toBeLessThan(t.indexOf('heartLost'));
    expect(t.indexOf('heartLost')).toBeLessThan(t.indexOf('melt'));
    expect(t.indexOf('melt')).toBeLessThan(t.indexOf('lose'));
    expect(next.status).toBe('lost');
  });
});

describe('endTurn: оглушение снеговика', () => {
  it('c) снеговик со stunned = 1 не стреляет, stunned падает до 0', () => {
    const state = makeState({
      units: [unit('sm', 'snowman', 3, 2, 1, 1), unit('m', 'mouse', 4, 2)],
    });
    const { state: next, events } = run(state);
    expect(types(events)).not.toContain('hit');
    expect(next.units.find((u) => u.id === 'm')).toBeDefined();
    expect(next.units.find((u) => u.id === 'sm')!.stunned).toBe(0);
  });

  it('c) снеговик со stunned = 0 стреляет и не уходит в минус', () => {
    const state = makeState({
      units: [unit('sm', 'snowman', 3, 2), unit('m', 'mouse', 4, 2, 5)],
    });
    const { state: next, events } = run(state);
    expect(types(events)).toContain('hit');
    expect(next.units.find((u) => u.id === 'sm')!.stunned).toBe(0);
  });
});

describe('endTurn: счётчики', () => {
  it('d) turn +1, флаги действий сбрасываются', () => {
    const state = makeState({ turn: 3 });
    expect(state.actionsUsedThisTurn).toBe(true);
    const { state: next } = run(state);
    expect(next.turn).toBe(4);
    expect(next.actionsUsedThisTurn).toBe(false);
    expect(next.pushUsedThisTurn).toBe(false);
  });

  it('e) снег растёт на perTurn', () => {
    const { state: next } = run(makeState({ snow: 1 }));
    expect(next.snow).toBe(1 + balance.snow.perTurn);
  });

  it('e) снег не превышает max', () => {
    const { state: next } = run(makeState({ snow: balance.snow.max - 1 }));
    expect(next.snow).toBe(balance.snow.max);
    const { state: full } = run(makeState({ snow: balance.snow.max }));
    expect(full.snow).toBe(balance.snow.max);
  });
});

describe('endTurn: таяние сугробов', () => {
  it('f) 2 → 1 без события, 1 → исчезает с melt, null не трогается', () => {
    const state = makeState({
      tiles: [
        [1, 1, { kind: 'warm', snowdrift: { meltTurnsLeft: 2 } }],
        [3, 1, { kind: 'warm', snowdrift: { meltTurnsLeft: 1 } }],
        [5, 1, { kind: 'snow', snowdrift: { meltTurnsLeft: null } }],
      ],
    });
    const { state: next, events } = run(state);
    expect(next.grid.get(1, 1).snowdrift).toEqual({ meltTurnsLeft: 1 });
    expect(next.grid.get(3, 1).snowdrift).toBeNull();
    expect(next.grid.get(3, 1).kind).toBe('warm');
    expect(next.grid.get(5, 1).snowdrift).toEqual({ meltTurnsLeft: null });
    const melts = events.filter((e) => e.type === 'melt');
    expect(melts).toEqual([{ type: 'melt', pos: { x: 3, y: 1 } }]);
  });
});

describe('endTurn: потеря сердец и статус', () => {
  it('g) последнее сердце: мышь доходит до ёлки → lost, heartLost и lose', () => {
    const state = makeState({
      hearts: 1,
      tiles: [[0, 0, tree]],
      units: [unit('m', 'mouse', 1, 0)],
    });
    const { state: next, events } = run(state);
    expect(next.hearts).toBe(0);
    expect(next.status).toBe('lost');
    expect(events).toContainEqual({ type: 'heartLost', remaining: 0 });
    expect(types(events).at(-1)).toBe('lose');
  });

  it('g) hearts не уходит ниже 0', () => {
    const state = makeState({
      hearts: 1,
      tiles: [[0, 0, tree]],
      units: [unit('m1', 'mouse', 1, 0), unit('m2', 'mouse', 0, 1)],
    });
    expect(run(state).state.hearts).toBe(0);
  });

  it('h) нет мышей и короля, волн нет → won и событие win', () => {
    const { state: next, events } = run(makeState(), { hasPendingWaves: undefined });
    expect(next.status).toBe('won');
    expect(types(events)).toEqual(['win']);
  });

  it('h) есть мышь → playing', () => {
    const state = makeState({ units: [unit('m', 'mouse', 5, 2)] });
    const { state: next, events } = run(state, { hasPendingWaves: false });
    expect(next.status).toBe('playing');
    expect(types(events)).not.toContain('win');
  });

  it('h2) нет мышей, но ждут волны → playing, win нет', () => {
    const { state: next, events } = run(makeState(), { hasPendingWaves: true });
    expect(next.status).toBe('playing');
    expect(types(events)).not.toContain('win');
  });

  it('проигрыш приоритетнее победы', () => {
    const state = makeState({
      hearts: 1,
      tiles: [[0, 0, tree]],
      units: [unit('m', 'mouse', 1, 0)],
    });
    const { state: next, events } = run(state, { hasPendingWaves: false });
    expect(next.status).toBe('lost');
    expect(types(events)).not.toContain('win');
  });

  it('k) уровень уже закончен → тот же state и пустые события', () => {
    for (const status of ['won', 'lost'] as const) {
      const state = { ...makeState({ units: [unit('m', 'mouse', 5, 2)] }), status };
      const res = run(state);
      expect(res.state).toBe(state);
      expect(res.events).toEqual([]);
    }
  });
});

describe('endTurn: Мышиный Король', () => {
  const noras: Array<[number, number, Tile]> = [
    [8, 1, nora],
    [8, 3, nora],
  ];

  it('i) на чётном ходу (кратном summonEveryTurns) король призывает мышь', () => {
    const turn = balance.king.summonEveryTurns;
    const state = makeState({ turn, tiles: noras, units: [unit('k', 'mouseKing', 7, 2, 5)] });
    const { state: next, events } = run(state);
    expect(types(events)).toContain('summon');
    expect(next.units.filter((u) => u.kind === 'mouse')).toHaveLength(1);
  });

  it('i) на других ходах призыва нет', () => {
    const turn = balance.king.summonEveryTurns + 1;
    const state = makeState({ turn, tiles: noras, units: [unit('k', 'mouseKing', 7, 2, 5)] });
    const { state: next, events } = run(state);
    expect(types(events)).not.toContain('summon');
    expect(next.units).toHaveLength(1);
  });
});

describe('endTurn: атака снеговика по лучам', () => {
  const sm = () => unit('sm', 'snowman', 3, 2);
  const hits = (events: GameEvent[]) => events.filter((e) => e.type === 'hit');

  it('l) мышь на диагонали не атакуется', () => {
    const { events } = run(makeState({ units: [sm(), unit('m', 'mouse', 4, 3, 5)] }));
    expect(hits(events)).toEqual([]);
  });

  it('l) мышь на прямой в пределах range атакуется', () => {
    const { events } = run(makeState({ units: [sm(), unit('m', 'mouse', 3 + RANGE, 2, 5)] }));
    expect(hits(events)).toHaveLength(1);
  });

  it('l) мышь на прямой за пределами range не атакуется', () => {
    const { events } = run(makeState({ units: [sm(), unit('m', 'mouse', 3 + RANGE + 1, 2, 5)] }));
    expect(hits(events)).toEqual([]);
  });

  it('l) луч останавливается перед сугробом', () => {
    const state = makeState({
      tiles: [[4, 2, { kind: 'snow', snowdrift: { meltTurnsLeft: null } }]],
      units: [sm(), unit('m', 'mouse', 5, 2, 5)],
    });
    expect(hits(run(state).events)).toEqual([]);
  });

  it('l) луч останавливается перед ёлкой', () => {
    const state = makeState({ tiles: [[4, 2, tree]], units: [sm(), unit('m', 'mouse', 5, 2, 5)] });
    expect(hits(run(state).events)).toEqual([]);
  });

  it('l) бьёт ближайшую цель; при равенстве — меньший y', () => {
    const near = makeState({
      units: [sm(), unit('far', 'mouse', 1, 2, 5), unit('near', 'mouse', 4, 2, 5)],
    });
    expect(hits(run(near).events)).toEqual([{ type: 'hit', unitId: 'near', damage: DAMAGE }]);

    const tie = makeState({
      units: [sm(), unit('down', 'mouse', 3, 3, 5), unit('up', 'mouse', 3, 1, 5)],
    });
    expect(hits(run(tie).events)).toEqual([{ type: 'hit', unitId: 'up', damage: DAMAGE }]);
  });

  it('l2) бьёт короля; оглушённый король получает ×2 и не призывает мышей', () => {
    const turn = balance.king.summonEveryTurns; // на этом ходу король призвал бы мышь
    const state = makeState({
      turn,
      tiles: [[8, 1, nora]],
      units: [sm(), unit('k', 'mouseKing', 5, 2, DAMAGE * 2, 1)],
    });
    const { state: next, events } = run(state);
    expect(events).toContainEqual({ type: 'hit', unitId: 'k', damage: DAMAGE * 2 });
    expect(next.units.find((u) => u.kind === 'mouseKing')).toBeUndefined();
    expect(types(events)).not.toContain('summon');
    expect(next.units.filter((u) => u.kind === 'mouse')).toHaveLength(0);
  });

  it('l2) здоровый король получает обычный урон', () => {
    const state = makeState({ units: [sm(), unit('k', 'mouseKing', 5, 2, 5)] });
    const { state: next, events } = run(state);
    expect(events).toContainEqual({ type: 'hit', unitId: 'k', damage: DAMAGE });
    expect(next.units.find((u) => u.id === 'k')!.hp).toBe(5 - DAMAGE);
  });
});

describe('endTurn: чистота', () => {
  function snapshot(s: GameState): string {
    return JSON.stringify({
      turn: s.turn,
      snow: s.snow,
      hearts: s.hearts,
      a: s.actionsUsedThisTurn,
      p: s.pushUsedThisTurn,
      status: s.status,
      units: s.units,
      grid: s.grid,
    });
  }

  function busyState(): GameState {
    return makeState({
      turn: balance.king.summonEveryTurns,
      tiles: [
        [0, 0, tree],
        [8, 1, nora],
        [6, 4, { kind: 'warm', snowdrift: { meltTurnsLeft: 1 } }],
      ],
      units: [
        unit('sm', 'snowman', 3, 2),
        unit('m', 'mouse', 4, 2, 5),
        unit('c', 'candleMouse', 2, 4, 2),
        unit('k', 'mouseKing', 7, 2, 5, 1),
      ],
    });
  }

  it('j) вход не меняется, результат — новые объекты', () => {
    const input = busyState();
    const before = snapshot(input);
    const { state: next } = run(input);
    expect(snapshot(input)).toBe(before);
    expect(next).not.toBe(input);
    expect(next.units).not.toBe(input.units);
    expect(next.units[0]).not.toBe(input.units[0]);
    expect(next.units[0]!.pos).not.toBe(input.units[0]!.pos);
  });

  it('j) детерминизм: два вызова на одном входе дают одно и то же', () => {
    const input = busyState();
    const a = run(input);
    const b = run(input);
    expect(snapshot(a.state)).toBe(snapshot(b.state));
    expect(a.events).toEqual(b.events);
  });
});
