import Phaser from 'phaser';
import { minTextSize } from './layout';
import balance from '../data/balance.json';
import type { Unit } from '../game/types';
import { t } from '../i18n/i18n';
import { drawMiniCrown } from './ornateChrome';
import { typography } from './theme';

/**
 * Компактная королевская полоса здоровья Мышиного Короля (уровень 5).
 * Размещается ровно под центральным гербом Уровня/Очков (y: 84..116),
 * не перекрывая ни изометрическую сетку 7×7, ни ёлку, ни камин.
 */
export class KingBar extends Phaser.GameObjects.Container {
  private readonly bg: Phaser.GameObjects.Graphics;
  private readonly bar: Phaser.GameObjects.Graphics;
  private readonly label: Phaser.GameObjects.Text;
  private readonly hpText: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene) {
    super(scene, 598, 84);

    this.bg = scene.add.graphics();
    this.bg.fillStyle(0x281233, 0.95).fillRoundedRect(0, 0, 316, 34, 10);
    this.bg.lineStyle(2, 0xe0b258, 1).strokeRoundedRect(0, 0, 316, 34, 10);
    this.bg.fillStyle(0x4c1d6e, 1).fillCircle(20, 17, 13);
    this.bg.lineStyle(1.5, 0xf6d379, 1).strokeCircle(20, 17, 13);
    drawMiniCrown(this.bg, 20, 18, 0.56);

    this.label = scene.add
      .text(38, 17, t('hud.king'), {
        fontFamily: typography.fontFamily,
        fontSize: `${minTextSize(16)}px`,
        fontStyle: 'bold',
        color: '#fce7f3',
      })
      .setOrigin(0, 0.5);

    this.bar = scene.add.graphics();

    this.hpText = scene.add
      .text(306, 17, '', {
        fontFamily: typography.bodyFontFamily,
        fontSize: `${minTextSize(16)}px`,
        fontStyle: 'bold',
        color: '#fde68a',
      })
      .setOrigin(1, 0.5);

    this.add([this.bg, this.bar, this.label, this.hpText]);
    this.setScrollFactor(0);
    this.setVisible(false);
    scene.add.existing(this);
  }

  updateKing(king: Unit | undefined): void {
    if (!this.scene) return;
    const visible = king !== undefined && king.kind === 'mouseKing';
    this.setVisible(visible);
    if (!visible) return;

    const maxHp = Math.max(1, balance.king.hp);
    const hp = Number.isFinite(king.hp) ? Math.max(0, Math.min(maxHp, king.hp)) : 0;
    const ratio = hp / maxHp;

    const barX = 166;
    const barY = 9;
    const barW = 104;
    const barH = 16;

    this.bar.clear();
    this.bar.fillStyle(0x1b0b24, 1).fillRoundedRect(barX, barY, barW, barH, 5);
    if (ratio > 0) {
      this.bar.fillStyle(0xc026d3, 1).fillRoundedRect(barX + 2, barY + 2, (barW - 4) * ratio, barH - 4, 4);
      this.bar.fillStyle(0xf5d0fe, 0.45).fillRoundedRect(barX + 3, barY + 3, (barW - 6) * ratio, 4, 2);
    }
    this.bar.lineStyle(1.5, 0xe0b258, 0.95).strokeRoundedRect(barX, barY, barW, barH, 5);

    this.hpText.setText(`${hp}/${maxHp}`);
  }

  refreshLanguage(): void {
    if (!this.scene) return;
    this.label.setText(t('hud.king')).setScale(1);
    if (this.label.width > 122) {
      this.label.setScale(122 / this.label.width);
    }
  }
}
