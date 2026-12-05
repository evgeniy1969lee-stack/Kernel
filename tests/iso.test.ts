import { describe, it, expect } from 'vitest';
import {
  ISO_FIELD_AREA,
  isoDepth,
  isoLayoutFor,
  screenToTile,
  tileBounds,
  tileDiamondPoints,
  tileToScreen,
} from '../src/ui/iso';

const GRID_SIZES: Array<[number, number]> = [
  [4, 4],
  [6, 6],
  [7, 7],
];

describe('iso projection (src/ui/iso.ts)', () => {
  it.each(GRID_SIZES)('поле %i×%i целиком помещается в ISO_FIELD_AREA без обрезки', (w, h) => {
    const layout = isoLayoutFor(w, h, ISO_FIELD_AREA);

    expect(layout.halfW).toBeGreaterThan(0);
    expect(layout.halfH).toBeGreaterThan(0);
    expect(layout.bounds.x).toBeGreaterThanOrEqual(ISO_FIELD_AREA.x);
    expect(layout.bounds.y).toBeGreaterThanOrEqual(ISO_FIELD_AREA.y);
    expect(layout.bounds.x + layout.bounds.width).toBeLessThanOrEqual(
      ISO_FIELD_AREA.x + ISO_FIELD_AREA.width,
    );
    expect(layout.bounds.y + layout.bounds.height).toBeLessThanOrEqual(
      ISO_FIELD_AREA.y + ISO_FIELD_AREA.height,
    );
  });

  it.each(GRID_SIZES)('каждая клетка %i×%i однозначно переводится туда и обратно', (w, h) => {
    const layout = isoLayoutFor(w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const pt = tileToScreen({ x, y }, layout);
        expect(screenToTile(pt.x, pt.y, layout)).toEqual({ x, y });

        // Смещения внутри ромба (40% от половины диагонали) попадают в ту же клетку
        expect(screenToTile(pt.x + layout.halfW * 0.4, pt.y, layout)).toEqual({ x, y });
        expect(screenToTile(pt.x - layout.halfW * 0.4, pt.y, layout)).toEqual({ x, y });
        expect(screenToTile(pt.x, pt.y + layout.halfH * 0.4, layout)).toEqual({ x, y });
        expect(screenToTile(pt.x, pt.y - layout.halfH * 0.4, layout)).toEqual({ x, y });
      }
    }
  });

  it('точки за пределами поля и невалидные числа возвращают null', () => {
    const layout = isoLayoutFor(6, 6);
    expect(screenToTile(0, 0, layout)).toBeNull();
    expect(screenToTile(1280, 720, layout)).toBeNull();
    expect(screenToTile(NaN, 200, layout)).toBeNull();
    expect(screenToTile(Infinity, 200, layout)).toBeNull();
  });

  it('ориентация совпадает с Концептом 1: ёлка (0,3) слева, камин (3,0) справа-сверху, Король (6,3) справа-снизу', () => {
    const layout = isoLayoutFor(7, 7);
    const tree = tileToScreen({ x: 0, y: 3 }, layout);
    const fireplace = tileToScreen({ x: 3, y: 0 }, layout);
    const king = tileToScreen({ x: 6, y: 3 }, layout);

    expect(tree.x).toBeLessThan(fireplace.x);
    expect(fireplace.y).toBeLessThanOrEqual(tree.y);
    expect(king.x).toBeGreaterThan(tree.x);
    expect(king.y).toBeGreaterThan(fireplace.y);
  });

  it('глубина isoDepth растёт по x + y, а tileDiamondPoints и tileBounds согласованы', () => {
    const layout = isoLayoutFor(6, 6);
    expect(isoDepth({ x: 1, y: 2 })).toBeLessThan(isoDepth({ x: 2, y: 2 }));
    expect(isoDepth({ x: 2, y: 2 }, 0)).toBeLessThan(isoDepth({ x: 2, y: 2 }, 5));

    const pts = tileDiamondPoints({ x: 2, y: 1 }, layout);
    const b = tileBounds({ x: 2, y: 1 }, layout);
    expect(pts[0].y).toBe(b.y);
    expect(pts[1].x).toBe(b.x + b.width);
    expect(pts[2].y).toBe(b.y + b.height);
    expect(pts[3].x).toBe(b.x);
  });
});
