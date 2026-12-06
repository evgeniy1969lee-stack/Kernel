import Phaser from 'phaser';
import type { Facing } from '../game/Nutcracker';
import type { ActionKind, Pos } from '../game/types';
import { isoDepth } from './iso';
import { TEXTURE_KEYS } from './sprites/animationKeys';

export interface NutcrackerViewOptions {
  /** Размер клетки в пикселях (используется, если не передан tileToWorld). */
  tileSize?: number;
  /** Смещение левого верхнего угла сетки по X. */
  originX?: number;
  /** Смещение левого верхнего угла сетки по Y. */
  originY?: number;
  /** Пользовательское преобразование координат клетки в экранные пиксели (центр клетки). */
  tileToWorld?: (tile: Pos) => Pos;
  /** Желаемая высота спрайта Щелкунчика (подстраивается под масштаб сетки). */
  spriteHeight?: () => number;
}

/**
 * Спрайтовое и анимированное представление Щелкунчика (D7 + этап 2).
 * Покой (дыхание), замах/бросок кома, лепка сугроба, толчок на лёд, установка снеговика и падение в снег.
 */
export class NutcrackerView {
  private readonly scene: Phaser.Scene;
  private readonly container: Phaser.GameObjects.Container;
  private readonly bodyGroup: Phaser.GameObjects.Container;
  private readonly shadow: Phaser.GameObjects.Ellipse;
  private readonly sprite: Phaser.GameObjects.Image | null = null;
  private readonly options: NutcrackerViewOptions;
  private idleTween: Phaser.Tweens.Tween | null = null;
  private currentTile: Pos = { x: 0, y: 0 };
  private facing: Facing = 'right';
  private basePos: Pos = { x: 0, y: 0 };
  private baseScale = 1;

  constructor(scene: Phaser.Scene, options: NutcrackerViewOptions = {}) {
    this.scene = scene;
    this.options = options;

    this.shadow = scene.add.ellipse(0, 6, 46, 20, 0x0b1626, 0.36);
    this.bodyGroup = scene.add.container(0, 0);

    if (scene.textures.exists(TEXTURE_KEYS.nutcracker)) {
      this.sprite = scene.add.image(0, 8, TEXTURE_KEYS.nutcracker).setOrigin(0.5, 0.92);
      this.bodyGroup.add(this.sprite);
    } else {
      // Резервная заглушка на случай тестов без загруженных PNG
      const boots = scene.add.rectangle(0, 20, 22, 10, 0x1b1b1b);
      const coat = scene.add.rectangle(0, 4, 26, 24, 0xc0392b).setStrokeStyle(2, 0xf1c40f);
      const belt = scene.add.rectangle(0, 8, 26, 4, 0xf1c40f);
      const head = scene.add.rectangle(0, -14, 18, 16, 0xf5cba7);
      const hat = scene.add.rectangle(0, -27, 20, 12, 0x2c3e50).setStrokeStyle(2, 0xf1c40f);
      const saber = scene.add.rectangle(16, 0, 14, 4, 0xd6eaf8).setOrigin(0, 0.5);
      this.bodyGroup.add([boots, coat, belt, head, hat, saber]);
    }

    this.container = scene.add.container(0, 0, [this.shadow, this.bodyGroup]);
    this.container.setDepth(20);
    this.startIdle();
  }

  /** Корневой контейнер (для разделения world/UI камер). */
  getGameObject(): Phaser.GameObjects.Container {
    return this.container;
  }

  private toWorld(tile: Pos): Pos {
    if (this.options.tileToWorld) {
      return this.options.tileToWorld(tile);
    }
    const size = this.options.tileSize ?? 72;
    const ox = this.options.originX ?? 320;
    const oy = this.options.originY ?? 120;
    return {
      x: ox + tile.x * size + size / 2,
      y: oy + tile.y * size + size / 2,
    };
  }

  /** Ставит спрайт Щелкунчика на указанную клетку и обновляет глубину сортировки. */
  setPosition(tile: Pos): void {
    this.currentTile = { x: tile.x, y: tile.y };
    this.basePos = this.toWorld(tile);

    const targetH = this.options.spriteHeight ? this.options.spriteHeight() : 122;
    if (this.sprite) {
      this.baseScale = targetH / Math.max(1, this.sprite.height);
      this.sprite.setScale(this.baseScale);
    }
    this.shadow.setSize(targetH * 0.42, targetH * 0.18);

    this.container.setPosition(this.basePos.x, this.basePos.y);
    this.container.setDepth(isoDepth(tile, 6));
    this.bodyGroup.setAngle(0);
    this.bodyGroup.setAlpha(1);
    this.applyFacingVisual();
  }

  /** Покадровое перемещение (дробные координаты клетки): без сброса анимаций тела. */
  moveTo(tile: Pos): void {
    this.basePos = this.toWorld(tile);
    this.container.setPosition(this.basePos.x, this.basePos.y);
    this.container.setDepth(isoDepth(tile, 6));
  }

