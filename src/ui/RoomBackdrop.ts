import Phaser from 'phaser';
import type { IsoLayout } from './iso';
import { SCREEN_HEIGHT, SCREEN_WIDTH } from './layout';
import { TEXTURE_KEYS } from './sprites/animationKeys';

/**
 * Уютная новогодняя гостиная из Концепта 1:
 * - деревянный паркет в изометрической перспективе (`bg_room`);
 * - нарядная ёлка слева с мерцающими огоньками гирлянды;
 * - каменный камин справа-сверху с живым мерцающим пламенем, ореолом и искрами.
 */
export class RoomBackdrop {
  private readonly scene: Phaser.Scene;
  private readonly root: Phaser.GameObjects.Container;
  private readonly propsLayer: Phaser.GameObjects.Container;
  private readonly tweens: Phaser.Tweens.Tween[] = [];
  private sparkEmitter: Phaser.GameObjects.Particles.ParticleEmitter | null = null;
  private treeImg: Phaser.GameObjects.Image | null = null;
  private treeLights: Phaser.GameObjects.Arc[] = [];
  private fireplaceImg: Phaser.GameObjects.Image | null = null;
  private fireGlow: Phaser.GameObjects.Arc | null = null;
  private flameOuter: Phaser.GameObjects.Ellipse | null = null;
  private flameInner: Phaser.GameObjects.Ellipse | null = null;
  private fireplacePos = { x: 960, y: 170 };

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.root = scene.add.container(0, 0).setDepth(-50);
    this.propsLayer = scene.add.container(0, 0).setDepth(-10);

    // Фон деревянного пола комнаты (запас +12% для зума/панорамирования камеры)
    if (scene.textures.exists(TEXTURE_KEYS.roomBg)) {
      const bg = scene.add.image(SCREEN_WIDTH / 2, SCREEN_HEIGHT / 2, TEXTURE_KEYS.roomBg);
      bg.setDisplaySize(SCREEN_WIDTH * 1.16, SCREEN_HEIGHT * 1.16);
      this.root.add(bg);
    } else {
      const fallback = scene.add.rectangle(SCREEN_WIDTH / 2, SCREEN_HEIGHT / 2, SCREEN_WIDTH * 1.2, SCREEN_HEIGHT * 1.2, 0x261a15);
      this.root.add(fallback);
    }

    // Ёлка слева (позиция уточняется в alignToLayout)
    if (scene.textures.exists(TEXTURE_KEYS.propTree)) {
      this.treeImg = scene.add.image(160, 290, TEXTURE_KEYS.propTree).setOrigin(0.5, 0.88);
      this.propsLayer.add(this.treeImg);
    }

    // Каменный камин справа-сверху
    if (scene.textures.exists(TEXTURE_KEYS.propFireplace)) {
      this.fireGlow = scene.add.circle(960, 210, 120, 0xff8c2b, 0.18).setBlendMode(Phaser.BlendModes.ADD);
      this.fireplaceImg = scene.add.image(960, 180, TEXTURE_KEYS.propFireplace).setOrigin(0.5, 0.72);
      this.flameOuter = scene.add.ellipse(960, 190, 44, 56, 0xff7b1a, 0.72).setBlendMode(Phaser.BlendModes.ADD);
      this.flameInner = scene.add.ellipse(960, 198, 24, 34, 0xfff08a, 0.82).setBlendMode(Phaser.BlendModes.ADD);
      this.propsLayer.add([this.fireGlow, this.fireplaceImg, this.flameOuter, this.flameInner]);
      this.startFireAnimations();
    }

