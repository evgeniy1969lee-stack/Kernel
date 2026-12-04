import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Grid } from '../src/game/Grid.ts';
import type { Tile } from '../src/game/types.ts';

const plain: Tile = { kind: 'path', snowdrift: null };
const drift: Tile = { kind: 'snow', snowdrift: { meltTurnsLeft: null } };
const tree: Tile = { kind: 'tree', snowdrift: null };

function empty(w: number, h: number): Grid {
  return Grid.create(w, h, () => plain);
}

test('inBounds: границы поля включаются, за пределами — нет', () => {
  const g = empty(4, 3);
  assert.equal(g.inBounds(0, 0), true);
  assert.equal(g.inBounds(3, 2), true);
  assert.equal(g.inBounds(4, 0), false);
  assert.equal(g.inBounds(0, 3), false);
  assert.equal(g.inBounds(-1, 0), false);
  assert.equal(g.inBounds(1.5, 1), false);
});

test('get и set: set возвращает новую сетку, старая не меняется', () => {
  const g = empty(3, 3);
  const g2 = g.set(1, 1, drift);
  assert.deepEqual(g.get(1, 1), plain);
  assert.deepEqual(g2.get(1, 1), drift);
  assert.notEqual(g, g2);
});

test('get и set вне поля бросают ошибку', () => {
  const g = empty(2, 2);
  assert.throws(() => g.get(2, 0), RangeError);
  assert.throws(() => g.set(0, -1, plain), RangeError);
});

test('конструктор проверяет размер массива клеток', () => {
  assert.throws(() => new Grid(2, 2, [plain, plain, plain]), /ожидалось 4/);
});

test('neighbors в центре поля: четыре соседа', () => {
  const g = empty(3, 3);
  const n = g.neighbors(1, 1);
  assert.equal(n.length, 4);
  assert.deepEqual(
    n.map((p) => `${p.x},${p.y}`).sort(),
    ['0,1', '1,0', '1,2', '2,1'],
  );
});

test('neighbors в углу поля: два соседа', () => {
  const g = empty(3, 3);
  const n = g.neighbors(0, 0).map((p) => `${p.x},${p.y}`).sort();
  assert.deepEqual(n, ['0,1', '1,0']);
});

test('neighbors на краю поля: три соседа', () => {
  const g = empty(3, 3);
  assert.equal(g.neighbors(1, 0).length, 3);
});

test('line: идёт по прямой и не включает стартовую клетку', () => {
  const g = empty(5, 1);
  const cells = g.line({ x: 0, y: 0 }, { dx: 1, dy: 0 }, 3);
  assert.deepEqual(cells, [
    { x: 1, y: 0 },
    { x: 2, y: 0 },
    { x: 3, y: 0 },
  ]);
});

test('line: останавливается на краю поля', () => {
  const g = empty(3, 1);
  const cells = g.line({ x: 0, y: 0 }, { dx: 1, dy: 0 }, 10);
  assert.deepEqual(cells, [
    { x: 1, y: 0 },
    { x: 2, y: 0 },
  ]);
});

test('line: возвращает клетки до первого препятствия, препятствие не включает', () => {
  // ряд: path, path, drift, path
  const g = empty(4, 1).set(2, 0, drift);
  const cells = g.line({ x: 0, y: 0 }, { dx: 1, dy: 0 }, 3);
  assert.deepEqual(cells, [{ x: 1, y: 0 }]);
});

test('line: ёлка тоже блокирует по умолчанию', () => {
  const g = empty(4, 1).set(1, 0, tree);
  assert.deepEqual(g.line({ x: 0, y: 0 }, { dx: 1, dy: 0 }, 3), []);
});

test('line: свой предикат препятствия', () => {
  const g = empty(4, 1).set(2, 0, drift);
  const cells = g.line({ x: 0, y: 0 }, { dx: 1, dy: 0 }, 3, () => false);
  assert.equal(cells.length, 3);
});

test('line по диагонали не выходит за поле', () => {
  const g = empty(3, 3);
  const cells = g.line({ x: 0, y: 0 }, { dx: 1, dy: 1 }, 5);
  assert.deepEqual(cells, [
    { x: 1, y: 1 },
    { x: 2, y: 2 },
  ]);
});
