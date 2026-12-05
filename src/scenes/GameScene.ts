import Phaser from 'phaser';
import { Grid } from '../game/Grid';
import type { GameState, Pos, Tile, Unit, UnitKind } from '../game/types';
import { NutcrackerView } from '../ui/NutcrackerView';
import { TileView } from '../ui/TileView';
import { FIELD_AREA, layoutFor, tileAt, tileCenter, type Layout } from '../ui/layout';

// Слои сцены. NutcrackerView сам ставит себе depth 20 и остаётся поверх всего.
const DEPTH_TILES = 0;
const DEPTH_MARKS = 5;
const DEPTH_UNITS = 10;

const UNIT_COLORS: Record<UnitKind, number> = {
  nutcracker: 0xc0392b,
  snowman: 0xffffff,
  snowball: 0xdfeaf2,
  mouse: 0x8d8d8d,
  candleMouse: 0xd8a24a,
  minerMouse: 0x6d5a45,
  mouseKing: 0x7a3b8f,
};

const UNIT_LABELS: Record<UnitKind, string> = {
  nutcracker: 'Щ',
  snowman: 'Сн',
  snowball: 'Ком',
  mouse: 'М',
  candleMouse: 'Мс',
  minerMouse: 'Мш',
  mouseKing: 'К',
};

function samePos(a: Pos, b: Pos): boolean {
  return a.x === b.x && a.y === b.y;
}

/** Временное стартовое состояние, пока уровни не загружаются из levels.json. */
function makeFallbackState(): GameState {
  const plain: Tile = { kind: 'snow', snowdrift: null };
  const grid = Grid.create(6, 6, () => plain)
    .set(3, 2, { kind: 'ice', snowdrift: null })
    .set(3, 4, { kind: 'ice', snowdrift: null })
    .set(5, 2, { kind: 'nora', snowdrift: null })
    .set(0, 2, { kind: 'tree', snowdrift: null });
  return {
    levelId: 'dev',
    turn: 1,
    snow: 4,
    hearts: 4,
    units: [
      { id: 'nutcracker', kind: 'nutcracker', pos: { x: 1, y: 1 }, hp: 1, stunned: 0 },
      { id: 'mouse-1', kind: 'mouse', pos: { x: 4, y: 2 }, hp: 1, stunned: 0 },
    ],
    grid,
    actionsUsedThisTurn: false,
    pushUsedThisTurn: false,
    score: 0,
    status: 'playing',
  };
}

/**
 * Игровая сцена: показывает GameState, принимает выбор клеток и подсвечивает цели.
 * Игровых правил здесь нет, state не мутируется. События (this.events):
 * 'tileSelected' (Pos) и 'tileDeselected'.
 */
export class GameScene extends Phaser.Scene {
  private state!: GameState;
  private layout!: Layout;
  private tileViews: TileView[] = [];
  private tileLayer!: Phaser.GameObjects.Container;
  private markLayer!: Phaser.GameObjects.Container;
  private unitLayer!: Phaser.GameObjects.Container;
  private nutcrackerView: NutcrackerView | null = null;
  private selected: Pos | null = null;
  private targets: Pos[] = [];
  private inputEnabled = true;

  constructor() {
    super({ key: 'GameScene' });
  }

  /** Принимает начальное состояние; без него берётся временное тестовое. */
  init(data?: { state?: GameState }): void {
    // TODO C5: заменить на загрузку через LevelLoader
    this.state = data?.state ?? makeFallbackState();
    this.tileViews = [];
    this.nutcrackerView = null;
    this.selected = null;
    this.targets = [];
    this.inputEnabled = true;
  }

  create(): void {
    this.tileLayer = this.add.container(0, 0).setDepth(DEPTH_TILES);
    this.markLayer = this.add.container(0, 0).setDepth(DEPTH_MARKS);
    this.unitLayer = this.add.container(0, 0).setDepth(DEPTH_UNITS);

    this.input.on('pointerdown', this.onPointerDown, this);
    this.events.once('shutdown', this.onShutdown, this);

    this.render();
  }

  /**
   * Перерисовывает поле и юнитов по новому состоянию без пересоздания сцены.
   * Выделение снимается (с 'tileDeselected'), если выбранная клетка вышла за поле.
   * Переданный state не изменяется.
   */
  setState(state: GameState): void {
    this.state = state;
    if (this.selected && !state.grid.inBounds(this.selected.x, this.selected.y)) {
      this.clearSelection();
    }
    this.render();
  }

  /** Выбранная клетка (копия) или null. */
  getSelectedTile(): Pos | null {
    return this.selected ? { ...this.selected } : null;
  }

  /** Снимает выделение; если оно было, эмитит 'tileDeselected'. */
  clearSelection(): void {
    if (!this.selected) return;
    this.selected = null;
    this.applyMarks();
    this.events.emit('tileDeselected');
  }

