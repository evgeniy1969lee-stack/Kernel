import { describe, expect, it } from 'vitest';
import balance from '../src/data/balance.json';
import { actionAt, buildSnowdrift, placeSnowman, pushToIce, rollSnowball } from '../src/game/actions';
import { getHero, HERO_REPEAT_MS, HERO_STEP_MS, nudgeHero, setHeroTarget } from '../src/game/hero';
import { findShortestPath } from '../src/game/mice/pathfinding';
import { advance, TICK_MS, tick } from '../src/game/tick';
import type { GameEvent, GameState } from '../src/game/types';
import { addUnit, withKing, world } from './helpers/world';

function run(state: GameState, ms: number): GameEvent[] {
  const events: GameEvent[] = [];
  for (let t = 0; t < ms; t += TICK_MS) events.push(...tick(state, TICK_MS));
  return events;
}

/** Удержание WASD: шаг ставится в очередь каждые HERO_REPEAT_MS. */
function walk(state: GameState, dir: { dx: -1 | 0 | 1; dy: -1 | 0 | 1 }, ms: number): void {
  for (let t = 0; t < ms; t += TICK_MS) {
    if (t % HERO_REPEAT_MS === 0) nudgeHero(state, dir);
    tick(state, TICK_MS);
  }
}

describe('tick: время и ресурсы', () => {
  it('шаг симуляции фиксирован: 50 мс', () => expect(TICK_MS).toBe(50));

  it('снег +1 каждые 2 с и не выше максимума', () => {
    const s = withKing(world());
    s.snow = 0;
    run(s, 2000);
    expect(s.snow).toBe(1);
    run(s, 4000);
    expect(s.snow).toBe(3);
    s.snow = balance.snow.max;
    run(s, 6000);
    expect(s.snow).toBe(balance.snow.max);
  });

  it('advance копит остаток времени и вызывает tick целыми шагами', () => {
    const s = withKing(world());
    const a = advance(s, 0, 130);
    expect(s.timeMs).toBe(100);
    expect(a.accumulatorMs).toBe(30);
  });

  it('после победы или поражения tick ничего не делает', () => {
    const s = world();
    s.status = 'lost';
    expect(tick(s)).toEqual([]);
    expect(s.timeMs).toBe(0);
  });
});

describe('tick: Щелкунчик', () => {
  it('идёт 3 клетки в секунду', () => {
    const s = withKing(world({ gridWidth: 8, gridHeight: 3, nutcracker: { x: 1, y: 0 } }));
    walk(s, { dx: 1, dy: 0 }, 1000);
    expect(getHero(s)!.pos.x).toBeGreaterThanOrEqual(4);
    expect(getHero(s)!.pos.x).toBeLessThanOrEqual(5);
  });

  it('одно нажатие — один шаг, удержание повторяет шаг каждые 0,25 с', () => {
    const s = withKing(world({ gridWidth: 10, nutcracker: { x: 1, y: 0 } }));
    nudgeHero(s, { dx: 1, dy: 0 });
    run(s, 2000);
    expect(getHero(s)!.pos).toEqual({ x: 2, y: 0 });
    expect(HERO_REPEAT_MS).toBe(250);
    const h = withKing(world({ gridWidth: 10, nutcracker: { x: 1, y: 0 } }));
    walk(h, { dx: 1, dy: 0 }, 1000);
    expect(getHero(h)!.pos.x).toBeGreaterThanOrEqual(4);
  });

  it('движение плавное: между клетками прогресс шага растёт по тикам', () => {
    const s = withKing(world());
    nudgeHero(s, { dx: 1, dy: 0 });
    tick(s);
    const hero = getHero(s)!;
    expect(hero.pos).toEqual({ x: 2, y: 0 });
    expect(hero.move!.from).toEqual({ x: 1, y: 0 });
    const first = hero.move!.elapsedMs;
    tick(s);
    expect(hero.move!.elapsedMs).toBeGreaterThan(first);
    expect(HERO_STEP_MS).toBe(333);
  });

  it('не входит в камень, сугроб, снеговика, ёлку и занятую клетку', () => {
    const s = withKing(world({}, [{ x: 2, y: 0, kind: 'rock' }]));
    walk(s, { dx: 1, dy: 0 }, 1000);
    expect(getHero(s)!.pos).toEqual({ x: 1, y: 0 });

    const t2 = withKing(world({ nutcracker: { x: 1, y: 0 } }));
    addUnit(t2, 'snowman', { x: 2, y: 0 });
    walk(t2, { dx: 1, dy: 0 }, 1000);
    expect(getHero(t2)!.pos).toEqual({ x: 1, y: 0 });

    const t3 = withKing(world({ nutcracker: { x: 1, y: 1 } }));
    walk(t3, { dx: -1, dy: 0 }, 1000); // слева ёлка (0,1)
    expect(getHero(t3)!.pos).toEqual({ x: 1, y: 1 });

    const t4 = withKing(world({ nutcracker: { x: 1, y: 0 } }));
    addUnit(t4, 'mouse', { x: 2, y: 0 });
    t4.units.find((u) => u.kind === 'mouse')!.stunned = 99999;
    walk(t4, { dx: 1, dy: 0 }, 1000);
    expect(getHero(t4)!.pos).toEqual({ x: 1, y: 0 });
  });

  it('тап по клетке: идёт к ней по кратчайшему пути в обход камня', () => {
    const s = withKing(world({}, [{ x: 2, y: 0, kind: 'rock' }]));
    setHeroTarget(s, { x: 3, y: 0 });
    run(s, 3000);
    expect(getHero(s)!.pos).toEqual({ x: 3, y: 0 });
    expect(s.hero.target).toBeNull();
  });
});

