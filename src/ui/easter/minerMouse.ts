import type Phaser from 'phaser';
import { colors } from '../theme';

// Мышь-шахтёр: база — мышь из CC0-набора Kenney (public/assets/easter/miner_mouse.png),
// поверх неё процедурно рисуется шахтёрская лампа. Если базового файла нет,
// рисуется простая процедурная мышь, чтобы текстура создавалась всегда.

export const MINER_MOUSE_KEY = 'easter-miner-mouse';
export const MINER_MOUSE_BASE_KEY = 'easter-miner-mouse-base';
export const MINER_MOUSE_BASE_PATH = 'assets/easter/miner_mouse.png';
export const MINER_MOUSE_SIZE = 64;

export interface LampSpec {
  cx: number;
  cy: number;
  rim: number;
  lens: number;
  glow: number;
}

/** Чистая функция: геометрия лампы на голове мыши (в пикселях текстуры size×size). */
export function lampSpec(size: number): LampSpec {
  return {
    cx: size * 0.6,
    cy: size * 0.28,
    rim: size * 0.11,
    lens: size * 0.07,
    glow: size * 0.22,
  };
}

/** Цвет Phaser (0xRRGGBB) в CSS-строку для Canvas. */
export function cssColor(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`;
}

/** Добавляет в загрузку сцены базовый PNG мыши (вызывать в preload). */
export function preloadMinerMouseBase(scene: Phaser.Scene): void {
  scene.load.image(MINER_MOUSE_BASE_KEY, MINER_MOUSE_BASE_PATH);
}

function drawProceduralMouse(ctx: CanvasRenderingContext2D, size: number): void {
  const body = '#8e8580';
  const dark = '#3b312d';
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(size * 0.45, size * 0.6, size * 0.3, size * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(size * 0.7, size * 0.45, size * 0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(size * 0.62, size * 0.3, size * 0.07, 0, Math.PI * 2);
  ctx.arc(size * 0.5, size * 0.33, size * 0.07, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.arc(size * 0.76, size * 0.42, size * 0.025, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = body;
  ctx.lineWidth = size * 0.03;
  ctx.beginPath();
  ctx.moveTo(size * 0.16, size * 0.62);
  ctx.quadraticCurveTo(size * 0.02, size * 0.5, size * 0.1, size * 0.36);
  ctx.stroke();
}

function drawMinerLamp(ctx: CanvasRenderingContext2D, size: number): void {
  const lamp = lampSpec(size);
  // Мягкое свечение: несколько полупрозрачных кругов вместо градиента.
  ctx.fillStyle = 'rgba(255, 240, 180, 0.12)';
  for (const k of [1, 0.75, 0.5]) {
    ctx.beginPath();
    ctx.arc(lamp.cx, lamp.cy, lamp.glow * k, 0, Math.PI * 2);
    ctx.fill();
  }
  // Латунный ободок с ремешком и линза.
  ctx.fillStyle = cssColor(colors.accent);
  ctx.beginPath();
  ctx.arc(lamp.cx, lamp.cy, lamp.rim, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff6c8';
  ctx.beginPath();
  ctx.arc(lamp.cx, lamp.cy, lamp.lens, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = cssColor(colors.primary);
  ctx.lineWidth = size * 0.03;
  ctx.beginPath();
  ctx.arc(lamp.cx, lamp.cy, lamp.rim, Math.PI * 1.1, Math.PI * 1.9);
  ctx.stroke();
}

/**
 * Создаёт текстуру мыши-шахтёра в сцене и возвращает её ключ.
 * Если текстура уже есть, ничего не перерисовывает.
 */
export function createMinerMouseTexture(
  scene: Phaser.Scene,
  key: string = MINER_MOUSE_KEY,
  size: number = MINER_MOUSE_SIZE,
): string {
  if (scene.textures.exists(key)) return key;

  const texture = scene.textures.createCanvas(key, size, size);
  if (!texture) throw new Error(`Не удалось создать текстуру «${key}»`);

  const ctx = texture.getContext();
  if (scene.textures.exists(MINER_MOUSE_BASE_KEY)) {
    // Для загруженного PNG это HTMLImageElement; приведение нужно, т.к. Phaser типизирует шире.
    const source = scene.textures.get(MINER_MOUSE_BASE_KEY).getSourceImage() as CanvasImageSource;
    ctx.drawImage(source, 0, 0, size, size);
  } else {
    drawProceduralMouse(ctx, size);
  }
  drawMinerLamp(ctx, size);
  texture.refresh();
  return key;
}
