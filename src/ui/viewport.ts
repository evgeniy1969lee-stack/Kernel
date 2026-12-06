import type Phaser from 'phaser';
import { SCREEN_HEIGHT, SCREEN_WIDTH } from './layout';

/**
 * Режим масштаба. false — FIT 1280×720 (по умолчанию, поведение не меняется).
 * true — Scale.RESIZE: холст равен окну. Включать только после перекладки раскладки сцен
 * на getViewport(): сейчас большая часть сцен зашита под 1280×720 и ввод считается от этих констант.
 */
export const USE_RESIZE_SCALE = false;

export interface Viewport {
  width: number;
  height: number;
}

/** Размер области сцен: в RESIZE — размер холста, иначе 1280×720. */
export function getViewport(scene: Pick<Phaser.Scene, 'scale'>): Viewport {
  return USE_RESIZE_SCALE
    ? { width: scene.scale.width, height: scene.scale.height }
    : { width: SCREEN_WIDTH, height: SCREEN_HEIGHT };
}
