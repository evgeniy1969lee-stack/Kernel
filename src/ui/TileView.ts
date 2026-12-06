// Изометрическая 3D-отрисовка одной клетки поля, сугроба, таяния и подсветки (этап 2).
// Только отображение: игровых правил здесь нет.

import Phaser from 'phaser';
import type { Pos, Tile, TileKind } from '../game/types';
import { isoDepth, tileToScreen, type IsoLayout } from './iso';
import { TEXTURE_KEYS } from './sprites/animationKeys';

export interface TilePalette {
  top: number;
  leftSide: number;
  rightSide: number;
  stroke: number;
}

/** Палитра 3D-плиток в стиле Концепта 1 (тёплый камин, пухлый снег, глянцевый лёд). */
export const TILE_PALETTE: Record<TileKind, TilePalette> = {
  snow: { top: 0xf4f9fe, leftSide: 0xcbe1f2, rightSide: 0xa4c3dc, stroke: 0x3a5875 },
  ice: { top: 0x8be0f8, leftSide: 0x57bddf, rightSide: 0x399bc2, stroke: 0x205d7d },
  warm: { top: 0xe37d34, leftSide: 0xb6551e, rightSide: 0x883a13, stroke: 0x542009 },
  path: { top: 0xeaf2f8, leftSide: 0xc2d5e4, rightSide: 0x9bb5ca, stroke: 0x455c72 },
  nora: { top: 0x624638, leftSide: 0x463026, rightSide: 0x312018, stroke: 0x1e130e },
  tree: { top: 0xe9f5ef, leftSide: 0xbad4c8, rightSide: 0x92b4a5, stroke: 0x2e5847 },
  rock: { top: 0xb6bcc6, leftSide: 0x8b929e, rightSide: 0x6c7380, stroke: 0x363c46 },
};

/** Секунд до таяния сугроба (округление вверх) или null, если не тает. */
export function meltSeconds(tile: Tile): number | null {
  const ms = tile.snowdrift?.meltMsLeft;
  return ms === null || ms === undefined ? null : Math.max(1, Math.ceil(ms / 1000));
}

export type HighlightKind = 'selected' | 'target';

const HIGHLIGHT_STYLE: Record<HighlightKind, { fill: number; alpha: number; stroke: number }> = {
  selected: { fill: 0xffd54a, alpha: 0.34, stroke: 0xffc107 },
  target: { fill: 0x4ade80, alpha: 0.32, stroke: 0x22c55e },
};

export class TileView {
  private readonly scene: Phaser.Scene;
  private readonly container: Phaser.GameObjects.Container;
  private readonly slab: Phaser.GameObjects.Graphics;
  private readonly details: Phaser.GameObjects.Graphics;
  private readonly shimmer: Phaser.GameObjects.Graphics;
  private readonly driftShadow: Phaser.GameObjects.Ellipse;
  private readonly driftSprite: Phaser.GameObjects.Image | Phaser.GameObjects.Rectangle;
  private readonly meltBadgeBg: Phaser.GameObjects.Arc;
  private readonly meltText: Phaser.GameObjects.Text;
  private readonly marks: Record<HighlightKind, Phaser.GameObjects.Graphics>;
  private shimmerTween: Phaser.Tweens.Tween | null = null;
  private targetPulseTween: Phaser.Tweens.Tween | null = null;
  private tile: Tile;
  private layout: IsoLayout;
  private pos: Pos;

  constructor(
    scene: Phaser.Scene,
    tileLayer: Phaser.GameObjects.Container,
    highlightLayer: Phaser.GameObjects.Container,
    layout: IsoLayout,
    pos: Pos,
    tile: Tile,
  ) {
    this.scene = scene;
    this.layout = layout;
    this.pos = { ...pos };
    this.tile = tile;

    this.container = scene.add.container(0, 0);
    this.container.setDepth(isoDepth(pos, 0));

    this.slab = scene.add.graphics();
    this.details = scene.add.graphics();
    this.shimmer = scene.add.graphics().setAlpha(0);

    this.driftShadow = scene.add.ellipse(0, 4, 48, 20, 0x0b1626, 0.28).setVisible(false);
    if (scene.textures.exists(TEXTURE_KEYS.propSnowdrift)) {
      this.driftSprite = scene.add
        .image(0, 4, TEXTURE_KEYS.propSnowdrift)
        .setOrigin(0.5, 0.78)
        .setVisible(false);
    } else {
      this.driftSprite = scene.add
        .rectangle(0, -4, 36, 20, 0xffffff)
        .setStrokeStyle(2, 0x9bb8cf)
        .setVisible(false);
    }

    this.meltBadgeBg = scene.add
      .circle(0, -18, 11, 0xe8702a, 0.95)
      .setStrokeStyle(2, 0xfff3d1)
      .setVisible(false);
    this.meltText = scene.add
      .text(0, -18, '', {
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#ffffff',
        fontFamily: 'Arial, sans-serif',
      })
      .setOrigin(0.5)
      .setVisible(false);

    this.container.add([
      this.slab,
      this.details,
      this.shimmer,
      this.driftShadow,
      this.driftSprite,
      this.meltBadgeBg,
      this.meltText,
    ]);
    tileLayer.add(this.container);

    const mkMark = (): Phaser.GameObjects.Graphics => {
      const g = scene.add.graphics().setVisible(false);
      highlightLayer.add(g);
      return g;
    };
    this.marks = { selected: mkMark(), target: mkMark() };

    this.refresh(false);
  }

