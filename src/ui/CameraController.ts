import Phaser from 'phaser';
import type { ScreenPoint } from './iso';
import { SCREEN_HEIGHT, SCREEN_WIDTH } from './layout';

export const MIN_CAMERA_ZOOM = 0.7;
export const DEFAULT_CAMERA_ZOOM = 1.0;

/**
 * Управляет живой мировой камерой GameScene (зум, плавное слежение lerp, тряска).
 * Все HUD/ActionBar элементы рисуются отдельной статической UI-камерой,
 * поэтому движение и зум мировой камеры никогда не обрезают и не трясут кнопки.
 */
export class CameraController {
  private readonly scene: Phaser.Scene;
  private readonly camera: Phaser.Cameras.Scene2D.Camera;
  private readonly baseCenterX = SCREEN_WIDTH / 2;
  private readonly baseCenterY = SCREEN_HEIGHT / 2;
  private readonly baseZoom: number;
  private resetTimer: Phaser.Time.TimerEvent | null = null;
  private activeTween: Phaser.Tweens.Tween | null = null;
  private zoomTween: Phaser.Tweens.Tween | null = null;

  constructor(scene: Phaser.Scene, baseZoom = DEFAULT_CAMERA_ZOOM) {
    this.scene = scene;
    this.camera = scene.cameras.main;
    this.baseZoom = Math.max(MIN_CAMERA_ZOOM, Math.min(1.1, baseZoom));
    this.camera.setZoom(this.baseZoom);
    this.camera.centerOn(this.baseCenterX, this.baseCenterY);
  }

  /** Плавный наезд камеры при старте уровня (от 0.9 до 1.0). */
  playLevelIntro(): void {
    const startZoom = Math.max(MIN_CAMERA_ZOOM, this.baseZoom * 0.9);
    this.camera.setZoom(startZoom);
    this.camera.centerOn(this.baseCenterX, this.baseCenterY);
    this.zoomTween?.stop();
    this.zoomTween = this.scene.tweens.add({
      targets: this.camera,
      zoom: this.baseZoom,
      duration: 620,
      ease: 'Cubic.easeOut',
    });
  }

  /** Плавный отъезд камеры при победе на уровне. */
  playVictoryZoomOut(): void {
    const targetZoom = Math.max(MIN_CAMERA_ZOOM, this.baseZoom * 0.9);
    this.zoomTween?.stop();
    this.zoomTween = this.scene.tweens.add({
      targets: this.camera,
      zoom: targetZoom,
      duration: 500,
      ease: 'Sine.easeInOut',
    });
    this.returnToCenter(400);
  }

  /**
   * Плавно смещает камеру к точке действия (щелкунчик / удар кома) за ~0.3 с.
   * Ограничивает сдвиг, чтобы край поля не уходил за пределы экрана.
   */
  focusOn(point: ScreenPoint, holdMs = 0): void {
    this.clearResetTimer();
    const maxOffsetX = 68;
    const maxOffsetY = 38;
    const offsetX = Phaser.Math.Clamp((point.x - this.baseCenterX) * 0.24, -maxOffsetX, maxOffsetX);
    const offsetY = Phaser.Math.Clamp((point.y - this.baseCenterY) * 0.24, -maxOffsetY, maxOffsetY);

    const targetScrollX = offsetX;
    const targetScrollY = offsetY;

    this.activeTween?.stop();
    this.activeTween = this.scene.tweens.add({
      targets: this.camera,
      scrollX: targetScrollX,
      scrollY: targetScrollY,
      duration: 300,
      ease: 'Sine.easeOut',
    });

    if (holdMs > 0) {
      this.resetTimer = this.scene.time.delayedCall(holdMs, () => this.returnToCenter(320));
    }
  }

  /** Возвращает камеру в центр поля (например, в конце хода). */
  returnToCenter(duration = 320): void {
    this.clearResetTimer();
    this.activeTween?.stop();
    this.activeTween = this.scene.tweens.add({
      targets: this.camera,
      scrollX: 0,
      scrollY: 0,
      duration,
      ease: 'Sine.easeInOut',
    });
  }

  /** Лёгкая тряска при ударе по Королю или потере сердца (150 мс, <= 4 px). */
  shake(intensityPx = 3.5, durationMs = 150): void {
    const clampedPx = Math.min(4, Math.max(1, intensityPx));
    const normalized = clampedPx / SCREEN_WIDTH;
    this.camera.shake(durationMs, normalized, true);
  }

  /** Переводит экранную точку (в логических 1280×720) в мировые координаты поля. */
  screenToWorld(screenX: number, screenY: number): ScreenPoint {
    const pt = this.camera.getWorldPoint(screenX, screenY);
    return { x: pt.x, y: pt.y };
  }

  /** Переводит мировую точку поля в логические экранные координаты (для UI-подсветки туториала). */
  worldToScreen(worldX: number, worldY: number): ScreenPoint {
    const cx = this.camera.width / 2;
    const cy = this.camera.height / 2;
    return {
      x: (worldX - (this.camera.scrollX + cx)) * this.camera.zoom + cx,
      y: (worldY - (this.camera.scrollY + cy)) * this.camera.zoom + cy,
    };
  }

  getZoom(): number {
    return this.camera.zoom;
  }

  destroy(): void {
    this.clearResetTimer();
    this.activeTween?.stop();
    this.activeTween = null;
    this.zoomTween?.stop();
    this.zoomTween = null;
  }

  private clearResetTimer(): void {
    this.resetTimer?.remove(false);
    this.resetTimer = null;
  }
}
