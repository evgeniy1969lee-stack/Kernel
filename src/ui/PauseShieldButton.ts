import Phaser from 'phaser';
import { minTextSize } from './layout';
import { audioManager } from '../audio/AudioManager';
import { SFX_KEYS } from '../audio/keys';
import { drawSnowCap } from './ornateChrome';
import { typography } from './theme';

/**
 * Королевская бордово-золотая кнопка «II ПАУЗА» со снежной шапкой (по референсу пользователя).
 */
export class PauseShieldButton extends Phaser.GameObjects.Container {
  private readonly bg: Phaser.GameObjects.Graphics;
  private readonly label: Phaser.GameObjects.Text;
  private readonly onClick: () => void;
  private enabled = true;
  private hovered = false;
  private pressed = false;
  private readonly btnW = 104;
  private readonly btnH = 68;

  constructor(scene: Phaser.Scene, x: number, y: number, text: string, onClick: () => void) {
    super(scene, x, y);
    this.onClick = onClick;

    this.bg = scene.add.graphics();
    this.label = scene.add
      .text(0, 17, text.toUpperCase(), {
        fontFamily: typography.fontFamily,
        fontSize: `${minTextSize(14)}px`,
        fontStyle: 'bold',
        color: '#f8ebd0',
      })
      .setOrigin(0.5);

    this.add([this.bg, this.label]);
    this.setSize(this.btnW, this.btnH);
    this.setScrollFactor(0);
    this.setDepth(520);
    this.setInteractive(
      new Phaser.Geom.Rectangle(0, 0, this.btnW, this.btnH),
      Phaser.Geom.Rectangle.Contains,
    );

    this.on('pointerover', () => {
      if (!this.enabled) return;
      this.hovered = true;
      this.draw();
    });
    this.on('pointerout', () => {
      this.hovered = false;
      this.pressed = false;
      this.draw();
    });
    this.on('pointerdown', (pointer: Phaser.Input.Pointer, _x: number, _y: number, ev: Phaser.Types.Input.EventData) => {
      ev.stopPropagation();
      if (!this.enabled || (!pointer.wasTouch && pointer.button !== 0)) return;
      this.pressed = true;
      this.draw();
    });
    this.on('pointerup', (pointer: Phaser.Input.Pointer, _x: number, _y: number, ev: Phaser.Types.Input.EventData) => {
      ev.stopPropagation();
      if (!this.enabled || !this.pressed) return;
      this.pressed = false;
      this.draw();
      if (!pointer.wasCanceled) {
        audioManager.playSfx(SFX_KEYS.uiClick);
        this.onClick();
      }
    });

    scene.add.existing(this);
    this.setText(text);
    this.draw();
  }

  setText(text: string): void {
    this.label.setText(text.toUpperCase()).setScale(1);
    if (this.label.width > this.btnW - 16) {
      this.label.setScale((this.btnW - 16) / this.label.width);
    }
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.hovered = false;
    this.pressed = false;
    if (enabled) this.setInteractive();
    else this.disableInteractive();
    this.draw();
  }

  private draw(): void {
    const g = this.bg;
    g.clear();

    const fill = !this.enabled
      ? 0x4b3f3a
      : this.pressed
        ? 0x491016
        : this.hovered
          ? 0x86212c
          : 0x62151e;

    const hw = this.btnW / 2;
    const hh = this.btnH / 2;

    // Тень + бордово-золотой щит
    g.fillStyle(0x0b0504, 0.5).fillRoundedRect(-hw + 2, -hh + 4, this.btnW, this.btnH, 14);
    g.fillStyle(fill, 0.98).fillRoundedRect(-hw, -hh, this.btnW, this.btnH, 14);
    g.lineStyle(2.6, 0xdfa94b, 1).strokeRoundedRect(-hw, -hh, this.btnW, this.btnH, 14);
    g.lineStyle(1, 0xfff0be, 0.55).strokeRoundedRect(-hw + 4, -hh + 4, this.btnW - 8, this.btnH - 8, 10);

    // Снежная шапка сверху кнопки паузы
    drawSnowCap(g, -hw + 12, -hh - 1, this.btnW - 24, 6);

    // Иконка «II» (пауза)
    g.fillStyle(0xfdf2dc, this.enabled ? 1 : 0.5);
    g.fillRoundedRect(-11, -21, 7, 22, 2);
    g.fillRoundedRect(4, -21, 7, 22, 2);
  }
}