  /** Включает или блокирует выбор клеток (пауза, окна поверх поля). */
  setInputEnabled(enabled: boolean): void {
    this.inputEnabled = enabled;
  }

  /**
   * Подсвечивает клетки-цели, которые передал вызывающий код (ActionBar).
   * Пустой массив снимает подсветку. Сцена сама цели не выбирает.
   */
  setTargetHighlights(tiles: Pos[]): void {
    this.targets = tiles.map((p) => ({ ...p }));
    this.applyMarks();
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (!this.inputEnabled) return;
    // Phaser.Scale.FIT уже переводит координаты указателя в логические 1280×720.
    const pos = tileAt(pointer.x, pointer.y, this.layout);
    if (!pos) return;
    if (this.selected && samePos(this.selected, pos)) {
      this.clearSelection();
      return;
    }
    this.selected = pos;
    this.applyMarks();
    this.events.emit('tileSelected', { ...pos });
  }

  private onShutdown(): void {
    this.input.off('pointerdown', this.onPointerDown, this);
    this.tweens.killAll();
    this.nutcrackerView?.destroy();
    this.nutcrackerView = null;
    this.tileViews = [];
  }

  private render(): void {
    const { grid } = this.state;
    this.layout = layoutFor(
      grid.width,
      grid.height,
      FIELD_AREA.width,
      FIELD_AREA.height,
      FIELD_AREA.x,
      FIELD_AREA.y,
    );
    this.renderTiles();
    this.renderUnits();
    this.applyMarks();
  }

  private renderTiles(): void {
    const { grid } = this.state;
    const count = grid.width * grid.height;
    if (this.tileViews.length !== count) {
      for (const v of this.tileViews) v.destroy();
      this.tileViews = [];
      for (let y = 0; y < grid.height; y++) {
        for (let x = 0; x < grid.width; x++) {
          this.tileViews.push(
            new TileView(this, this.tileLayer, this.markLayer, this.layout, { x, y }, grid.get(x, y)),
          );
        }
      }
      return;
    }
    // Размер поля тот же: обновляем существующие клетки.
    this.tileViews.forEach((view, i) => {
      const x = i % grid.width;
      const y = Math.floor(i / grid.width);
      view.setLayout(this.layout);
      view.setTile(grid.get(x, y));
    });
  }

  private renderUnits(): void {
    this.unitLayer.removeAll(true);
    const nutcracker = this.state.units.find((u) => u.kind === 'nutcracker');

    if (nutcracker) {
      if (!this.nutcrackerView) {
        this.nutcrackerView = new NutcrackerView(this, {
          // layout читается при каждом вызове, не кешируется
          tileToWorld: (p) => tileCenter(p, this.layout),
        });
      }
      this.nutcrackerView.setPosition(nutcracker.pos);
    } else if (this.nutcrackerView) {
      this.nutcrackerView.destroy();
      this.nutcrackerView = null;
    }

    for (const unit of this.state.units) {
      if (unit.kind === 'nutcracker') continue;
      this.unitLayer.add(this.makeUnitObject(unit));
    }
  }

  private makeUnitObject(unit: Unit): Phaser.GameObjects.Container {
    const c = tileCenter(unit.pos, this.layout);
    const r = this.layout.tileSize * 0.32;
    const circle = this.add.circle(0, 0, r, UNIT_COLORS[unit.kind]).setStrokeStyle(2, 0x0b1626);
    const extra = unit.kind === 'snowball' && unit.size ? ` ${unit.size}` : ` ${unit.hp}`;
    const label = this.add
      .text(0, 0, UNIT_LABELS[unit.kind] + extra, {
        fontSize: '14px',
        color: unit.kind === 'snowman' || unit.kind === 'snowball' ? '#0b1626' : '#ffffff',
        fontFamily: 'sans-serif',
      })
      .setOrigin(0.5);
    const parts: Phaser.GameObjects.GameObject[] = [circle, label];
    if (unit.stunned > 0) {
      parts.push(
        this.add
          .text(r, -r, 'z', { fontSize: '16px', color: '#0b1626', fontFamily: 'sans-serif' })
          .setOrigin(0.5),
      );
    }
    const container = this.add.container(c.x, c.y, parts);
    container.setAlpha(unit.stunned > 0 ? 0.5 : 1);
    return container;
  }

  private applyMarks(): void {
    const { grid } = this.state;
    this.tileViews.forEach((view, i) => {
      const p = { x: i % grid.width, y: Math.floor(i / grid.width) };
      view.highlight(this.selected !== null && samePos(this.selected, p), 'selected');
      view.highlight(this.targets.some((t) => samePos(t, p)), 'target');
    });
  }
}