describe('tick: действия и перезарядки', () => {
  it('ком: стоимость 1 снег, перезарядка 4 с, потом снова доступен', () => {
    const s = withKing(world());
    s.snow = 5;
    expect(rollSnowball(s, { dx: 1, dy: 0 }).ok).toBe(true);
    expect(s.snow).toBe(4);
    expect(s.cooldowns.rollSnowball).toBe(4000);
    expect(rollSnowball(s, { dx: 1, dy: 0 }).ok).toBe(false);
    run(s, 4000);
    expect(s.cooldowns.rollSnowball).toBe(0);
    expect(rollSnowball(s, { dx: 1, dy: 0 }).ok).toBe(true);
  });

  it('перезарядки: сугроб 6 с, толчок 3 с, снеговик 10 с', () => {
    const s = withKing(world());
    s.snow = 8;
    buildSnowdrift(s, { x: 2, y: 0 });
    expect(s.cooldowns.buildSnowdrift).toBe(6000);
    addUnit(s, 'mouse', { x: 1, y: 1 });
    expect(pushToIce(s, { x: 1, y: 1 }).ok).toBe(true);
    expect(s.cooldowns.pushToIce).toBe(3000);
    placeSnowman(s, { x: 2, y: 1 });
    expect(s.cooldowns.placeSnowman).toBe(10000);
    expect(s.snow).toBe(8 - 2 - 0 - 3);
  });

  it('ком летит по прямой и бьёт первую мышь', () => {
    const s = withKing(world({ nutcracker: { x: 1, y: 0 } }));
    const m1 = addUnit(s, 'mouse', { x: 3, y: 0 });
    const m2 = addUnit(s, 'mouse', { x: 4, y: 0 });
    m1.stunned = m2.stunned = 99999;
    rollSnowball(s, { dx: 1, dy: 0 });
    const events = run(s, 1000);
    expect(events.some((e) => e.type === 'hit' && e.unitId === m1.id && e.killed)).toBe(true);
    expect(s.units.some((u) => u.id === m2.id)).toBe(true);
    expect(s.units.some((u) => u.kind === 'snowball')).toBe(false);
  });

  it('ком исчезает у препятствия', () => {
    const s = withKing(world({}, [{ x: 3, y: 0, kind: 'rock' }]));
    const m = addUnit(s, 'mouse', { x: 4, y: 0 });
    m.stunned = 99999;
    rollSnowball(s, { dx: 1, dy: 0 });
    const events = run(s, 1000);
    expect(events.some((e) => e.type === 'snowballImpact')).toBe(true);
    expect(events.some((e) => e.type === 'hit')).toBe(false);
  });

  it('толчок на лёд оглушает мышь на 2 с, оглушённая не двигается', () => {
    const s = withKing(world({ nutcracker: { x: 1, y: 0 } }, [{ x: 3, y: 0, kind: 'ice' }]));
    const m = addUnit(s, 'mouse', { x: 2, y: 0 });
    const res = pushToIce(s, { x: 2, y: 0 });
    expect(res.ok).toBe(true);
    expect(m.pos).toEqual({ x: 3, y: 0 });
    expect(m.stunned).toBe(2000);
    run(s, 1000);
    expect(m.pos).toEqual({ x: 3, y: 0 });
    run(s, 1100);
    expect(m.stunned).toBe(0);
    expect(m.move !== null || m.pos.x !== 3 || m.pos.y !== 0).toBe(true);
  });

  it('толчок: не работает без мыши, за препятствие и не дальше соседней клетки', () => {
    const s = withKing(world({}, [{ x: 3, y: 0, kind: 'rock' }]));
    expect(pushToIce(s, { x: 2, y: 0 }).ok).toBe(false);
    addUnit(s, 'mouse', { x: 2, y: 0 });
    expect(pushToIce(s, { x: 2, y: 0 }).ok).toBe(false); // за мышью камень
    addUnit(s, 'mouse', { x: 4, y: 0 });
    expect(pushToIce(s, { x: 4, y: 0 }).ok).toBe(false); // не рядом
  });

  it('снеговик: максимум 2 на уровень', () => {
    const s = withKing(world({ nutcracker: { x: 2, y: 1 } }));
    s.snow = 8;
    expect(placeSnowman(s, { x: 2, y: 0 }).ok).toBe(true);
    s.cooldowns.placeSnowman = 0;
    expect(placeSnowman(s, { x: 3, y: 1 }).ok).toBe(true);
    s.cooldowns.placeSnowman = 0;
    s.snow = 8;
    expect(placeSnowman(s, { x: 2, y: 2 }).ok).toBe(false);
  });

  it('снеговик бросает снежок на 3 клетки с траекторией (событие throw) и бьёт мышь', () => {
    const s = withKing(world({ nutcracker: { x: 1, y: 0 } }));
    s.snow = 8;
    placeSnowman(s, { x: 2, y: 0 });
    const m = addUnit(s, 'mouse', { x: 4, y: 1 });
    m.stunned = 99999;
    const events = run(s, 2000);
    expect(events.some((e) => e.type === 'snowmanThrow' && e.targetId === m.id)).toBe(true);
    expect(s.units.some((u) => u.id === m.id)).toBe(false);
  });

  it('actionAt: ком летит по оси, выбранной прицелом', () => {
    const s = withKing(world());
    expect(actionAt(s, 'rollSnowball', { x: 3, y: 1 }).ok).toBe(true);
  });
});

