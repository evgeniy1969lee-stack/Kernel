// Модель сетки (задача C1). Без Phaser.
// Grid неизменяемый: set() возвращает новую сетку, а не меняет старую.
// Так состояние игры можно сравнивать и откатывать.

import type { Pos, Tile } from './types';

export type Dir = { dx: -1 | 0 | 1; dy: -1 | 0 | 1 };

export class Grid {
  readonly width: number;
  readonly height: number;
  private readonly tiles: readonly Tile[];

  constructor(width: number, height: number, tiles: readonly Tile[]) {
    if (tiles.length !== width * height) {
      throw new Error(`Grid: ожидалось ${width * height} клеток, получено ${tiles.length}`);
    }
    this.width = width;
    this.height = height;
    this.tiles = tiles;
  }

  /** Создаёт сетку, заполняя каждую клетку функцией fill(x, y). */
  static create(width: number, height: number, fill: (x: number, y: number) => Tile): Grid {
    const tiles: Tile[] = [];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        tiles.push(fill(x, y));
      }
    }
    return new Grid(width, height, tiles);
  }

  inBounds(x: number, y: number): boolean {
    return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && x < this.width && y >= 0 && y < this.height;
  }

  get(x: number, y: number): Tile {
    if (!this.inBounds(x, y)) {
      throw new RangeError(`Grid.get: клетка (${x}, ${y}) вне поля ${this.width}×${this.height}`);
    }
    return this.tiles[y * this.width + x]!;
  }

  /** Возвращает новую сетку с заменённой клеткой. Исходная не меняется. */
  set(x: number, y: number, tile: Tile): Grid {
    if (!this.inBounds(x, y)) {
      throw new RangeError(`Grid.set: клетка (${x}, ${y}) вне поля ${this.width}×${this.height}`);
    }
    const next = this.tiles.slice();
    next[y * this.width + x] = tile;
    return new Grid(this.width, this.height, next);
  }

  /** Четыре соседние клетки, которые лежат внутри поля. */
  neighbors(x: number, y: number): Pos[] {
    const candidates: Pos[] = [
      { x: x - 1, y },
      { x: x + 1, y },
      { x, y: y - 1 },
      { x, y: y + 1 },
    ];
    return candidates.filter((p) => this.inBounds(p.x, p.y));
  }

  /**
   * Клетки по прямой от `from` в направлении `dir`, длиной до `length`.
   * Стартовая клетка не включается. Возвращает клетки до первой заблокированной
   * (она тоже не включается) или до края поля.
   * По умолчанию заблокирована клетка со сугробом или ёлка.
   */
  line(
    from: Pos,
    dir: Dir,
    length: number,
    isBlocked: (tile: Tile) => boolean = defaultIsBlocked,
  ): Pos[] {
    const result: Pos[] = [];
    let x = from.x;
    let y = from.y;
    for (let i = 0; i < length; i++) {
      x += dir.dx;
      y += dir.dy;
      if (!this.inBounds(x, y)) break;
      if (isBlocked(this.get(x, y))) break;
      result.push({ x, y });
    }
    return result;
  }
}

function defaultIsBlocked(tile: Tile): boolean {
  return tile.snowdrift !== null || tile.kind === 'tree' || tile.kind === 'rock';
}