  /** Поворачивает спрайт по направлению взгляда. */
  setFacing(facing: Facing): void {
    this.facing = facing;
    this.applyFacingVisual();
  }

  getPosition(): Pos {
    return { ...this.currentTile };
  }

  getFacing(): Facing {
    return this.facing;
  }

  private applyFacingVisual(): void {
    const flipX = this.facing === 'left' || this.facing === 'up' ? -1 : 1;
    this.bodyGroup.setScale(flipX, 1);
  }

  private startIdle(): void {
    this.idleTween?.stop();
    this.idleTween = this.scene.tweens.add({
      targets: this.bodyGroup,
      y: { from: 0, to: -3 },
      duration: 900,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  private facingVector(): Pos {
    // В изометрии направления смещаются по диагонали ромба
    switch (this.facing) {
      case 'left':
        return { x: -1, y: -0.5 };
      case 'up':
        return { x: 1, y: -0.5 };
      case 'down':
        return { x: -1, y: 0.5 };
      case 'right':
      default:
        return { x: 1, y: 0.5 };
    }
  }

  /** Проигрывает выразительную анимацию замаха и удара для каждого из 4 действий. */
  playAction(kind: ActionKind): void {
    this.idleTween?.pause();
    this.scene.tweens.killTweensOf(this.bodyGroup);
    this.bodyGroup.setPosition(0, 0);
    this.bodyGroup.setAngle(0);
    this.applyFacingVisual();

    const dir = this.facingVector();
    const flipX = this.bodyGroup.scaleX;
    const resumeIdle = (): void => {
      if (!this.scene?.sys?.isActive()) return;
      this.bodyGroup.setPosition(0, 0);
      this.bodyGroup.setAngle(0);
      this.applyFacingVisual();
      this.startIdle();
    };

    switch (kind) {
      case 'rollSnowball': {
        // Замах назад -> энергичный бросок/катание кома вперёд
        this.scene.tweens.chain({
          targets: this.bodyGroup,
          tweens: [
            {
              x: -dir.x * 8,
              y: -dir.y * 8,
              angle: -10 * flipX,
              scaleY: 0.92,
              duration: 85,
              ease: 'Quad.easeOut',
            },
            {
              x: dir.x * 20,
              y: dir.y * 16,
              angle: 14 * flipX,
              scaleY: 1.06,
              duration: 130,
              ease: 'Back.easeOut',
            },
            {
              x: 0,
              y: 0,
              angle: 0,
              scaleY: 1,
              duration: 130,
              ease: 'Sine.easeInOut',
            },
          ],
          onComplete: resumeIdle,
        });
        break;
      }
      case 'buildSnowdrift': {
        // Приседание и быстрый подъём с лепкой сугроба
        this.scene.tweens.add({
          targets: this.bodyGroup,
          scaleY: 0.78,
          y: 8,
          duration: 120,
          yoyo: true,
          ease: 'Sine.easeInOut',
          onComplete: resumeIdle,
        });
        break;
      }
      case 'pushToIce': {
        // Резкий силовой толчок саблей/плечом
        this.scene.tweens.chain({
          targets: this.bodyGroup,
          tweens: [
            {
              x: -dir.x * 6,
              angle: -8 * flipX,
              duration: 60,
              ease: 'Quad.easeOut',
            },
            {
              x: dir.x * 26,
              y: dir.y * 18,
              angle: 18 * flipX,
              duration: 110,
              ease: 'Back.easeOut',
            },
            {
              x: 0,
              y: 0,
              angle: 0,
              duration: 140,
              ease: 'Sine.easeOut',
            },
          ],
          onComplete: resumeIdle,
        });
        break;
      }
      case 'placeSnowman': {
        // Праздничный прыжок при установке снеговика
        this.scene.tweens.add({
          targets: this.bodyGroup,
          y: -18,
          angle: 14 * flipX,
          duration: 150,
          yoyo: true,
          ease: 'Quad.easeOut',
          onComplete: resumeIdle,
        });
        break;
      }
    }
  }

  /** Анимация поражения: Щелкунчик падает в снег. */
  playDefeat(): void {
    this.idleTween?.stop();
    this.idleTween = null;
    this.scene.tweens.killTweensOf(this.bodyGroup);

    const snowPuff = this.scene.add
      .circle(this.basePos.x, this.basePos.y + 8, 14, 0xecf0f1, 0.85)
      .setDepth(this.container.depth - 1);

    this.scene.tweens.add({
      targets: snowPuff,
      scale: 2.5,
      alpha: 0,
      duration: 450,
      ease: 'Quad.easeOut',
      onComplete: () => snowPuff.destroy(),
    });

    this.scene.tweens.add({
      targets: this.bodyGroup,
      angle: this.facing === 'left' ? -88 : 88,
      y: 16,
      alpha: 0.78,
      duration: 400,
      ease: 'Bounce.easeOut',
    });
  }

  destroy(): void {
    this.idleTween?.stop();
    this.idleTween = null;
    this.scene.tweens.killTweensOf(this.container);
    this.scene.tweens.killTweensOf(this.bodyGroup);
    this.container.destroy(true);
  }
}
