// Отрисовка одной клетки поля и её подсветки (задача C2).
// Только отображение: игровых правил здесь нет.

import Phaser from 'phaser';
import type { Pos, Tile, TileKind } from '../game/types';
import type { Layout } from './layout';

/** Цвета-заглушки для видов клеток. */
export const TILE_COLORS: Record<TileKind, number> = {
  snow: 0xe8f1f8,
  ice: 0x9fd8f0,
  warm: 0xe6935a,
  path: 0xb9a07c,
  nora: 0x3b2a22,
  tree: 0x2e7d4f,
};

export type HighlightKind = 'selected' | 'target';

const HIGHLIGHT_STYLE: Record<HighlightKind, { fill: number; alpha: number; stroke: number }> = {
  selected: { fill: 0xffd54a, alpha: 0.3, stroke: 0xffb300 },
  target: { fill: 0x4ade80, alpha: 0.28, stroke: 0x16a34a },
};

export class TileView {
  private readonly scene: Phaser.Scene;
  private readonly base: Phaser.GameObjects.Rectangle;
  private readonly drift: Phaser.GameObjects.Rectangle;
  private readonly meltText: Phaser.GameObjects.Text;
  private readonly marks: Record<HighlightKind, Phaser.GameObjects.Rectangle>;
  private tile: Tile;
  private layout: Layout;
  private pos: Pos;

  /**
   * @param tileLayer контейнер для клетки и сугроба (нижний слой).
   * @param highlightLayer контейнер для подсветок (над клетками, под юнитами).
   */
  constructor(
    scene: Phaser.Scene,
    tileLayer: Phaser.GameObjects.Container,
    highlightLayer: Phaser.GameObjects.Container,
    layout: Layout,
    pos: Pos,
    tile: Tile,
  ) {
    this.scene = scene;
    this.layout = layout;
    this.pos = { ...pos };
    this.tile = tile;

    this.base = scene.add.rectangle(0, 0, 1, 1, TILE_COLORS[tile.kind]).setOrigin(0, 0);
    this.base.setStrokeStyle(1, 0x0b1626, 0.35);
    this.drift = scene.add.rectangle(0, 0, 1, 1, 0xffffff).setOrigin(0.5);
    this.drift.setStrokeStyle(2, 0x9bb8cf);
    this.meltText = scene.add
      .text(0, 0, '', { fontSize: '16px', color: '#0b1626', fontFamily: 'sans-serif' })
      .setOrigin(0.5);
    tileLayer.add([this.base, this.drift, this.meltText]);

    const mk = (kind: HighlightKind): Phaser.GameObjects.Rectangle => {
      const s = HIGHLIGHT_STYLE[kind];
      const r = scene.add.rectangle(0, 0, 1, 1, s.fill, s.alpha).setOrigin(0, 0);
      r.setStrokeStyle(3, s.stroke).setVisible(false);
      highlightLayer.add(r);
      return r;
    };
    this.marks = { selected: mk('selected'), target: mk('target') };

    this.refresh();
  }

  /** Обновляет вид клетки (вид тайла, сугроб, подпись таяния). */
  setTile(tile: Tile): void {
    this.tile = tile;
    this.refresh();
  }

  /** Применяет новую раскладку (размер и положение клетки). */
  setLayout(layout: Layout): void {
    this.layout = layout;
    this.refresh();
  }

  /** Переносит вид на другую клетку поля. */
  setPos(pos: Pos): void {
    this.pos = { ...pos };
    this.refresh();
  }

  /** Включает или выключает подсветку: 'selected' (выбор) или 'target' (цель действия). */
  highlight(on: boolean, kind: HighlightKind): void {
    this.marks[kind].setVisible(on);
  }

  destroy(): void {
    this.base.destroy();
    this.drift.destroy();
    this.meltText.destroy();
    this.marks.selected.destroy();
    this.marks.target.destroy();
  }

  private refresh(): void {
    const s = this.layout.tileSize;
    const x = this.layout.offsetX + this.pos.x * s;
    const y = this.layout.offsetY + this.pos.y * s;

    this.base.setPosition(x, y).setSize(s, s).setFillStyle(TILE_COLORS[this.tile.kind]);
    for (const r of [this.marks.selected, this.marks.target]) {
      r.setPosition(x, y).setSize(s, s);
    }

    const drift = this.tile.snowdrift;
    this.drift.setVisible(drift !== null);
    this.drift.setPosition(x + s / 2, y + s / 2).setSize(s * 0.7, s * 0.7);

    const melt = drift?.meltTurnsLeft ?? null;
    this.meltText.setVisible(melt !== null);
    this.meltText.setText(melt !== null ? String(melt) : '');
    this.meltText.setPosition(x + s / 2, y + s / 2);
  }
}