describe('tick: сугробы и таяние', () => {
  it('сугроб на тёплой клетке тает за 4 с, на обычной — нет', () => {
    const s = withKing(world({}, [{ x: 2, y: 0, kind: 'warm' }]));
    s.snow = 8;
    buildSnowdrift(s, { x: 2, y: 0 });
    expect(s.grid.get(2, 0).snowdrift?.meltMsLeft).toBe(4000);
    run(s, 3900);
    expect(s.grid.get(2, 0).snowdrift).not.toBeNull();
    const events = run(s, 200);
    expect(s.grid.get(2, 0).snowdrift).toBeNull();
    expect(events.some((e) => e.type === 'melt')).toBe(true);

    const s2 = withKing(world());
    s2.snow = 8;
    buildSnowdrift(s2, { x: 2, y: 0 });
    run(s2, 20000);
    expect(s2.grid.get(2, 0).snowdrift).not.toBeNull();
  });
});

describe('tick: мыши', () => {
  it('обычная идёт 0,5 клетки/с, шахтёрская 1 клетка/с', () => {
    const s = withKing(world({ gridWidth: 12, nutcracker: { x: 1, y: 0 } }, [{ x: 11, y: 2, kind: 'nora' }]));
    const a = addUnit(s, 'mouse', { x: 8, y: 2 }, 5);
    const b = addUnit(s, 'minerMouse', { x: 8, y: 0 }, 5);
    run(s, 4000);
    const stepsA = Math.abs(8 - a.pos.x) + Math.abs(a.pos.y - 2);
    const stepsB = Math.abs(8 - b.pos.x) + Math.abs(b.pos.y - 0);
    expect(stepsA).toBeGreaterThanOrEqual(2);
    expect(stepsA).toBeLessThanOrEqual(3);
    expect(stepsB).toBeGreaterThanOrEqual(4);
    expect(stepsB).toBeLessThanOrEqual(5);
  });

  it('путь к ёлке по BFS обходит камни, мышь дошла — минус сердце', () => {
    const s = withKing(world({ gridHeight: 3 }, [{ x: 2, y: 1, kind: 'rock' }, { x: 3, y: 1, kind: 'rock' }]));
    s.units = s.units.filter((u) => u.kind !== 'mouseKing');
    addUnit(s, 'mouseKing', { x: 5, y: 2 }, 99).stunned = 99999;
    addUnit(s, 'mouse', { x: 4, y: 1 });
    const events = run(s, 12000);
    expect(events.some((e) => e.type === 'heartLost')).toBe(true);
    expect(s.hearts).toBe(balance.hearts - 1);
  });

  it('пересчёт пути при изменении препятствий: сугроб на прямом пути — мышь идёт в обход', () => {
    const s = withKing(world({ nutcracker: { x: 3, y: 0 } }));
    s.snow = 8;
    const straight = findShortestPath(s.grid, { x: 4, y: 1 }, { x: 0, y: 1 });
    expect(straight!.map((p) => p.x + ',' + p.y)).toContain('3,1');
    buildSnowdrift(s, { x: 3, y: 1 });
    const detour = findShortestPath(s.grid, { x: 4, y: 1 }, { x: 0, y: 1 });
    expect(detour).not.toBeNull();
    expect(detour!.map((p) => p.x + ',' + p.y)).not.toContain('3,1');
  });

  it('тупик: мышь ломает ближайший сугроб за 2 с', () => {
    // Коридор высотой 1: сугроб полностью перекрывает путь.
    const s = withKing(world({ gridHeight: 2, nutcracker: { x: 1, y: 0 } }, [{ x: 3, y: 1, kind: 'rock' }, { x: 2, y: 1, kind: 'rock' }, { x: 1, y: 1, kind: 'rock' }]));
    s.snow = 8;
    s.units.find((u) => u.kind === 'nutcracker')!.pos = { x: 3, y: 0 };
    s.grid = s.grid.set(2, 0, { kind: 'snow', snowdrift: { meltMsLeft: null } });
    s.grid = s.grid.set(0, 0, { kind: 'snow', snowdrift: null });
    // ёлка стоит в (0,1), к ней ведёт (0,0) → (0,1); путь идёт через (2,0) сугроб
    const m = addUnit(s, 'mouse', { x: 4, y: 0 });
    s.units.find((u) => u.kind === 'nutcracker')!.pos = { x: 5, y: 0 };
    const events: GameEvent[] = [];
    for (let i = 0; i < 80; i++) events.push(...tick(s));
    const start = events.find((e) => e.type === 'breakStart');
    expect(start).toBeDefined();
    expect(events.some((e) => e.type === 'melt')).toBe(true);
    expect(m.pos.x).toBeLessThan(4);
  });

  it('свечная мышь растапливает сугроб на пути', () => {
    const s = withKing(world({ gridHeight: 2 }, [{ x: 1, y: 1, kind: 'rock' }, { x: 3, y: 1, kind: 'rock' }, { x: 2, y: 1, kind: 'rock' }]));
    s.units.find((u) => u.kind === 'nutcracker')!.pos = { x: 5, y: 0 };
    s.grid = s.grid.set(2, 0, { kind: 'snow', snowdrift: { meltMsLeft: null } });
    addUnit(s, 'candleMouse', { x: 4, y: 0 }, 2);
    const events = run(s, 4000);
    expect(events.some((e) => e.type === 'melt')).toBe(true);
  });

  it('лёд: мышь, зашедшая на лёд, оглушена 2 с', () => {
    const s = withKing(world({}, [{ x: 3, y: 1, kind: 'ice' }]));
    const m = addUnit(s, 'mouse', { x: 4, y: 1 });
    const events = run(s, 2200);
    expect(events.some((e) => e.type === 'stunned' && e.unitId === m.id && e.ms === 2000)).toBe(true);
  });

  it('мышь ждёт в коридоре за оглушённой мышью', () => {
    const s = withKing(world({ gridHeight: 2, nutcracker: { x: 5, y: 0 } }, [
      { x: 1, y: 1, kind: 'rock' }, { x: 2, y: 1, kind: 'rock' }, { x: 3, y: 1, kind: 'rock' }, { x: 4, y: 1, kind: 'rock' },
    ]));
    const front = addUnit(s, 'mouse', { x: 3, y: 0 });
    front.stunned = 99999;
    const back = addUnit(s, 'mouse', { x: 4, y: 0 });
    run(s, 3000);
    expect(back.pos).toEqual({ x: 4, y: 0 });
  });
});

