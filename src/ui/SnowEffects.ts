import Phaser from 'phaser';
import type { ScreenPoint } from './iso';
import { SCREEN_HEIGHT, SCREEN_WIDTH } from './layout';
import { TEXTURE_KEYS } from './sprites/animationKeys';

const DEPTH_FX = 400;

/**
 * Снежные и боевые моушн-эффекты (этап 2):
 * - полёт и катание снежного кома со следом + синхронный удар;
 * - разлёт снега, таяние сугроба, ледяные искры скольжения, вспышка ×2 по Королю;
 * - мягкий падающий снег на фоне (строго <= 200 частиц одновременно во всей сцене).
 */
export class SnowEffects {
  private readonly scene: Phaser.Scene;
  private readonly fxLayer: Phaser.GameObjects.Container;
  private ambientSnow: Phaser.GameObjects.Particles.ParticleEmitter | null = null;
  private readonly activeEmitters: Set<Phaser.GameObjects.Particles.ParticleEmitter> = new Set();

  constructor(scene: Phaser.Scene, withAmbientSnow = true) {
    this.scene = scene;
    this.fxLayer = scene.add.container(0, 0).setDepth(DEPTH_FX);
    if (withAmbientSnow) {
      this.createAmbientSnow(48);
    }
  }

  /** Объекты эффектов (чтобы UI-камера могла их игнорировать). */
  getWorldObjects(): Phaser.GameObjects.GameObject[] {
    const out: Phaser.GameObjects.GameObject[] = [this.fxLayer];
    if (this.ambientSnow) out.push(this.ambientSnow);
    return out;
  }

  /** Мягкий фоновый снегопад (до ~50 частиц, лёгкий для встроенной графики). */
  createAmbientSnow(maxParticles = 48, depth = 350, scrollFactor = 0.6): Phaser.GameObjects.Particles.ParticleEmitter | null {
    if (!this.scene.textures.exists(TEXTURE_KEYS.particleSnow)) return null;
    this.ambientSnow?.destroy();
    this.ambientSnow = this.scene.add
      .particles(0, -10, TEXTURE_KEYS.particleSnow, {
        x: { min: -40, max: SCREEN_WIDTH + 40 },
        y: -10,
        speedY: { min: 26, max: 62 },
        speedX: { min: -16, max: 12 },
        scale: { min: 0.25, max: 0.72 },
        alpha: { start: 0.75, end: 0.15 },
        lifespan: { min: 6500, max: 11000 },
        frequency: 170,
        maxParticles,
      })
      .setDepth(depth)
      .setScrollFactor(scrollFactor);
    return this.ambientSnow;
  }

  /**
   * Запускает снежок/ком из `from` в `to` со шлейфом и синхронным колбэком `onImpact` в кадр удара.
   */
  playSnowballThrow(
    from: ScreenPoint,
    to: ScreenPoint,
    options: {
      arcHeight?: number;
      grow?: boolean;
      duration?: number;
      onImpact?: () => void;
    } = {},
  ): void {
    const duration = options.duration ?? 280;
    const arcHeight = options.arcHeight ?? 14;
    const grow = options.grow ?? true;

    const ball = this.scene.textures.exists(TEXTURE_KEYS.snowball)
      ? this.scene.add.image(from.x, from.y - 12, TEXTURE_KEYS.snowball).setDisplaySize(26, 26)
      : this.scene.add.circle(from.x, from.y - 12, 12, 0xffffff).setStrokeStyle(2, 0x7cb9d8);

    this.fxLayer.add(ball);

    // Снежный след позади летящего кома (не больше 18 частиц)
    let trail: Phaser.GameObjects.Particles.ParticleEmitter | null = null;
    if (this.scene.textures.exists(TEXTURE_KEYS.particleSnow)) {
      trail = this.scene.add
        .particles(0, 0, TEXTURE_KEYS.particleSnow, {
          follow: ball,
          speed: { min: 8, max: 28 },
          scale: { start: 0.65, end: 0 },
          alpha: { start: 0.8, end: 0 },
          lifespan: 280,
          frequency: 24,
          maxParticles: 18,
          tint: 0xdff4ff,
        })
        .setDepth(DEPTH_FX - 1);
      this.fxLayer.add(trail);
    }

    const startScaleX = ball.scaleX;
    const startScaleY = ball.scaleY;
    const progress = { t: 0 };

    this.scene.tweens.add({
      targets: progress,
      t: 1,
      duration,
      ease: 'Quad.easeIn',
      onUpdate: () => {
        const t = progress.t;
        const x = Phaser.Math.Linear(from.x, to.x, t);
        const linearY = Phaser.Math.Linear(from.y - 12, to.y - 10, t);
        const arc = Math.sin(t * Math.PI) * arcHeight;
        ball.setPosition(x, linearY - arc);
        ball.rotation += 0.28;
        if (grow) {
          const factor = 1 + t * 0.55;
          ball.setScale(startScaleX * factor, startScaleY * factor);
        }
      },
      onComplete: () => {
        ball.destroy();
        if (trail) {
          trail.stop();
          this.scene.time.delayedCall(320, () => trail?.destroy());
        }
        this.playSnowBurst(to, 18, 0xffffff);
        options.onImpact?.();
      },
    });
  }