  /** Обновляет вид клетки (тип тайла, сугроб, степень таяния). */
  setTile(tile: Tile): void {
    const hadDrift = this.tile.snowdrift !== null;
    const prevMelt = meltSeconds(this.tile);
    const prevKind = this.tile.kind;
    this.tile = tile;
    const hasDrift = tile.snowdrift !== null;
    const nextMelt = meltSeconds(tile);
    // Таймер таяния меняется каждый шаг: перерисовываем только при смене секунды.
    if (prevKind === tile.kind && hadDrift === hasDrift && prevMelt === nextMelt) return;
    this.refresh(!hadDrift && hasDrift);
  }

  setLayout(layout: IsoLayout): void {
    this.layout = layout;
    this.refresh(false);
  }

  setPos(pos: Pos): void {
    this.pos = { ...pos };
    this.container.setDepth(isoDepth(pos, 0));
    this.refresh(false);
  }

  /** Включает или выключает подсветку: 'selected' или 'target'. */
  highlight(on: boolean, kind: HighlightKind): void {
    const g = this.marks[kind];
    g.setVisible(on);
    if (kind === 'target') {
      if (on && !this.targetPulseTween) {
        g.setAlpha(0.95);
        this.targetPulseTween = this.scene.tweens.add({
          targets: g,
          alpha: { from: 0.55, to: 1 },
          duration: 520,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
      } else if (!on && this.targetPulseTween) {
        this.targetPulseTween.stop();
        this.targetPulseTween = null;
        g.setAlpha(1);
      }
    }
  }

  destroy(): void {
    this.shimmerTween?.stop();
    this.shimmerTween = null;
    this.targetPulseTween?.stop();
    this.targetPulseTween = null;
    this.container.destroy(true);
    this.marks.selected.destroy();
    this.marks.target.destroy();
  }

  private refresh(animateDrift: boolean): void {
    const c = tileToScreen(this.pos, this.layout);
    const hw = this.layout.halfW;
    const hh = this.layout.halfH;
    const th = this.layout.thickness;
    const pal = TILE_PALETTE[this.tile.kind];

    this.container.setPosition(c.x, c.y);

    // 1. Объёмный изометрический блок (левая грань, правая грань, верхний ромб)
    this.slab.clear();
    // Левая нижняя грань
    this.slab.fillStyle(pal.leftSide, 1);
    this.slab.beginPath();
    this.slab.moveTo(-hw, 0);
    this.slab.lineTo(0, hh);
    this.slab.lineTo(0, hh + th);
    this.slab.lineTo(-hw, th);
    this.slab.closePath();
    this.slab.fillPath();

    // Правая нижняя грань
    this.slab.fillStyle(pal.rightSide, 1);
    this.slab.beginPath();
    this.slab.moveTo(0, hh);
    this.slab.lineTo(hw, 0);
    this.slab.lineTo(hw, th);
    this.slab.lineTo(0, hh + th);
    this.slab.closePath();
    this.slab.fillPath();

    // Верхняя грань ромба
    this.slab.fillStyle(pal.top, 1);
    this.slab.beginPath();
    this.slab.moveTo(0, -hh);
    this.slab.lineTo(hw, 0);
    this.slab.lineTo(0, hh);
    this.slab.lineTo(-hw, 0);
    this.slab.closePath();
    this.slab.fillPath();

    // Контур ромба и граней (мультяшный стиль Концепта 1)
    this.slab.lineStyle(1.6, pal.stroke, 0.72);
    this.slab.beginPath();
    this.slab.moveTo(0, -hh);
    this.slab.lineTo(hw, 0);
    this.slab.lineTo(0, hh);
    this.slab.lineTo(-hw, 0);
    this.slab.closePath();
    this.slab.strokePath();

    this.slab.lineStyle(1.3, pal.stroke, 0.55);
    this.slab.beginPath();
    this.slab.moveTo(-hw, 0);
    this.slab.lineTo(-hw, th);
    this.slab.lineTo(0, hh + th);
    this.slab.lineTo(hw, th);
    this.slab.lineTo(hw, 0);
    this.slab.moveTo(0, hh);
    this.slab.lineTo(0, hh + th);
    this.slab.strokePath();

    // 2. Детали по типу клетки (как на Концепте 1)
    this.details.clear();
    this.shimmer.clear();
    this.shimmerTween?.stop();
    this.shimmerTween = null;

    if (this.tile.kind === 'snow' || this.tile.kind === 'path') {
      // Мягкий объёмный блик снега по верхнему-левому краю
      this.details.fillStyle(0xffffff, 0.7);
      this.details.fillEllipse(-hw * 0.16, -hh * 0.24, hw * 0.62, hh * 0.34);
      this.details.fillStyle(0xdbeaf6, 0.45);
      this.details.fillEllipse(hw * 0.16, hh * 0.26, hw * 0.52, hh * 0.24);
    } else if (this.tile.kind === 'ice') {
      // Глянцевые диагональные блики льда
      this.details.lineStyle(2.5, 0xe8fbff, 0.75);
      this.details.beginPath();
      this.details.moveTo(-hw * 0.46, -hh * 0.08);
      this.details.lineTo(hw * 0.06, -hh * 0.55);
      this.details.moveTo(-hw * 0.12, hh * 0.48);
      this.details.lineTo(hw * 0.45, -hh * 0.05);
      this.details.strokePath();

      // Стрелка скольжения (как на Концепте 1)
      this.details.lineStyle(2.4, 0x0d7a9c, 0.78);
      this.details.beginPath();
      this.details.moveTo(-hw * 0.28, -hh * 0.18);
      this.details.lineTo(hw * 0.28, hh * 0.18);
      // Наконечники стрелки
      this.details.moveTo(hw * 0.12, hh * 0.22);
      this.details.lineTo(hw * 0.28, hh * 0.18);
      this.details.lineTo(hw * 0.22, hh * 0.02);
      this.details.moveTo(-hw * 0.12, -hh * 0.22);
      this.details.lineTo(-hw * 0.28, -hh * 0.18);
      this.details.lineTo(-hw * 0.22, -hh * 0.02);
      this.details.strokePath();

      // Живой периодический блик на льду
      this.shimmer.fillStyle(0xffffff, 0.42);
      this.shimmer.beginPath();
      this.shimmer.moveTo(-hw * 0.3, -hh * 0.15);
      this.shimmer.lineTo(hw * 0.15, -hh * 0.42);
      this.shimmer.lineTo(hw * 0.34, -hh * 0.24);
      this.shimmer.lineTo(-hw * 0.12, hh * 0.06);
      this.shimmer.closePath();
      this.shimmer.fillPath();

      const phase = ((this.pos.x * 3 + this.pos.y * 5) % 6) * 280;
      this.shimmer.setAlpha(0.08);
      this.shimmerTween = this.scene.tweens.add({
        targets: this.shimmer,
        alpha: { from: 0.06, to: 0.65 },
        duration: 950,
        delay: phase,
        yoyo: true,
        repeat: -1,
        hold: 400,
        ease: 'Sine.easeInOut',
      });
    } else if (this.tile.kind === 'warm') {
      // Тёплое оранжевое свечение камина + тающие островки снега (как на Концепте 1!)
      this.details.fillStyle(0xffb55a, 0.55);
      this.details.fillEllipse(0, 0, hw * 1.15, hh * 0.92);
      this.details.fillStyle(0xf2f8ff, 0.85);
      this.details.fillEllipse(-hw * 0.22, -hh * 0.18, hw * 0.46, hh * 0.32);
      this.details.fillEllipse(hw * 0.2, hh * 0.18, hw * 0.32, hh * 0.2);

      // Мягкая пульсация тепла от камина
      this.shimmer.fillStyle(0xffd27a, 0.32);
      this.shimmer.fillEllipse(0, 0, hw * 1.3, hh * 1.1);
      this.shimmer.setAlpha(0.15);
      this.shimmerTween = this.scene.tweens.add({
        targets: this.shimmer,
        alpha: { from: 0.12, to: 0.48 },
        duration: 720,
        delay: (this.pos.x + this.pos.y) * 180,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    } else if (this.tile.kind === 'nora') {
      // Мышиная норка
      this.details.fillStyle(0x1b100b, 0.95);
      this.details.fillEllipse(0, 2, hw * 0.78, hh * 0.66);
      this.details.lineStyle(2, 0x8c6852, 0.8);
      this.details.strokeEllipse(0, 2, hw * 0.78, hh * 0.66);
    } else if (this.tile.kind === 'rock') {
      // Камень: два валуна с бликом
      this.details.fillStyle(0x4a505c, 0.35).fillEllipse(0, 6, hw * 1.0, hh * 0.6);
      this.details.fillStyle(0x9aa1ad, 1).fillEllipse(-hw * 0.12, -hh * 0.1, hw * 0.78, hh * 0.9);
      this.details.lineStyle(2, 0x363c46, 1).strokeEllipse(-hw * 0.12, -hh * 0.1, hw * 0.78, hh * 0.9);
      this.details.fillStyle(0xdde1e8, 0.9).fillEllipse(-hw * 0.28, -hh * 0.3, hw * 0.26, hh * 0.22);
      this.details.fillStyle(0x80878f, 1).fillEllipse(hw * 0.28, hh * 0.1, hw * 0.4, hh * 0.46);
    } else if (this.tile.kind === 'tree') {
      // Уютный уголок с подарками у ёлки
      this.details.fillStyle(0x256d44, 0.42);
      this.details.fillEllipse(0, 2, hw * 1.18, hh * 0.92);
      // Красный подарок с золотой лентой и бантом
      this.details.fillStyle(0xc92a3e, 1).fillRoundedRect(-17, -9, 15, 13, 2);
      this.details.lineStyle(1.5, 0x3b0c14, 0.9).strokeRoundedRect(-17, -9, 15, 13, 2);
      this.details.fillStyle(0xffd54a, 1).fillRect(-11, -9, 3, 13);
      this.details.fillRect(-17, -4, 15, 3);
      // Синий подарок с золотой лентой
      this.details.fillStyle(0x2d7dd2, 1).fillRoundedRect(1, -5, 14, 12, 2);
      this.details.lineStyle(1.5, 0x102a4c, 0.9).strokeRoundedRect(1, -5, 14, 12, 2);
      this.details.fillStyle(0xffd54a, 1).fillRect(6.5, -5, 3, 12);
      this.details.fillRect(1, -0.5, 14, 3);
      // Зелёный маленький подарок сверху
      this.details.fillStyle(0x2f9e44, 1).fillRoundedRect(-5, -16, 11, 10, 2);
      this.details.lineStyle(1.5, 0x0f3d1a, 0.9).strokeRoundedRect(-5, -16, 11, 10, 2);
      this.details.fillStyle(0xff6b6b, 1).fillRect(-1, -16, 2.5, 10);
    }

    // 3. Подсветки ромба (selected / target)
    for (const kind of ['selected', 'target'] as const) {
      const g = this.marks[kind];
      const st = HIGHLIGHT_STYLE[kind];
      g.clear();
      g.setPosition(c.x, c.y);
      g.fillStyle(st.fill, st.alpha);
      g.beginPath();
      g.moveTo(0, -hh + 2);
      g.lineTo(hw - 3, 0);
      g.lineTo(0, hh - 2);
      g.lineTo(-hw + 3, 0);
      g.closePath();
      g.fillPath();
      g.lineStyle(3, st.stroke, 0.95);
      g.strokePath();
    }

    // 4. Сугроб-баррикада с визуальным постепенным таянием у камина
    const drift = this.tile.snowdrift;
    const hasDrift = drift !== null;
    this.driftShadow.setVisible(hasDrift).setSize(hw * 1.18, hh * 0.65);
    this.driftSprite.setVisible(hasDrift);

    if (hasDrift) {
      const melt = meltSeconds(this.tile);
      // Чем меньше ходов до таяния, тем сильнее сугроб проседает!
      const meltFactor = melt === 1 ? 0.66 : 1.0;
      const targetW = hw * 1.48;
      const targetH = hh * 1.55 * meltFactor;

      if (this.driftSprite instanceof Phaser.GameObjects.Image) {
        this.driftSprite.setDisplaySize(targetW, targetH);
        this.driftSprite.setAlpha(melt === 1 ? 0.84 : 1);
        if (melt === 1) this.driftSprite.setTint(0xffebd6);
        else this.driftSprite.clearTint();
      } else {
        this.driftSprite.setSize(targetW * 0.7, targetH * 0.6);
      }

      if (animateDrift) {
        const finalScaleX = this.driftSprite.scaleX;
        const finalScaleY = this.driftSprite.scaleY;
        this.driftSprite.setScale(finalScaleX * 1.15, finalScaleY * 0.35);
        this.scene.tweens.add({
          targets: this.driftSprite,
          scaleX: finalScaleX,
          scaleY: finalScaleY,
          duration: 240,
          ease: 'Back.easeOut',
        });
      }

      this.meltBadgeBg.setVisible(melt !== null).setPosition(0, -hh * 0.68);
      this.meltText
        .setVisible(melt !== null)
        .setText(melt !== null ? String(melt) : '')
        .setPosition(0, -hh * 0.68);
    } else {
      this.meltBadgeBg.setVisible(false);
      this.meltText.setVisible(false);
    }
  }
}