    this.createTreeLights();
  }

  /** Подстраивает положение ёлки и камина под текущую изометрическую сетку уровня. */
  alignToLayout(layout: IsoLayout): void {
    const leftEdge = layout.bounds.x;
    const rightEdge = layout.bounds.x + layout.bounds.width;
    const topEdge = layout.bounds.y;

    // Ёлка стоит у левой верхней кромки поля, как на Концепте 1 (полностью видна!)
    const treeX = Phaser.Math.Clamp(leftEdge - 36, 130, 290);
    const treeY = Phaser.Math.Clamp(topEdge + layout.bounds.height * 0.5, 290, 385);
    const treeScale = Phaser.Math.Clamp(layout.tileHeight / 62, 0.68, 0.86);

    if (this.treeImg) {
      this.treeImg.setPosition(treeX, treeY).setScale(treeScale);
      this.positionTreeLights(treeX, treeY, treeScale);
    }

    // Камин стоит у правой верхней стены, ниже HUD и напротив тёплых плиток (y = 0..1)
    const fpX = Phaser.Math.Clamp(rightEdge - layout.bounds.width * 0.14, 880, 1045);
    const fpY = Phaser.Math.Clamp(topEdge + 88, 200, 255);
    const fpScale = Phaser.Math.Clamp(layout.tileHeight / 66, 0.62, 0.78);
    this.fireplacePos = { x: fpX, y: fpY };

    if (this.fireplaceImg && this.fireGlow && this.flameOuter && this.flameInner) {
      this.fireplaceImg.setPosition(fpX, fpY).setScale(fpScale);
      // Топка находится в центре арочного проёма камина
      const hearthX = fpX - 10 * fpScale;
      const hearthY = fpY - 46 * fpScale;
      this.fireGlow.setPosition(hearthX, hearthY + 8 * fpScale).setScale(fpScale * 1.05);
      this.flameOuter.setPosition(hearthX, hearthY).setScale(fpScale * 0.62);
      this.flameInner.setPosition(hearthX, hearthY + 5 * fpScale).setScale(fpScale * 0.58);

      if (this.sparkEmitter) {
        this.sparkEmitter.setPosition(hearthX, hearthY - 8 * fpScale);
      }
    }
  }

  /** Возвращает все корневые контейнеры, чтобы UI-камера могла их игнорировать. */
  getWorldObjects(): Phaser.GameObjects.GameObject[] {
    const list: Phaser.GameObjects.GameObject[] = [this.root, this.propsLayer];
    if (this.sparkEmitter) list.push(this.sparkEmitter);
    return list;
  }

  private createTreeLights(): void {
    const palette = [0xffe066, 0xff5e5b, 0x5eead4, 0xffb703, 0xff8fab];
    for (let i = 0; i < 10; i++) {
      const dot = this.scene.add
        .circle(0, 0, 3.8, palette[i % palette.length], 0.9)
        .setBlendMode(Phaser.BlendModes.ADD);
      this.propsLayer.add(dot);
      this.treeLights.push(dot);
      this.tweens.push(
        this.scene.tweens.add({
          targets: dot,
          alpha: { from: 0.25, to: 1 },
          scale: { from: 0.75, to: 1.35 },
          duration: 650 + (i % 4) * 220,
          delay: i * 140,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        }),
      );
    }
  }

  private positionTreeLights(cx: number, bottomY: number, scale: number): void {
    const offsets: Array<[number, number]> = [
      [0, -255],
      [-24, -205],
      [22, -198],
      [-42, -155],
      [6, -150],
      [46, -142],
      [-58, -102],
      [-8, -96],
      [42, -92],
      [68, -62],
    ];
    this.treeLights.forEach((dot, i) => {
      const [ox, oy] = offsets[i]!;
      dot.setPosition(cx + ox * scale, bottomY + oy * scale);
    });
  }

  private startFireAnimations(): void {
    if (this.fireGlow) {
      this.tweens.push(
        this.scene.tweens.add({
          targets: this.fireGlow,
          alpha: { from: 0.14, to: 0.28 },
          duration: 420,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        }),
      );
    }
    if (this.flameOuter) {
      this.tweens.push(
        this.scene.tweens.add({
          targets: this.flameOuter,
          scaleY: { from: 0.78, to: 1.05 },
          scaleX: { from: 0.85, to: 0.98 },
          alpha: { from: 0.58, to: 0.85 },
          duration: 210,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        }),
      );
    }
    if (this.flameInner) {
      this.tweens.push(
        this.scene.tweens.add({
          targets: this.flameInner,
          scaleY: { from: 0.72, to: 1.08 },
          alpha: { from: 0.65, to: 0.95 },
          duration: 165,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        }),
      );
    }

    if (this.scene.textures.exists(TEXTURE_KEYS.particleSpark)) {
      this.sparkEmitter = this.scene.add.particles(
        this.fireplacePos.x,
        this.fireplacePos.y,
        TEXTURE_KEYS.particleSpark,
        {
          speedY: { min: -42, max: -18 },
          speedX: { min: -14, max: 14 },
          scale: { start: 0.6, end: 0 },
          alpha: { start: 0.85, end: 0 },
          lifespan: { min: 700, max: 1200 },
          frequency: 240,
          maxParticles: 12,
          blendMode: 'ADD',
        },
      ).setDepth(-5);
    }
  }

  destroy(): void {
    for (const tw of this.tweens) tw.stop();
    this.tweens.length = 0;
    this.sparkEmitter?.destroy();
    this.sparkEmitter = null;
    this.propsLayer.destroy(true);
    this.root.destroy(true);
  }
}
