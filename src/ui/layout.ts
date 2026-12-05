// Раскладка игрового поля (задача C2). Чистая математика, без Phaser:
// тестируется в Node (tests/layout.test.ts).

import type { Pos } from '../game/types';

/** Логический размер экрана (Phaser.Scale.FIT масштабирует его под окно). */
export const SCREEN_WIDTH = 1280;
export const SCREEN_HEIGHT = 720;

// Место под HUD и ActionBar: здесь их не рисуем, только оставляем отступы.
export const HUD_TOP = 145;
export const BAR_BOTTOM = 135;
export const ACTION_BUTTON_WIDTH = 228;
export const ACTION_BUTTON_HEIGHT = 82;
export const ACTION_BUTTON_Y = 630;
export const ACTION_BUTTON_FIRST_X = 150;
export const ACTION_BUTTON_STEP = 245;

/** Область экрана, в которую вписывается поле. */
export const FIELD_AREA = {
  x: 0,
  y: HUD_TOP,
  width: SCREEN_WIDTH,
  height: SCREEN_HEIGHT - HUD_TOP - BAR_BOTTOM,
} as const;

export interface Layout {
  /** Сторона квадратной клетки в пикселях (целое число). */
  tileSize: number;
  /** Экранная координата левого края поля. */
  offsetX: number;
  /** Экранная координата верхнего края поля. */
  offsetY: number;
  /** Ширина поля в клетках. */
  width: number;
  /** Высота поля в клетках. */
  height: number;
}

function assertPositive(name: string, value: number): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`layoutFor: ${name} должно быть положительным числом, получено ${value}`);
  }
}

/**
 * Считает раскладку поля width×height клеток в области areaW×areaH.
 * Берётся наибольший целый tileSize, при котором поле целиком помещается;
 * поле центрируется в области. offsetX/offsetY — экранные координаты левого
 * верхнего угла поля: к ним уже прибавлено начало области (areaX, areaY).
 *
 * Бросает RangeError, если любой размер не положителен, либо область меньше
 * одного пикселя на клетку (tileSize получился бы 0).
 */
export function layoutFor(
  width: number,
  height: number,
  areaW: number,
  areaH: number,
  areaX: number = 0,
  areaY: number = 0,
): Layout {
  assertPositive('width', width);
  assertPositive('height', height);
  assertPositive('areaW', areaW);
  assertPositive('areaH', areaH);

  const tileSize = Math.floor(Math.min(areaW / width, areaH / height));
  if (tileSize < 1) {
    throw new RangeError(
      `layoutFor: поле ${width}×${height} не помещается в область ${areaW}×${areaH}`,
    );
  }

  const offsetX = areaX + Math.floor((areaW - tileSize * width) / 2);
  const offsetY = areaY + Math.floor((areaH - tileSize * height) / 2);
  return { tileSize, offsetX, offsetY, width, height };
}

/**
 * Клетка под экранной точкой (px, py) или null, если точка вне поля.
 * Левая/верхняя граница клетки включается, правая/нижняя — нет.
 */
export function tileAt(px: number, py: number, layout: Layout): Pos | null {
  const { tileSize, offsetX, offsetY, width, height } = layout;
  const x = Math.floor((px - offsetX) / tileSize);
  const y = Math.floor((py - offsetY) / tileSize);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  if (x < 0 || y < 0 || x >= width || y >= height) return null;
  return { x, y };
}

/** Экранные координаты центра клетки. */
export function tileCenter(pos: Pos, layout: Layout): { x: number; y: number } {
  const { tileSize, offsetX, offsetY } = layout;
  return {
    x: offsetX + pos.x * tileSize + tileSize / 2,
    y: offsetY + pos.y * tileSize + tileSize / 2,
  };
}
