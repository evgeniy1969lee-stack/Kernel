import Phaser from 'phaser';
import type { Pos, Unit, UnitKind } from '../../game/types';
import { t } from '../../i18n/i18n';
import { isoDepth, tileToScreen, type IsoLayout } from '../iso';
import { createMinerMouseTexture } from '../easter/minerMouse';
import { TEXTURE_KEYS } from './animationKeys';

const KIND_TEXTURE: Partial<Record<UnitKind, string>> = {
  snowman: TEXTURE_KEYS.snowman,
  snowball: TEXTURE_KEYS.snowball,
  mouse: TEXTURE_KEYS.mouse,
  candleMouse: TEXTURE_KEYS.candleMouse,
  minerMouse: TEXTURE_KEYS.minerMouse,
  mouseKing: TEXTURE_KEYS.mouseKing,
};

const KIND_HEIGHT_MULT: Record<UnitKind, number> = {
  nutcracker: 2.05,
  mouseKing: 1.95,
  snowman: 1.75,
  candleMouse: 1.32,
  minerMouse: 1.35,
  mouse: 1.25,
  snowball: 1.05,
};

/**
 * Спрайтовое представление одного юнита (мыши, свечная, шахтёрская, Мышиный Король, снеговик, снежок):
 * - тень на клетке;
 * - покой (дыхание), плавное перемещение с прыжком, удар/вспышка;
 * - фиолетовая пульсирующая аура у Мышиного Короля;
 * - живой огонёк у свечной мыши и свет фонаря у шахтёрской;
 * - плавающий знак оглушения «z» над головой.
 */
export class UnitView {
  readonly id: string;
  readonly kind: UnitKind;
  private readonly scene: Phaser.Scene;
  private readonly container: Phaser.GameObjects.Container;
  private readonly body: Phaser.GameObjects.Container;
  private readonly shadow: Phaser.GameObjects.Ellipse;
  private readonly sprite: Phaser.GameObjects.Image | null = null;
  private readonly hpBg: Phaser.GameObjects.Arc;
  private readonly hpText: Phaser.GameObjects.Text;
  private readonly stunGroup: Phaser.GameObjects.Container;
  private readonly stunLabel: Phaser.GameObjects.Text;
  private readonly kingAura: Phaser.GameObjects.Ellipse | null = null;
  private readonly kingGlow: Phaser.GameObjects.Ellipse | null = null;
  private readonly specialGlow: Phaser.GameObjects.Arc | null = null;
  private readonly tweens: Phaser.Tweens.Tween[] = [];
  private currentPos: Pos;

