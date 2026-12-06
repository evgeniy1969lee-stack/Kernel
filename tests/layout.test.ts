import { fitScale, minTextSize } from '../src/ui/layout';
import { describe, it, expect } from 'vitest';
import { FIELD_AREA, layoutFor, tileAt, tileCenter } from '../src/ui/layout';

const SIZES: Array<[number, number]> = [
  [4, 4],
  [6, 6],
  [8, 5],
  [5, 9],
];

describe('layoutFor', () => {
  it.each(SIZES)('поле %i×%i целиком помещается в область, tileSize целый', (w, h) => {
    const l = layoutFor(w, h, FIELD_AREA.width, FIELD_AREA.height, FIELD_AREA.x, FIELD_AREA.y);
    expect(Number.isInteger(l.tileSize)).toBe(true);
    expect(l.tileSize).toBeGreaterThan(0);
    expect(l.offsetX).toBeGreaterThanOrEqual(FIELD_AREA.x);
    expect(l.offsetY).toBeGreaterThanOrEqual(FIELD_AREA.y);
    expect(l.offsetX + w * l.tileSize).toBeLessThanOrEqual(FIELD_AREA.x + FIELD_AREA.width);
    expect(l.offsetY + h * l.tileSize).toBeLessThanOrEqual(FIELD_AREA.y + FIELD_AREA.height);
  });

  it('tileSize максимален: на единицу больше уже не влезет', () => {
    const l = layoutFor(6, 6, 1280, 520);
    expect(l.tileSize).toBe(86); // 520 / 6 = 86.6
    expect(7 * 87).toBeGreaterThan(520);
    expect(6 * (l.tileSize + 1)).toBeGreaterThan(520);
  });

  it('широкая область ограничена высотой, высокая — шириной', () => {
    expect(layoutFor(4, 4, 1000, 200).tileSize).toBe(50);
    expect(layoutFor(4, 4, 200, 1000).tileSize).toBe(50);
  });

  it('центрирует поле: отступы по краям равны с точностью до пикселя', () => {
    const l = layoutFor(5, 4, 1280, 520, 0, 90);
    const left = l.offsetX - 0;
    const right = 1280 - (l.offsetX + 5 * l.tileSize);
    const top = l.offsetY - 90;
    const bottom = 90 + 520 - (l.offsetY + 4 * l.tileSize);
    expect(Math.abs(left - right)).toBeLessThanOrEqual(1);
    expect(Math.abs(top - bottom)).toBeLessThanOrEqual(1);
  });

  it('начало области прибавляется к смещениям', () => {
    const a = layoutFor(4, 4, 400, 400);
    const b = layoutFor(4, 4, 400, 400, 30, 50);
    expect(b.offsetX - a.offsetX).toBe(30);
    expect(b.offsetY - a.offsetY).toBe(50);
  });

  it('бросает ошибку на нулевых, отрицательных и слишком малых размерах', () => {
    expect(() => layoutFor(0, 4, 100, 100)).toThrow(RangeError);
    expect(() => layoutFor(4, -1, 100, 100)).toThrow(RangeError);
    expect(() => layoutFor(4, 4, 0, 100)).toThrow(RangeError);
    expect(() => layoutFor(4, 4, 100, NaN)).toThrow(RangeError);
    expect(() => layoutFor(10, 10, 5, 5)).toThrow(RangeError);
  });
});

describe('tileAt', () => {
  const l = layoutFor(6, 6, 1280, 520, 0, 90);
  const { tileSize: s, offsetX: ox, offsetY: oy } = l;

  it('центр клетки', () => {
    expect(tileAt(ox + 2 * s + s / 2, oy + 3 * s + s / 2, l)).toEqual({ x: 2, y: 3 });
  });

  it('левый верхний пиксель клетки включён', () => {
    expect(tileAt(ox, oy, l)).toEqual({ x: 0, y: 0 });
    expect(tileAt(ox + 4 * s, oy + 1 * s, l)).toEqual({ x: 4, y: 1 });
  });

  it('последний пиксель клетки ещё в ней, следующий — в соседней', () => {
    expect(tileAt(ox + s - 1, oy, l)).toEqual({ x: 0, y: 0 });
    expect(tileAt(ox + s, oy, l)).toEqual({ x: 1, y: 0 });
    expect(tileAt(ox, oy + s, l)).toEqual({ x: 0, y: 1 });
  });

  it('правая и нижняя граница поля исключены', () => {
    expect(tileAt(ox + 6 * s, oy, l)).toBeNull();
    expect(tileAt(ox, oy + 6 * s, l)).toBeNull();
    expect(tileAt(ox + 6 * s - 1, oy + 6 * s - 1, l)).toEqual({ x: 5, y: 5 });
  });

  it('вне поля со всех сторон', () => {
    expect(tileAt(ox - 1, oy + s, l)).toBeNull();
    expect(tileAt(ox + s, oy - 1, l)).toBeNull();
    expect(tileAt(ox + 6 * s + 50, oy + s, l)).toBeNull();
    expect(tileAt(ox + s, oy + 6 * s + 50, l)).toBeNull();
  });

  it('отрицательные и нечисловые координаты', () => {
    expect(tileAt(-100, -100, l)).toBeNull();
    expect(tileAt(NaN, 10, l)).toBeNull();
    expect(tileAt(Infinity, 10, l)).toBeNull();
  });
});

describe('tileCenter ↔ tileAt', () => {
  it.each(SIZES)('для поля %i×%i каждая клетка находится по своему центру', (w, h) => {
    const l = layoutFor(w, h, FIELD_AREA.width, FIELD_AREA.height, FIELD_AREA.x, FIELD_AREA.y);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const c = tileCenter({ x, y }, l);
        expect(tileAt(c.x, c.y, l)).toEqual({ x, y });
      }
    }
  });
});

describe('minTextSize: текст не меньше 14 px на экране телефона', () => {
  it('на широком экране возвращает размер как есть', () => {
    expect(minTextSize(13, { w: 1280, h: 720 })).toBe(13);
    expect(minTextSize(13, null)).toBe(13);
  });
  it('на 844×390 (масштаб ≈ 0,54 по высоте) увеличивает до 14 px на экране', () => {
    const size = { w: 844, h: 390 };
    const scale = fitScale(size.w, size.h);
    for (const px of [13, 16, 18]) expect(minTextSize(px, size) * scale).toBeGreaterThanOrEqual(14);
    expect(minTextSize(40, size)).toBe(40);
  });
});
