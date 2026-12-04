import { describe, it, expect } from 'vitest';
import { Grid } from '../src/game/Grid';
import type { Tile } from '../src/game/types';

const plain: Tile = { kind: 'path', snowdrift: null };
const drift: Tile = { kind: 'snow', snowdrift: { meltTurnsLeft: null } };
const tree: Tile = { kind: 'tree', snowdrift: null };

function empty(w: number, h: number): Grid {
  return Grid.create(w, h, () => plain);
}

describe('Grid', () => {
  it('inBounds: границы поля включаются, за пределами — нет', () => {
    const g = empty(4, 3);
    expect(g.inBounds(0, 0)).toBe(true);
    expect(g.inBounds(3, 2)).toBe(true);
    expect(g.inBounds(4, 0)).toBe(false);
    expect(g.inBounds(0, 3)).toBe(false);
    expect(g.inBounds(-1, 0)).toBe(false);
    expect(g.inBounds(1.5, 1)).toBe(false);
  });

  it('get и set: set возвращает новую сетку, старая не меняется', () => {
    const g = empty(3, 3);
    const g2 = g.set(1, 1, drift);
    expect(g.get(1, 1)).toEqual(plain);
    expect(g2.get(1, 1)).toEqual(drift);
    expect(g2).not.toBe(g);
  });

  it('get и set вне поля бросают ошибку', () => {
    const g = empty(2, 2);
    expect(() => g.get(2, 0)).toThrow(RangeError);
    expect(() => g.set(0, -1, plain)).toThrow(RangeError);
  });

  it('конструктор проверяет размер массива клеток', () => {
    expect(() => new Grid(2, 2, [plain, plain, plain])).toThrow(/ожидалось 4/);
  });

  it('neighbors в центре поля: четыре соседа', () => {
    const n = empty(3, 3).neighbors(1, 1).map((p) => `${p.x},${p.y}`).sort();
    expect(n).toEqual(['0,1', '1,0', '1,2', '2,1']);
  });

  it('neighbors в углу поля: два соседа', () => {
    const n = empty(3, 3).neighbors(0, 0).map((p) => `${p.x},${p.y}`).sort();
    expect(n).toEqual(['0,1', '1,0']);
  });

  it('neighbors на краю поля: три соседа', () => {
    expect(empty(3, 3).neighbors(1, 0)).toHaveLength(3);
  });

  it('line: идёт по прямой и не включает стартовую клетку', () => {
    const cells = empty(5, 1).line({ x: 0, y: 0 }, { dx: 1, dy: 0 }, 3);
    expect(cells).toEqual([
      { x: 1, y: 0 },
      { x: 2, y: 0 },
      { x: 3, y: 0 },
    ]);
  });

  it('line: останавливается на краю поля', () => {
    const cells = empty(3, 1).line({ x: 0, y: 0 }, { dx: 1, dy: 0 }, 10);
    expect(cells).toEqual([
      { x: 1, y: 0 },
      { x: 2, y: 0 },
    ]);
  });

  it('line: возвращает клетки до первого препятствия, препятствие не включает', () => {
    const g = empty(4, 1).set(2, 0, drift);
    expect(g.line({ x: 0, y: 0 }, { dx: 1, dy: 0 }, 3)).toEqual([{ x: 1, y: 0 }]);
  });

  it('line: ёлка тоже блокирует по умолчанию', () => {
    const g = empty(4, 1).set(1, 0, tree);
    expect(g.line({ x: 0, y: 0 }, { dx: 1, dy: 0 }, 3)).toEqual([]);
  });

  it('line: свой предикат препятствия', () => {
    const g = empty(4, 1).set(2, 0, drift);
    expect(g.line({ x: 0, y: 0 }, { dx: 1, dy: 0 }, 3, () => false)).toHaveLength(3);
  });

  it('line по диагонали не выходит за поле', () => {
    const cells = empty(3, 3).line({ x: 0, y: 0 }, { dx: 1, dy: 1 }, 5);
    expect(cells).toEqual([
      { x: 1, y: 1 },
      { x: 2, y: 2 },
    ]);
  });
});
