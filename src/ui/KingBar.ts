import Phaser from 'phaser';
import balance from '../data/balance.json';
import type { Unit } from '../game/types';
import { t } from '../i18n/i18n';
import { colors, typography } from './theme';

export class KingBar extends Phaser.GameObjects.Container {
  private readonly label: Phaser.GameObjects.Text;
  private readonly bar: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene) {
    super(scene, 440, 96);
    this.label = scene.add.text(0, 0, t('hud.king'), {
      fontFamily: typography.bodyFontFamily,
      fontSize: `${typography.sizes.small}px`,
      color: typography.color,
    });
    this.bar = scene.add.graphics();
    this.add([this.label, this.bar]);
    this.setScrollFactor(0);
    this.setVisible(false);
    scene.add.existing(this);
  }

  updateKing(king: Unit | undefined): void {
    if (!this.scene) return;
    this.setVisible(king !== undefined && king.kind === 'mouseKing');
    if (!king || king.kind !== 'mouseKing') return;
    const ratio = Number.isFinite(king.hp) && balance.king.hp > 0
      ? Math.max(0, Math.min(1, king.hp / balance.king.hp)) : 0;
    this.bar.clear();
    this.bar.fillStyle(colors.panelInset).fillRect(0, 24, 400, 12);
    this.bar.fillStyle(colors.primary).fillRect(0, 24, 400 * ratio, 12);
    this.bar.lineStyle(2, colors.accent).strokeRect(0, 24, 400, 12);
  }

  refreshLanguage(): void {
    if (!this.scene) return;
    this.label.setText(t('hud.king'));
  }
}
