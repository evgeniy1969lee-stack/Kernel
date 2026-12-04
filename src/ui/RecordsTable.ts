import Phaser from 'phaser';
import { subscribeLanguage, t } from '../i18n/i18n';
import type { RecordEntry } from '../storage/records';
import { colors, panel, typography } from './theme';

/** Display-only table. Entries must already be sorted by the caller. */
export class RecordsTable extends Phaser.GameObjects.Container {
  static readonly WIDTH = 600;
  static readonly HEIGHT = 260;
  private entries: RecordEntry[] = [];
  private readonly headers: Phaser.GameObjects.Text[];
  private readonly rows: Phaser.GameObjects.Text[][];
  private readonly empty: Phaser.GameObjects.Text;
  private readonly unsubscribeLanguage: () => void;
  private destroyed = false;
  private readonly handleSceneEnd = (): void => { this.destroy(); };

  /** x and y are the top-left corner in logical scene coordinates. */
  constructor(scene: Phaser.Scene, x = 0, y = 0, entries: readonly RecordEntry[] = []) {
    super(scene, x, y);
    const background = scene.add.graphics();
    background.fillStyle(panel.insetFill).fillRoundedRect(0, 0, RecordsTable.WIDTH, RecordsTable.HEIGHT, panel.radius);
    background.lineStyle(panel.borderWidth, colors.accent).strokeRoundedRect(0, 0, RecordsTable.WIDTH, RecordsTable.HEIGHT, panel.radius);
    background.fillStyle(colors.green).fillRoundedRect(8, 48, RecordsTable.WIDTH - 16, 36, panel.radius / 2);
    this.add(background);
    const text = (xPos: number, yPos: number, color: string = typography.color): Phaser.GameObjects.Text => {
      const item = scene.add.text(xPos, yPos, '', {
        fontFamily: typography.bodyFontFamily, fontSize: `${typography.sizes.small}px`, color,
      }).setOrigin(0, 0.5);
      this.add(item);
      return item;
    };
    this.headers = [text(20, 26, typography.mutedColor), text(125, 26, typography.mutedColor), text(390, 26, typography.mutedColor)];
    this.rows = Array.from({ length: 5 }, (_, index) => {
      const yPos = 66 + index * 38;
      return [text(20, yPos), text(125, yPos), text(390, yPos)];
    });
    this.empty = text(20, 110, typography.mutedColor);
    this.setSize(RecordsTable.WIDTH, RecordsTable.HEIGHT).setScrollFactor(0);
    scene.add.existing(this);
    this.unsubscribeLanguage = subscribeLanguage(() => this.refresh());
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.handleSceneEnd);
    scene.events.once(Phaser.Scenes.Events.DESTROY, this.handleSceneEnd);
    this.setRecords(entries);
  }

  /** Replaces the snapshot without modifying the supplied array or entries. */
  setRecords(entries: readonly RecordEntry[]): void {
    if (this.destroyed) return;
    this.entries = entries.slice(0, 5).map(entry => ({ score: entry.score, name: entry.name }));
    this.refresh();
  }

  override destroy(fromScene?: boolean): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.unsubscribeLanguage();
    this.scene.events.off(Phaser.Scenes.Events.SHUTDOWN, this.handleSceneEnd);
    this.scene.events.off(Phaser.Scenes.Events.DESTROY, this.handleSceneEnd);
    super.destroy(fromScene);
  }

  private fit(item: Phaser.GameObjects.Text, value: string, width: number): void {
    item.setScale(1).setText(value);
    if (item.width > width) item.setScale(width / item.width, 1);
  }

  private fitName(item: Phaser.GameObjects.Text, value: string, width: number): void {
    item.setScale(1).setText(value);
    if (item.width <= width) return;
    const Segmenter = (Intl as unknown as { Segmenter?: new (locale?: string, options?: { granularity: 'grapheme' }) => { segment(input: string): Iterable<{ segment: string }> } }).Segmenter;
    const parts = Segmenter ? Array.from(new Segmenter(undefined, { granularity: 'grapheme' }).segment(value), part => part.segment) : Array.from(value);
    let low = 0;
    let high = parts.length;
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      item.setText(parts.slice(0, middle).join('') + '…');
      if (item.width <= width) low = middle; else high = middle - 1;
    }
    item.setText(parts.slice(0, low).join('') + '…');
  }

  private refresh(): void {
    if (this.destroyed) return;
    const headings = [t('records.place'), t('records.name'), t('records.score')];
    this.headers.forEach((item, index) => this.fit(item, headings[index], [90, 250, 190][index]));
    this.empty.setVisible(this.entries.length === 0);
    this.fit(this.empty, t('records.empty'), 560);
    this.rows.forEach((row, index) => {
      const entry = this.entries[index];
      row.forEach(item => item.setVisible(entry !== undefined));
      if (!entry) return;
      const name = entry.name?.trim() || t('records.defaultName');
      const values = [String(index + 1), name.replace(/\s+/g, ' '), String(entry.score)];
      row.forEach((item, column) => column === 1
        ? this.fitName(item, values[column], 250)
        : this.fit(item, values[column], [90, 250, 190][column]));
    });
  }
}