  constructor(scene: Phaser.Scene, unit: Unit, layout: IsoLayout, spawnAnim = false) {
    this.scene = scene;
    this.id = unit.id;
    this.kind = unit.kind;
    this.currentPos = { ...unit.pos };

    const screen = tileToScreen(unit.pos, layout);
    this.container = scene.add.container(screen.x, screen.y);
    this.container.setDepth(isoDepth(unit.pos, 5));

    // 1. Аура Мышиного Короля (как на Референсе 2!)
    if (unit.kind === 'mouseKing') {
      this.kingAura = scene.add
        .ellipse(0, 6, 86, 40, 0x9b30ff, 0.25)
        .setStrokeStyle(3, 0xd875ff, 0.9)
        .setBlendMode(Phaser.BlendModes.ADD);
      this.kingGlow = scene.add
        .ellipse(0, -28, 80, 96, 0xa855f7, 0.22)
        .setBlendMode(Phaser.BlendModes.ADD);
      this.container.add([this.kingAura, this.kingGlow]);

      this.tweens.push(
        scene.tweens.add({
          targets: this.kingAura,
          scaleX: { from: 0.92, to: 1.12 },
          scaleY: { from: 0.92, to: 1.12 },
          alpha: { from: 0.55, to: 1 },
          duration: 780,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        }),
      );
      this.tweens.push(
        scene.tweens.add({
          targets: this.kingGlow,
          alpha: { from: 0.14, to: 0.34 },
          scale: { from: 0.94, to: 1.08 },
          duration: 920,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        }),
      );
    }

    // 2. Тень на клетке
    this.shadow = scene.add.ellipse(0, 5, 42, 18, 0x0b1626, 0.36);
    this.body = scene.add.container(0, 0);

    // 3. Спрайт персонажа (для шахтёрской мыши есть также процедурный fallback из easter/minerMouse)
    const texKey = KIND_TEXTURE[unit.kind];
    if (texKey && scene.textures.exists(texKey)) {
      const originY = unit.kind === 'snowball' ? 0.8 : 0.92;
      this.sprite = scene.add.image(0, 6, texKey).setOrigin(0.5, originY);
      this.body.add(this.sprite);
    } else if (unit.kind === 'minerMouse') {
      this.sprite = scene.add.image(0, 6, createMinerMouseTexture(scene)).setOrigin(0.5, 0.92);
      this.body.add(this.sprite);
    } else {
      const fallback = scene.add.circle(0, -14, 18, 0x9aa6b2).setStrokeStyle(2, 0x0b1626);
      this.body.add(fallback);
    }

    // 4. Живые акценты: огонёк свечной мыши или фонарь шахтёрской
    if (unit.kind === 'candleMouse') {
      this.specialGlow = scene.add
        .circle(-24, -26, 13, 0xffaa2b, 0.45)
        .setBlendMode(Phaser.BlendModes.ADD);
      this.body.add(this.specialGlow);
      this.tweens.push(
        scene.tweens.add({
          targets: this.specialGlow,
          alpha: { from: 0.28, to: 0.68 },
          scale: { from: 0.82, to: 1.25 },
          duration: 210,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        }),
      );
    } else if (unit.kind === 'minerMouse') {
      this.specialGlow = scene.add
        .circle(-8, -42, 12, 0xfff099, 0.38)
        .setBlendMode(Phaser.BlendModes.ADD);
      this.body.add(this.specialGlow);
      this.tweens.push(
        scene.tweens.add({
          targets: this.specialGlow,
          alpha: { from: 0.22, to: 0.56 },
          scale: { from: 0.88, to: 1.18 },
          duration: 540,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        }),
      );
    }

    // 5. Компактный значок HP / размера
    const badgeColor =
      unit.kind === 'mouseKing' ? 0x7e22ce : unit.kind === 'snowman' ? 0x2563eb : 0xb91c1c;
    this.hpBg = scene.add.circle(20, -4, 11, badgeColor, 0.94).setStrokeStyle(2, 0xfef3c7);
    this.hpText = scene.add
      .text(20, -4, '', {
        fontFamily: 'Arial, sans-serif',
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5);

    // 6. Анимация оглушения: парящая буква «z» и ледяные звёздочки над головой
    this.stunGroup = scene.add.container(0, -60).setVisible(false);
    this.stunLabel = scene.add
      .text(0, 0, t('unit.stunned').toUpperCase(), {
        fontFamily: 'Arial, sans-serif',
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#a5f3fc',
        stroke: '#0c4a6e',
        strokeThickness: 4,
      })
      .setOrigin(0.5);
    const zMini = scene.add
      .text(14, -10, t('unit.stunned'), {
        fontFamily: 'Arial, sans-serif',
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#e0f7ff',
        stroke: '#0c4a6e',
        strokeThickness: 3,
      })
      .setOrigin(0.5);
    this.stunGroup.add([this.stunLabel, zMini]);
    this.tweens.push(
      scene.tweens.add({
        targets: this.stunGroup,
        y: { from: -56, to: -68 },
        duration: 620,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      }),
    );

    this.container.add([this.shadow, this.body, this.hpBg, this.hpText, this.stunGroup]);

    // Живое дыхание / покачивание в покое
    const idleDur = unit.kind === 'mouseKing' ? 860 : unit.kind === 'snowman' ? 980 : 720;
    this.tweens.push(
      scene.tweens.add({
        targets: this.body,
        y: { from: 0, to: -2.6 },
        duration: idleDur,
        delay: ((unit.pos.x * 7 + unit.pos.y * 11) % 6) * 95,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      }),
    );

    this.sync(unit, layout, false);

    if (spawnAnim) {
      this.container.setScale(0.25);
      this.scene.tweens.add({
        targets: this.container,
        scale: 1,
        duration: 280,
        ease: 'Back.easeOut',
      });
    }
  }

  getGameObject(): Phaser.GameObjects.Container {
    return this.container;
  }

  getPos(): Pos {
    return { ...this.currentPos };
  }

  /** Обновляет состояние, масштаб, глубину и плавно перемещает юнита при смене клетки. */
  sync(unit: Unit, layout: IsoLayout, animateMove = true): void {
    const moved = unit.pos.x !== this.currentPos.x || unit.pos.y !== this.currentPos.y;
    const prevScreen = tileToScreen(this.currentPos, layout);
    const nextScreen = tileToScreen(unit.pos, layout);
    this.currentPos = { ...unit.pos };

    const targetH = Math.max(44, layout.tileHeight * KIND_HEIGHT_MULT[unit.kind]);
    if (this.sprite) {
      const sc = targetH / Math.max(1, this.sprite.height);
      this.sprite.setScale(sc);
    }

    this.shadow.setSize(layout.tileWidth * (unit.kind === 'mouseKing' ? 0.62 : 0.45), layout.tileHeight * 0.34);

    if (this.kingAura && this.kingGlow) {
      this.kingAura.setSize(layout.tileWidth * 0.92, layout.tileHeight * 0.68);
      this.kingGlow.setSize(targetH * 0.85, targetH * 1.05).setPosition(0, -targetH * 0.38);
    }
    if (this.specialGlow) {
      if (unit.kind === 'candleMouse') {
        this.specialGlow.setPosition(-targetH * 0.34, -targetH * 0.38);
      } else {
        this.specialGlow.setPosition(-targetH * 0.08, -targetH * 0.68);
      }
    }

    const showHp = unit.kind !== 'snowball';
    const badgeVal = String(Math.max(0, Math.ceil(unit.hp)));
    this.hpBg.setVisible(showHp).setPosition(layout.halfW * 0.36, -6);
    this.hpText
      .setVisible(showHp)
      .setText(badgeVal)
      .setPosition(layout.halfW * 0.36, -6);

    const isStunned = unit.stunned > 0;
    this.stunLabel.setText(t('unit.stunned').toUpperCase());
    this.stunGroup.setVisible(isStunned).setPosition(0, -targetH * 0.88);
    if (this.sprite) {
      if (isStunned) {
        this.sprite.setTint(0x9be7ff);
      } else {
        this.sprite.clearTint();
      }
    }

    this.container.setDepth(isoDepth(unit.pos, 5));

    if (moved && animateMove) {
      this.scene.tweens.killTweensOf(this.container);
      this.container.setPosition(prevScreen.x, prevScreen.y);
      const isSlide = isStunned;
      this.scene.tweens.add({
        targets: this.container,
        x: nextScreen.x,
        y: nextScreen.y,
        duration: isSlide ? 230 : 250,
        ease: isSlide ? 'Cubic.easeOut' : 'Quad.easeInOut',
      });
      if (!isSlide) {
        // Прыжковый перебег мыши
        this.scene.tweens.add({
          targets: this.body,
          y: -14,
          duration: 125,
          yoyo: true,
          ease: 'Quad.easeOut',
        });
      }
    } else {
      this.container.setPosition(nextScreen.x, nextScreen.y);
    }
  }

  /**
   * Покадровая позиция в реальном времени: renderPos — дробные координаты клетки
   * (интерполяция шага). Твины не используются, шаг рисует игровое время.
   */
  place(unit: Unit, layout: IsoLayout, renderPos: Pos, timeMs: number): void {
    this.sync(unit, layout, false);
    const screen = tileToScreen(renderPos, layout);
    this.container.setPosition(screen.x, screen.y);
    this.container.setDepth(isoDepth(renderPos, 5));
    if (unit.move && unit.kind !== 'snowball') {
      // Прыжок мыши между клетками (синус по прогрессу шага)
      const progress = Math.min(1, unit.move.elapsedMs / unit.move.totalMs);
      this.body.y = unit.stunned > 0 ? 0 : -Math.sin(progress * Math.PI) * 12;
    } else {
      this.body.y = unit.stunned > 0 ? Math.sin(timeMs / 90) * 1.5 : 0;
    }
  }

  /** Анимация получения урона (вспышка + отскок; при двойном уроне — золотая вспышка). */
  playHit(isDoubleDamage = false): void {
    if (this.sprite) {
      this.sprite.setTintFill(isDoubleDamage ? 0xffe066 : 0xffffff);
      this.scene.time.delayedCall(150, () => {
        if (!this.sprite?.scene) return;
        this.sprite.clearTint();
      });
    }
    this.scene.tweens.add({
      targets: this.body,
      x: 10,
      angle: 12,
      duration: 75,
      yoyo: true,
      ease: 'Quad.easeOut',
    });
  }

  /** Анимация броска снежка у снеговика. */
  playSnowmanThrow(): void {
    this.scene.tweens.add({
      targets: this.body,
      angle: 14,
      scaleY: 0.9,
      duration: 110,
      yoyo: true,
      ease: 'Back.easeOut',
    });
  }

  /** Плавное исчезновение при гибели юнита. */
  playDeath(): void {
    for (const tw of this.tweens) tw.stop();
    this.tweens.length = 0;
    this.scene.tweens.add({
      targets: this.container,
      scale: 0.15,
      alpha: 0,
      angle: 25,
      duration: 240,
      ease: 'Quad.easeIn',
      onComplete: () => this.destroy(),
    });
  }

  destroy(): void {
    for (const tw of this.tweens) tw.stop();
    this.tweens.length = 0;
    this.scene.tweens.killTweensOf(this.container);
    this.scene.tweens.killTweensOf(this.body);
    if (this.container.scene) {
      this.container.destroy(true);
    }
  }
}
