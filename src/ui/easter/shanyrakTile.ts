import type Phaser from 'phaser';
import { colors } from '../theme';

// Процедурная плитка «шанырак»: круговой орнамент из трёх цветов камина.
// Оригинальная работа команды, без внешних ассетов.

export const SHANYRAK_TILE_KEY = 'easter-shanyrak-tile';
export const SHANYRAK_TILE_SIZE = 64;

const SPOKES = 12;          // количество «лучей» купола
const RING_PERIOD = 0.34;   // период концентрических колец (в долях радиуса)
const RING_WIDTH = 0.12;    // толщина кольца (в долях периода)
const SPOKE_WIDTH = 0.07;   // полуширина луча (в долях сектора)
const CENTER_RADIUS = 0.12; // радиус центрального диска

function hexToRgb(hex: number): [number, number, number] {
  return [(hex >> 16) & 0xff, (hex >> 8) & 0xff, hex & 0xff];
}

/**
 * Чистая функция: RGBA-пиксели плитки size×size (без DOM и Phaser).
 * Цвета: фон камина (panel), красный (primary) для колец, золото (accent) для лучей и центра.
 */
export function renderShanyrakPixels(size: number): Uint8ClampedArray {
  const data = new Uint8ClampedArray(size * size * 4);
  const half = size / 2;
  const base = hexToRgb(colors.panel);
  const ring = hexToRgb(colors.primary);
  const spoke = hexToRgb(colors.accent);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5 - half) / half;
      const dy = (y + 0.5 - half) / half;
      const r = Math.hypot(dx, dy);
      // Положение внутри сектора между лучами: 0 — на луче, 0.5 — посередине сектора.
      const sector = ((Math.atan2(dy, dx) / (2 * Math.PI)) * SPOKES + SPOKES) % 1;
      const distToSpoke = Math.min(sector, 1 - sector);
      const onSpoke = r < 0.9 && distToSpoke < SPOKE_WIDTH;
      const ringPhase = (r / RING_PERIOD) % 1;
      const onRing = r > 0.2 && (ringPhase < RING_WIDTH || r > 0.95);
      const onCenter = r < CENTER_RADIUS;

      const color = onCenter || onSpoke ? spoke : onRing ? ring : base;
      const i = (y * size + x) * 4;
      data[i] = color[0];
      data[i + 1] = color[1];
      data[i + 2] = color[2];
      data[i + 3] = 255;
    }
  }
  return data;
}

/**
 * Создаёт текстуру плитки в сцене и возвращает её ключ.
 * Если текстура уже есть, ничего не перерисовывает.
 */
export function createShanyrakTexture(
  scene: Phaser.Scene,
  key: string = SHANYRAK_TILE_KEY,
  size: number = SHANYRAK_TILE_SIZE,
): string {
  if (scene.textures.exists(key)) return key;

  const texture = scene.textures.createCanvas(key, size, size);
  if (!texture) throw new Error(`Не удалось создать текстуру «${key}»`);

  const ctx = texture.getContext();
  const image = ctx.createImageData(size, size);
  image.data.set(renderShanyrakPixels(size));
  ctx.putImageData(image, 0, 0);
  texture.refresh();
  return key;
}
