import Phaser from 'phaser';
import { SCREEN_HEIGHT, SCREEN_WIDTH } from './layout';

export const TRANSITION_DURATION_MS = 280;

/**
 * Снежная вспышка / мягкое появление при входе в сцену (~280 мс).
 * Если передана uiCamera — эффект виден только на ней, не сдвигается зумом.
 */
export function playSnowFadeIn(
  scene: Phaser.Scene,
  uiCamera?: Phaser.Cameras.Scene2D.Camera,
  duration = TRANSITION_DURATION_MS,
): void {
  const overlay = scene.add
    .rectangle(SCREEN_WIDTH / 2, SCREEN_HEIGHT / 2, SCREEN_WIDTH, SCREEN_HEIGHT, 0xecf6ff, 0.9)
    .setScrollFactor(0)
    .setDepth(50000);

  if (uiCamera) {
    scene.cameras.main.ignore(overlay);
  }

  scene.tweens.add({
    targets: overlay,
    alpha: 0,
    duration,
    ease: 'Quad.easeOut',
    onComplete: () => overlay.destroy(),
  });
}

/**
 * Снежный переход перед сменой или перезапуском сцены (~280 мс).
 */
export function transitionWithSnow(
  scene: Phaser.Scene,
  onComplete: () => void,
  uiCamera?: Phaser.Cameras.Scene2D.Camera,
  duration = TRANSITION_DURATION_MS,
): void {
  const overlay = scene.add
    .rectangle(SCREEN_WIDTH / 2, SCREEN_HEIGHT / 2, SCREEN_WIDTH, SCREEN_HEIGHT, 0xecf6ff, 0)
    .setScrollFactor(0)
    .setDepth(50000);

  if (uiCamera) {
    scene.cameras.main.ignore(overlay);
  }

  scene.tweens.add({
    targets: overlay,
    alpha: 0.92,
    duration,
    ease: 'Quad.easeIn',
    onComplete: () => {
      if (scene.sys.isActive()) {
        onComplete();
      }
    },
  });
}