  /** Взрыв снежинок при попадании снежка или установке/разрушении сугроба. */
  playSnowBurst(pos: ScreenPoint, count = 16, tint = 0xecf8ff): void {
    if (!this.scene.textures.exists(TEXTURE_KEYS.particleSnow)) return;
    const emitter = this.scene.add
      .particles(pos.x, pos.y - 8, TEXTURE_KEYS.particleSnow, {
        speed: { min: 45, max: 145 },
        angle: { min: 0, max: 360 },
        gravityY: 160,
        scale: { start: 0.8, end: 0 },
        alpha: { start: 1, end: 0 },
        lifespan: { min: 260, max: 480 },
        tint,
        emitting: false,
      })
      .setDepth(DEPTH_FX + 2);

    this.fxLayer.add(emitter);
    this.activeEmitters.add(emitter);
    emitter.explode(Math.min(count, 24));

    this.scene.time.delayedCall(540, () => {
      this.activeEmitters.delete(emitter);
      if (emitter.scene) emitter.destroy();
    });
  }

  /** Анимация таяния сугроба у камина или от мыши со свечой (тёплый пар + лужица). */
  playMeltEffect(pos: ScreenPoint): void {
    const puddle = this.scene.add
      .ellipse(pos.x, pos.y + 4, 24, 12, 0x7fd4f7, 0.72)
      .setDepth(DEPTH_FX - 5);
    this.fxLayer.add(puddle);

    this.scene.tweens.add({
      targets: puddle,
      scaleX: 2.2,
      scaleY: 1.9,
      alpha: 0,
      duration: 620,
      ease: 'Quad.easeOut',
      onComplete: () => puddle.destroy(),
    });

    if (this.scene.textures.exists(TEXTURE_KEYS.particleSnow)) {
      const steam = this.scene.add
        .particles(pos.x, pos.y - 4, TEXTURE_KEYS.particleSnow, {
          speedY: { min: -55, max: -22 },
          speedX: { min: -20, max: 20 },
          scale: { start: 0.65, end: 1.15 },
          alpha: { start: 0.6, end: 0 },
          lifespan: 520,
          tint: 0xffd29d,
          emitting: false,
        })
        .setDepth(DEPTH_FX + 1);
      this.fxLayer.add(steam);
      this.activeEmitters.add(steam);
      steam.explode(10);
      this.scene.time.delayedCall(600, () => {
        this.activeEmitters.delete(steam);
        if (steam.scene) steam.destroy();
      });
    }
  }

  /** Ледяной след и кристальные искры при толчке мыши на лёд. */
  playIceSlideSparks(from: ScreenPoint, to: ScreenPoint): void {
    const line = this.scene.add.graphics();
    line.lineStyle(4, 0x7ef2ff, 0.85);
    line.beginPath();
    line.moveTo(from.x, from.y);
    line.lineTo(to.x, to.y);
    line.strokePath();
    this.fxLayer.add(line);

    this.scene.tweens.add({
      targets: line,
      alpha: 0,
      duration: 340,
      ease: 'Quad.easeOut',
      onComplete: () => line.destroy(),
    });

    this.playSnowBurst(to, 12, 0x8beeff);
  }

  /** Вспышка двойного урона по оглушённому Мышиному Королю (`×2!`). */
  playDoubleDamageFlash(pos: ScreenPoint): void {
    const ring = this.scene.add
      .circle(pos.x, pos.y - 24, 18, 0xffe066, 0.85)
      .setBlendMode(Phaser.BlendModes.ADD);
    const label = this.scene.add
      .text(pos.x, pos.y - 48, '×2!', {
        fontFamily: 'Arial, sans-serif',
        fontSize: '30px',
        fontStyle: 'bold',
        color: '#ffe066',
        stroke: '#3a144c',
        strokeThickness: 6,
      })
      .setOrigin(0.5);

    this.fxLayer.add([ring, label]);

    this.scene.tweens.add({
      targets: ring,
      scale: 3.1,
      alpha: 0,
      duration: 360,
      ease: 'Cubic.easeOut',
      onComplete: () => ring.destroy(),
    });

    this.scene.tweens.add({
      targets: label,
      y: pos.y - 96,
      scale: { from: 0.7, to: 1.25 },
      alpha: { from: 1, to: 0 },
      duration: 680,
      ease: 'Cubic.easeOut',
      onComplete: () => label.destroy(),
    });
  }

  /** Красная вспышка при потере сердца ёлкой. */
  playHeartLostEffect(pos: ScreenPoint): void {
    const ring = this.scene.add
      .circle(pos.x, pos.y - 20, 16, 0xff4d4f, 0.75)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.fxLayer.add(ring);

    this.scene.tweens.add({
      targets: ring,
      scale: 3.4,
      alpha: 0,
      duration: 420,
      ease: 'Quad.easeOut',
      onComplete: () => ring.destroy(),
    });
  }

  destroy(): void {
    this.ambientSnow?.destroy();
    this.ambientSnow = null;
    for (const em of this.activeEmitters) {
      if (em.scene) em.destroy();
    }
    this.activeEmitters.clear();
    this.fxLayer.destroy(true);
  }
}
