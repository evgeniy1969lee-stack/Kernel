import Phaser from 'phaser';
import balance from '../data/balance.json';
import type { GameState } from '../game/types';
import { subscribeLanguage, t } from '../i18n/i18n';
import { colors, layout, typography } from './theme';
import { KingBar } from './KingBar';

export class HUD extends Phaser.GameObjects.Container {
  private readonly hearts: Phaser.GameObjects.Text;
  private readonly snow: Phaser.GameObjects.Text;
  private readonly level: Phaser.GameObjects.Text;
  private readonly turn: Phaser.GameObjects.Text;
  private readonly score: Phaser.GameObjects.Text;
  private readonly labels: Phaser.GameObjects.Text[];
  private readonly snowBar: Phaser.GameObjects.Graphics;
  private readonly kingBar: KingBar;
  private readonly unsubscribeLanguage: () => void;
  private destroyed = false;
  private readonly handleSceneEnd = (): void => { this.destroy(); };

  constructor(scene: Phaser.Scene) {
    super(scene, 0, 0);
    const style = {
      fontFamily: typography.bodyFontFamily,
      fontSize: `${typography.sizes.small}px`,
      color: typography.color,
    };
    const background = scene.add.graphics();
    background.fillStyle(colors.panel).fillRoundedRect(layout.safeMargin, 24, layout.width - 2 * layout.safeMargin, 64, 12);
    background.lineStyle(2, colors.accent).strokeRoundedRect(layout.safeMargin, 24, layout.width - 2 * layout.safeMargin, 64, 12);
    const positions = [48, 264, 496, 656, 816];
    this.labels = positions.map(x => scene.add.text(x, 32, '', style));
    this.hearts = scene.add.text(48, 55, '', style);
    this.snow = scene.add.text(264, 55, '', style);
    this.level = scene.add.text(496, 55, '', style);
    this.turn = scene.add.text(656, 55, '', style);
    this.score = scene.add.text(816, 55, '', style);
    this.snowBar = scene.add.graphics();
    this.kingBar = new KingBar(scene);
    this.add([background, ...this.labels, this.hearts, this.snow, this.level, this.turn, this.score, this.snowBar, this.kingBar]);
    this.setScrollFactor(0);
    scene.add.existing(this);
    this.refreshLanguage();
    this.unsubscribeLanguage = subscribeLanguage(() => this.refreshLanguage());
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.handleSceneEnd);
    scene.events.once(Phaser.Scenes.Events.DESTROY, this.handleSceneEnd);
  }

  update(state: GameState, runScore: number): void {
    if (this.destroyed) return;
    const filled = Number.isFinite(state.hearts) ? Math.max(0, Math.min(balance.hearts, Math.floor(state.hearts))) : 0;
    this.hearts.setText('♥'.repeat(filled) + '♡'.repeat(balance.hearts - filled));
    this.snow.setText(`${state.snow} / ${balance.snow.max}`);
    const ratio = Number.isFinite(state.snow) && balance.snow.max > 0
      ? Math.max(0, Math.min(1, state.snow / balance.snow.max)) : 0;
    this.snowBar.clear();
    this.snowBar.fillStyle(colors.panelInset).fillRect(340, 60, 120, 10);
    this.snowBar.fillStyle(colors.ice).fillRect(340, 60, 120 * ratio, 10);
    this.snowBar.lineStyle(1, colors.accent).strokeRect(340, 60, 120, 10);
    this.level.setText(state.levelId);
    this.turn.setText(String(state.turn));
    this.score.setText(String(runScore));
    this.kingBar.updateKing(state.levelId === '5' ? state.units.find(unit => unit.kind === 'mouseKing') : undefined);
  }

  override destroy(fromScene?: boolean): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.unsubscribeLanguage();
    this.scene.events.off(Phaser.Scenes.Events.SHUTDOWN, this.handleSceneEnd);
    this.scene.events.off(Phaser.Scenes.Events.DESTROY, this.handleSceneEnd);
    super.destroy(fromScene);
  }

  private refreshLanguage(): void {
    if (this.destroyed) return;
    const keys = ['hud.hearts', 'hud.snow', 'hud.level', 'hud.turn', 'hud.score'] as const;
    keys.forEach((key, index) => this.labels[index].setText(t(key)));
    this.kingBar.refreshLanguage();
  }
}
