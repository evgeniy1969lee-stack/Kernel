// Единый модуль изометрической проекции (этап 2).
// Чистая математика без импортов Phaser: используется и GameScene, и вводом Беки,
// и тестируется в Node (tests/iso.test.ts).

import type { Pos } from '../game/types';

export interface IsoRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ScreenPoint {
  x: number;
  y: number;
}

export interface IsoLayout {
  /** Ширина поля в клетках. */
  width: number;
  /** Высота поля в клетках. */
  height: number;
  /** Ширина изометрического ромба (от левой до правой вершины). */
  tileWidth: number;
  /** Высота изометрического ромба (от верхней до нижней вершины). */
  tileHeight: number;
  /** Половина ширины ромба. */
  halfW: number;
  /** Половина высоты ромба. */
  halfH: number;
  /** Высота объёмной боковой грани плитки (3D-толщина сугроба/льда). */
  thickness: number;
  /** Экранная координата X центра клетки (0, 0). */
  originX: number;
  /** Экранная координата Y центра клетки (0, 0). */
  originY: number;
  /** Вписанный прямоугольник всего изометрического поля (с толщиной граней). */
  bounds: IsoRect;
}

/** Игровая область для изометрического поля на экране 1280×720 (между HUD и ActionBar). */
export const ISO_FIELD_AREA: IsoRect = {
  x: 110,
  y: 120,
  width: 1060,
  height: 455,
};

function assertPositive(name: string, value: number): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`isoLayoutFor: ${name} должно быть положительным, получено ${value}`);
  }
}

/**
 * Рассчитывает изометрическую раскладку поля width×height так,
 * чтобы все ромбы (с 3D-толщиной и запасом сверху под высокие спрайты)
 * целиком вписывались и центрировались в заданной области.
 *
 * Ориентация (совпадает с Концептом 1):
 * - x растёт вправо-вниз (от ёлки слева к норам/Королю справа-снизу);
 * - y растёт влево-вниз (камин на y=0..1 оказывается справа-сверху).
 */
export function isoLayoutFor(
  width: number,
  height: number,
  area: IsoRect = ISO_FIELD_AREA,
): IsoLayout {
  assertPositive('width', width);
  assertPositive('height', height);
  assertPositive('area.width', area.width);
  assertPositive('area.height', area.height);

  const span = width + height;
  const maxHalfWByWidth = area.width / span;
  // Высота поля = span * halfH + thickness (~0.34 * tileH) + небольшой запас сверху под спрайты.
  const heightFactor = span * 0.5 + 0.34 + 0.35;
  const maxHalfWByHeight = area.height / heightFactor;

  const halfW = Math.floor(Math.min(maxHalfWByWidth, maxHalfWByHeight));
  if (halfW < 4) {
    throw new RangeError(
      `isoLayoutFor: поле ${width}×${height} не помещается в область ${area.width}×${area.height}`,
    );
  }

  const halfH = Math.max(2, Math.floor(halfW * 0.5));
  const tileWidth = halfW * 2;
  const tileHeight = halfH * 2;
  const thickness = Math.max(4, Math.round(tileHeight * 0.34));

  const boardW = span * halfW;
  const boardH = span * halfH + thickness;

  const leftEdge = area.x + Math.floor((area.width - boardW) / 2);
  const freeY = Math.max(0, area.height - boardH);
  // Слегка смещаем поле ниже середины, оставляя запас под верхушки высоких спрайтов сверху.
  const topEdge = area.y + Math.floor(freeY * 0.58);

  const originX = leftEdge + height * halfW;
  const originY = topEdge + halfH;

  return {
    width,
    height,
    tileWidth,
    tileHeight,
    halfW,
    halfH,
    thickness,
    originX,
    originY,
    bounds: {
      x: leftEdge,
      y: topEdge,
      width: boardW,
      height: boardH,
    },
  };
}

/** Проекция координат клетки (x, y) в экранный/мировой центр изометрического ромба. */
export function tileToScreen(pos: Pos, layout: IsoLayout): ScreenPoint {
  return {
    x: layout.originX + (pos.x - pos.y) * layout.halfW,
    y: layout.originY + (pos.x + pos.y) * layout.halfH,
  };
}

/** Обратная проекция: экранная/мировая точка → клетка поля или null, если точка вне сетки. */
export function screenToTile(px: number, py: number, layout: IsoLayout): Pos | null {
  if (!Number.isFinite(px) || !Number.isFinite(py)) return null;
  const dx = (px - layout.originX) / layout.halfW;
  const dy = (py - layout.originY) / layout.halfH;
  const u = (dx + dy) / 2;
  const v = (dy - dx) / 2;
  const x = Math.floor(u + 0.5);
  const y = Math.floor(v + 0.5);
  if (x < 0 || y < 0 || x >= layout.width || y >= layout.height) {
    return null;
  }
  return { x, y };
}

/** Четыре вершины ромба клетки в мировых координатах: верх, право, низ, лево. */
export function tileDiamondPoints(pos: Pos, layout: IsoLayout): [ScreenPoint, ScreenPoint, ScreenPoint, ScreenPoint] {
  const c = tileToScreen(pos, layout);
  return [
    { x: c.x, y: c.y - layout.halfH },
    { x: c.x + layout.halfW, y: c.y },
    { x: c.x, y: c.y + layout.halfH },
    { x: c.x - layout.halfW, y: c.y },
  ];
}

/** Прямоугольник вокруг клетки (удобно для подсветки туториала и фокуса). */
export function tileBounds(pos: Pos, layout: IsoLayout): IsoRect {
  const c = tileToScreen(pos, layout);
  return {
    x: c.x - layout.halfW,
    y: c.y - layout.halfH,
    width: layout.tileWidth,
    height: layout.tileHeight,
  };
}

/** Значение глубины сортировки для клетки/юнита: чем больше x + y, тем ближе к зрителю. */
export function isoDepth(pos: Pos, layerOffset = 0): number {
  return (pos.x + pos.y) * 10 + layerOffset;
}
