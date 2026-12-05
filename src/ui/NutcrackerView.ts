import Phaser from 'phaser';
import type { Facing } from '../game/Nutcracker';
import type { ActionKind, Pos } from '../game/types';

export interface NutcrackerViewOptions {
  /** Размер клетки в пикселях (используется, если не передан tileToWorld). */
  tileSize?: number;
  /** Смещение левого верхнего угла сетки по X. */
  originX?: number;
  /** Смещение левого верхнего угла сетки по Y. */
  originY?: number;
  /** Пользовательское преобразование координат клетки в экранные пиксели (центр клетки). */
  tileToWorld?: (tile: Pos) => Pos;
}

/**
 * Визуальное представление Щелкунчика (D7).
 * Пока используется стилизованная векторная заглушка на базе Phaser-примитивов;
 * позже легко заменяется на спрайт без изменения внешнего интерфейса.
 */
export class NutcrackerView {
  private readonly scene: Phaser.Scene;
  private readonly container: Phaser.GameObjects.Container;
  private readonly bodyGroup: Phaser.GameObjects.Container;
  private readonly options: NutcrackerViewOptions;
  private currentTile: Pos = { x: 0, y: 0 };
  private facing: Facing = 'right';
  private basePos: Pos = { x: 0, y: 0 };

  constructor(scene: Phaser.Scene, options: NutcrackerViewOptions = {}) {
    this.scene = scene;
    this.options = options;

    this.bodyGroup = scene.add.container(0, 0);

    // Заглушка Щелкунчика: мундир, голова, кивер и сабля
    const boots = scene.add.rectangle(0, 20, 22, 10, 0x1b1b1b);
    const coat = scene.add.rectangle(0, 4, 26, 24, 0xc0392b).setStrokeStyle(2, 0xf1c40f);
    const belt = scene.add.rectangle(0, 8, 26, 4, 0xf1c40f);
    const head = scene.add.rectangle(0, -14, 18, 16, 0xf5cba7);
    const hat = scene.add.rectangle(0, -27, 20, 12, 0x2c3e50).setStrokeStyle(2, 0xf1c40f);
    const saber = scene.add.rectangle(16, 0, 14, 4, 0xd6eaf8).setOrigin(0, 0.5);

    this.bodyGroup.add([boots, coat, belt, head, hat, saber]);

    this.container = scene.add.container(0, 0, [this.bodyGroup]);
    this.container.setDepth(20);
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

  /** Ставит спрайт Щелкунчика на указанную клетку сетки. */
  setPosition(tile: Pos): void {
    this.currentTile = { x: tile.x, y: tile.y };
    this.basePos = this.toWorld(tile);
    this.scene.tweens.killTweensOf(this.container);
    this.scene.tweens.killTweensOf(this.bodyGroup);
    this.container.setPosition(this.basePos.x, this.basePos.y);
    this.bodyGroup.setPosition(0, 0);
    this.bodyGroup.setAngle(0);
    this.bodyGroup.setAlpha(1);
    this.applyFacingVisual();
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
    const scaleX = this.facing === 'left' ? -1 : 1;
    this.bodyGroup.setScale(scaleX, 1);
    if (this.facing === 'up') {
      this.bodyGroup.setAngle(-6);
    } else if (this.facing === 'down') {
      this.bodyGroup.setAngle(6);
    } else {
      this.bodyGroup.setAngle(0);
    }
  }

  private facingVector(): Pos {
    switch (this.facing) {
      case 'left':
        return { x: -1, y: 0 };
      case 'up':
        return { x: 0, y: -1 };
      case 'down':
        return { x: 0, y: 1 };
      case 'right':
      default:
        return { x: 1, y: 0 };
    }
  }

  /** Проигрывает анимацию для каждого из четырёх действий со снегом. */
  playAction(kind: ActionKind): void {
    this.scene.tweens.killTweensOf(this.bodyGroup);
    this.bodyGroup.setPosition(0, 0);
    this.applyFacingVisual();

    const dir = this.facingVector();

    switch (kind) {
      case 'rollSnowball': {
        // Выпад вперёд с откатом — катание снежного кома
        this.scene.tweens.add({
          targets: this.bodyGroup,
          x: dir.x * 16,
          y: dir.y * 16,
          duration: 130,
          yoyo: true,
          ease: 'Quad.easeOut',
        });
        break;
      }
      case 'buildSnowdrift': {
        // Приседание и быстрый подъём — лепка сугроба
        this.scene.tweens.add({
          targets: this.bodyGroup,
          scaleY: 0.78,
          y: 6,
          duration: 110,
          yoyo: true,
          ease: 'Sine.easeInOut',
        });
        break;
      }
      case 'pushToIce': {
        // Резкий толчок плечом/саблей в сторону мыши
        this.scene.tweens.add({
          targets: this.bodyGroup,
          x: dir.x * 22,
          y: dir.y * 22,
          angle: dir.x >= 0 ? 15 : -15,
          duration: 100,
          yoyo: true,
          ease: 'Back.easeOut',
          onComplete: () => this.applyFacingVisual(),
        });
        break;
      }
      case 'placeSnowman': {
        // Бросок/установка снеговика с подпрыгиванием
        this.scene.tweens.add({
          targets: this.bodyGroup,
          y: -14,
          angle: this.facing === 'left' ? -18 : 18,
          duration: 140,
          yoyo: true,
          ease: 'Quad.easeOut',
          onComplete: () => this.applyFacingVisual(),
        });
        break;
      }
    }
  }

  /** Анимация поражения: Щелкунчик падает в снег. */
  playDefeat(): void {
    this.scene.tweens.killTweensOf(this.bodyGroup);

    // Снежное облачко в момент падения
    const snowPuff = this.scene.add
      .circle(this.basePos.x, this.basePos.y + 18, 12, 0xecf0f1, 0.85)
      .setDepth(19);

    this.scene.tweens.add({
      targets: snowPuff,
      scale: 2.2,
      alpha: 0,
      duration: 420,
      ease: 'Quad.easeOut',
      onComplete: () => snowPuff.destroy(),
    });

    this.scene.tweens.add({
      targets: this.bodyGroup,
      angle: this.facing === 'left' ? -90 : 90,
      y: 16,
      alpha: 0.75,
      duration: 380,
      ease: 'Bounce.easeOut',
    });
  }

  destroy(): void {
    this.scene.tweens.killTweensOf(this.container);
    this.scene.tweens.killTweensOf(this.bodyGroup);
    this.container.destroy(true);
  }
}
