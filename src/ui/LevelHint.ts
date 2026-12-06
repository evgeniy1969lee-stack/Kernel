import Phaser from 'phaser';
import { minTextSize } from './layout';
import { subscribeLanguage, t, type TranslationKey } from '../i18n/i18n';
import { Button } from './Button';
import { button, panel, spacing, typography } from './theme';

// Подсказка цели и механики уровня (на каждом уровне, включая первый).
const hintKeys: Record<string, TranslationKey> = {
  '1': 'hint.level.1',
  '2': 'hint.level.2',
  '3': 'hint.level.3',
  '4': 'hint.level.4',
  '5': 'hint.level.5',
};

// Над обучением и HUD, под модальными слоями паузы.
// Размещён в свободном правом нижнем углу, чтобы не закрывать ёлку и камин.
const depth = 900;
const x = 980;
const y = 355;
const width = 296;
const HINT_AUTO_HIDE_MS = 8000;

export class LevelHint {
  private readonly frame: Phaser.GameObjects.Graphics;
  private readonly label: Phaser.GameObjects.Text;
  private readonly toggle: Button;
  private readonly unsubscribe: () => void;
  private readonly key: TranslationKey | undefined;
  /** На узком экране (телефон) подсказка по умолчанию свёрнута: не перекрывает поле. */
  private expanded = typeof window === 'undefined' || window.innerWidth >= 900;
  private destroyed = false;

  constructor(private readonly scene: Phaser.Scene, levelId: string) {
    this.key = hintKeys[levelId];
    this.frame = scene.add.graphics().setScrollFactor(0).setDepth(depth);
    this.label = scene.add.text(x + spacing.md, y + spacing.md, '', {
      fontFamily: typography.bodyFontFamily,
      fontSize: `${minTextSize(20)}px`,
      color: typography.color,
      wordWrap: { width: width - 2 * spacing.md },
    }).setScrollFactor(0).setDepth(depth + 1);
    this.toggle = new Button(scene, {
      x: x + width / 2,
      y: y + 22,
      width: 150,
      height: 44,
      text: '',
      onClick: () => {
        this.expanded = !this.expanded;
        this.refresh();
      },
    }).setScrollFactor(0).setDepth(depth + 2);
    this.toggle.on('pointerdown', this.stopPointer);
    this.toggle.on('pointerup', this.stopPointer);
    this.unsubscribe = subscribeLanguage(() => this.refresh());
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
    scene.events.once(Phaser.Scenes.Events.DESTROY, this.destroy, this);
    this.refresh();
    // Через 8 секунд подсказка сворачивается сама, чтобы не мешать полю.
    scene.time.delayedCall(HINT_AUTO_HIDE_MS, () => {
      if (this.destroyed || !this.expanded) return;
      this.expanded = false;
      this.refresh();
    });
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.unsubscribe();
    this.scene.events.off(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
    this.scene.events.off(Phaser.Scenes.Events.DESTROY, this.destroy, this);
    this.toggle.off('pointerdown', this.stopPointer);
    this.toggle.off('pointerup', this.stopPointer);
    for (const item of [this.frame, this.label, this.toggle]) {
      if (item.scene) item.destroy();
    }
  }

  private refresh(): void {
    if (this.destroyed) return;
    this.frame.clear();
    const visible = this.expanded && !!this.key;
    this.label.setVisible(visible).setText(this.key ? t(this.key) : '');
    // Рамка растёт под фактическую высоту текста, поэтому работает при любом языке и ширине.
    const boxHeight = visible ? this.label.height + 2 * spacing.md : 0;
    if (visible) {
      this.frame.fillStyle(panel.fill, 0.94).fillRoundedRect(x, y, width, boxHeight, panel.radius);
      this.frame.lineStyle(panel.borderWidth, panel.border).strokeRoundedRect(x, y, width, boxHeight, panel.radius);
    }
    this.toggle.setPosition(x + width / 2, visible ? y + boxHeight + 10 + 22 : 534)
      .setVisible(!!this.key)
      .setText(t(this.expanded ? 'hint.hide' : 'hint.show'));
  }

  private stopPointer(_pointer: Phaser.Input.Pointer, _x: number, _y: number, event: Phaser.Types.Input.EventData): void {
    event.stopPropagation();
  }
}
