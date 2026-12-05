import Phaser from 'phaser';
import balance from '../data/balance.json';
import type { Unit } from '../game/types';
import { t } from '../i18n/i18n';
import { typography } from './theme';

/**
 * Полоса здоровья Мышиного Короля по центру сверху с золотой короной (по референсу 2).
 * Появляется только на уровне 5.
 */
export class KingBar extends Phaser.GameObjects.Container {
  private readonly bg: Phaser.GameObjects.Graphics;
  private readonly label: Phaser.GameObjects.Text;
  private readonly hpText: Phaser.GameObjects.Text;
  private readonly bar: Phaser.GameObjects.Graphics;
  private readonly crown: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene) {
    super(scene, 420, 14);

    this.bg = scene.add.graphics();
    this.bg.fillStyle(0x1f1426, 0.92).fillRoundedRect(0, 0, 440, 68, 14);
    this.bg.lineStyle(2.5, 0xd9a84e, 1).strokeRoundedRect(0, 0, 440, 68, 14);

    this.label = scene.add
      .text(220, 14, t('hud.king'), {
        fontFamily: typography.fontFamily,
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#f8ebd2',
      })
      .setOrigin(0.5, 0.5);

    this.bar = scene.add.graphics();

    this.hpText = scene.add
      .text(422, 42, '', {
        fontFamily: typography.bodyFontFamily,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#fce7f3',
      })
      .setOrigin(1, 0.5);

    // Золотая эмблема короны слева от полосы
    this.crown = scene.add.graphics();
    this.drawCrownBadge();

    this.add([this.bg, this.label, this.bar, this.hpText, this.crown]);
    this.setScrollFactor(0);
    this.setVisible(false);
    scene.add.existing(this);
  }

  private drawCrownBadge(): void {
    this.crown.clear();
    this.crown.fillStyle(0x4c1d6e, 1).fillCircle(30, 40, 20);
    this.crown.lineStyle(2.5, 0xf2c14e, 1).strokeCircle(30, 40, 20);
    // Корона
    this.crown.fillStyle(0xffd54a, 1);
    this.crown.beginPath();
    this.crown.moveTo(18, 46);
    this.crown.lineTo(16, 33);
    this.crown.lineTo(23, 39);
    this.crown.lineTo(30, 29);
    this.crown.lineTo(37, 39);
    this.crown.lineTo(44, 33);
    this.crown.lineTo(42, 46);
    this.crown.closePath();
    this.crown.fillPath();
    this.crown.fillStyle(0xe11d48, 1).fillCircle(30, 41, 2.5);
  }

  updateKing(king: Unit | undefined): void {
    if (!this.scene) return;
    const visible = king !== undefined && king.kind === 'mouseKing';
    this.setVisible(visible);
    if (!visible) return;

    const maxHp = Math.max(1, balance.king.hp);
    const hp = Number.isFinite(king.hp) ? Math.max(0, Math.min(maxHp, king.hp)) : 0;
    const ratio = hp / maxHp;

    const barX = 58;
    const barY = 32;
    const barW = 315;
    const barH = 20;

    this.bar.clear();
    this.bar.fillStyle(0x2e1738, 1).fillRoundedRect(barX, barY, barW, barH, 8);
    if (ratio > 0) {
      this.bar.fillStyle(0xc026d3, 1).fillRoundedRect(barX + 2, barY + 2, (barW - 4) * ratio, barH - 4, 6);
      this.bar.fillStyle(0xf0abfc, 0.4).fillRoundedRect(barX + 4, barY + 3, (barW - 8) * ratio, 5, 3);
    }
    this.bar.lineStyle(2, 0xd9a84e, 1).strokeRoundedRect(barX, barY, barW, barH, 8);
    this.hpText.setText(`${hp}/${maxHp}`);
  }

  refreshLanguage(): void {
    if (!this.scene) return;
    this.label.setText(t('hud.king'));
  }
}