describe('tick: спавн по таймеру и Король', () => {
  it('мыши появляются в норах по расписанию, интервал сокращается', () => {
    const s = world({
      spawn: { firstMs: 1000, intervalMs: 4000, minIntervalMs: 1000, accel: 0.5, count: 4, types: ['mouse'] },
    });
    s.rules = { ...s.rules, winOn: 'clear' };
    const at = s.rules.spawns.map((e) => e.atMs);
    expect(at).toEqual([1000, 5000, 7000, 8000]);
    expect(s.rules.spawns.every((e) => e.nora.x === 5 && e.nora.y === 1)).toBe(true);
    expect(s.units.filter((u) => u.kind === 'mouse')).toHaveLength(0);
    run(s, 900);
    expect(s.units.filter((u) => u.kind === 'mouse')).toHaveLength(0);
    const events = run(s, 200);
    expect(events.filter((e) => e.type === 'spawn')).toHaveLength(1);
    expect(s.spawnsDone).toBe(1);
  });

  it('победа только когда все мыши появились и остановлены', () => {
    const s = world({ spawn: { firstMs: 200, intervalMs: 500, minIntervalMs: 500, accel: 1, count: 1, types: ['mouse'] } });
    s.rules = { ...s.rules, winOn: 'clear' };
    run(s, 100);
    expect(s.status).toBe('playing');
    run(s, 200);
    const m = s.units.find((u) => u.kind === 'mouse')!;
    expect(m).toBeDefined();
    s.units = s.units.filter((u) => u.id !== m.id);
    tick(s);
    expect(s.status).toBe('won');
  });

  it('Король призывает мышь каждые 14 с; оглушённый не призывает', () => {
    const s = world({ king: { x: 5, y: 1 } }, [{ x: 5, y: 0, kind: 'nora' }]);
    s.rules = { ...s.rules, winOn: 'king' };
    const noMice = (): number => s.units.filter((u) => u.kind === 'mouse').length;
    const events = run(s, 13900);
    expect(events.some((e) => e.type === 'summon')).toBe(false);
    run(s, 200);
    expect(noMice()).toBe(1);

    const s2 = world({ king: { x: 5, y: 1 } }, [{ x: 5, y: 0, kind: 'nora' }]);
    const king = s2.units.find((u) => u.kind === 'mouseKing')!;
    king.stunned = 2000;
    run(s2, 2000);
    expect(s2.units.filter((u) => u.kind === 'mouse')).toHaveLength(0);
    expect(king.stunned).toBe(0);
  });

  it('оглушённый Король получает двойной урон', () => {
    const s = world({ king: { x: 5, y: 1 } });
    const king = s.units.find((u) => u.kind === 'mouseKing')!;
    king.stunned = 2000;
    s.units.find((u) => u.kind === 'nutcracker')!.pos = { x: 3, y: 1 };
    rollSnowball(s, { dx: 1, dy: 0 });
    run(s, 600);
    expect(king.hp).toBe(balance.king.hp - 2);
  });

  it('победа над Королём заканчивает уровень, лимит времени и 0 сердец — поражение', () => {
    const s = world({ king: { x: 5, y: 1 }, timeLimitSec: 1 });
    s.units.find((u) => u.kind === 'mouseKing')!.hp = 0.5;
    s.units.find((u) => u.kind === 'nutcracker')!.pos = { x: 3, y: 1 };
    rollSnowball(s, { dx: 1, dy: 0 });
    run(s, 600);
    expect(s.status).toBe('won');

    const s2 = world({ king: { x: 5, y: 1 }, timeLimitSec: 1 });
    const ev = run(s2, 1100);
    expect(s2.status).toBe('lost');
    expect(ev.some((e) => e.type === 'lose' && e.reason === 'time')).toBe(true);

    const s3 = world({ king: { x: 5, y: 1 } });
    s3.hearts = 1;
    addUnit(s3, 'mouse', { x: 1, y: 1 });
    run(s3, 2200);
    expect(s3.status).toBe('lost');
  });
});

describe('прицел и защита от ошибок', () => {
  it('ком летит по оси к клетке-прицелу (по большей оси)', () => {
    const s = withKing(world({ nutcracker: { x: 2, y: 1 } }));
    expect(actionAt(s, 'rollSnowball', { x: 5, y: 2 }).ok).toBe(true);
    expect(s.units.find((u) => u.kind === 'snowball')!.dir).toEqual({ dx: 1, dy: 0 });
    const t = withKing(world({ nutcracker: { x: 2, y: 1 } }));
    expect(actionAt(t, 'rollSnowball', { x: 2, y: 1 })).toMatchObject({ ok: false, code: 'noDirection' });
  });

  it('отказ даёт код причины: вне поля, препятствие, занято, нет снега, перезарядка', () => {
    const s = withKing(world({ nutcracker: { x: 2, y: 1 } }, [{ x: 3, y: 1, kind: 'rock' }]));
    s.snow = 8;
    expect(actionAt(s, 'buildSnowdrift', { x: 9, y: 9 })).toMatchObject({ ok: false, code: 'outOfField' });
    expect(actionAt(s, 'buildSnowdrift', { x: 3, y: 1 })).toMatchObject({ ok: false, code: 'blocked' });
    addUnit(s, 'mouse', { x: 2, y: 0 });
    expect(actionAt(s, 'placeSnowman', { x: 2, y: 0 })).toMatchObject({ ok: false, code: 'occupied' });
    s.snow = 0;
    expect(actionAt(s, 'buildSnowdrift', { x: 1, y: 1 })).toMatchObject({ ok: false, code: 'noSnow' });
    s.snow = 8;
    expect(actionAt(s, 'buildSnowdrift', { x: 1, y: 1 }).ok).toBe(true);
    expect(actionAt(s, 'buildSnowdrift', { x: 1, y: 2 })).toMatchObject({ ok: false, code: 'cooldown' });
  });

  it('быстрые повторы не тратят снег дважды', () => {
    const s = withKing(world());
    s.snow = 5;
    actionAt(s, 'rollSnowball', { x: 4, y: 0 });
    actionAt(s, 'rollSnowball', { x: 4, y: 0 });
    actionAt(s, 'rollSnowball', { x: 4, y: 0 });
    expect(s.snow).toBe(4);
    expect(s.units.filter((u) => u.kind === 'snowball')).toHaveLength(1);
  });

  it('медленные мыши: обычная 0,5, шахтёрская 1 клетка/с', () => {
    expect(balance.mice.normal.cellsPerSecond).toBe(0.5);
    expect(balance.mice.candle.cellsPerSecond).toBe(0.5);
    expect(balance.mice.miner.cellsPerSecond).toBe(1);
    expect(balance.king.summonEveryMs).toBe(14000);
  });

  it('на узком экране мыши на 20% медленнее (множитель сцены), по умолчанию 1', () => {
    expect(balance.mice.smallScreenSpeedMultiplier).toBe(0.8);
    expect(balance.mice.smallScreenWidthPx).toBe(900);
    const fast = withKing(world({ gridWidth: 12 }, [{ x: 11, y: 2, kind: 'nora' }]));
    const slow = withKing(world({ gridWidth: 12 }, [{ x: 11, y: 2, kind: 'nora' }]));
    slow.mouseSpeedScale = balance.mice.smallScreenSpeedMultiplier;
    const a = addUnit(fast, 'mouse', { x: 8, y: 2 }, 5);
    const b = addUnit(slow, 'mouse', { x: 8, y: 2 }, 5);
    run(fast, 100);
    run(slow, 100);
    expect(a.move!.totalMs).toBe(2000);
    expect(b.move!.totalMs).toBe(2500);
  });
});
