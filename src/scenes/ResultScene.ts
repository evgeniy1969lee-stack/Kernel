import Phaser from 'phaser';
import { subscribeLanguage, t } from '../i18n/i18n';
import { Button } from '../ui/Button';
import { colors, layout, modal, panel, typography } from '../ui/theme';

export interface ResultSceneData {
  status: 'won' | 'lost';
  score: number;
  record?: number;
}

function isResultSceneData(data: unknown): data is ResultSceneData {
  if (typeof data !== 'object' || data === null) return false;
  const result = data as Record<string, unknown>;
  return (result.status === 'won' || result.status === 'lost')
    && typeof result.score === 'number' && Number.isFinite(result.score)
    && (result.record === undefined || (typeof result.record === 'number' && Number.isFinite(result.record)));
}

export class ResultScene extends Phaser.Scene {
  constructor() {
    super({ key: 'ResultScene' });
  }

  create(data: unknown): void {
    this.sys.settings.data = {};
    if (!isResultSceneData(data)) {
      this.scene.start('MenuScene');
      return;
    }

    const { centerX, centerY } = layout;
    this.cameras.main.setBackgroundColor(colors.background);
    const frame = this.add.graphics();
    frame.fillStyle(panel.fill, 1);
    frame.lineStyle(panel.borderWidth, panel.border, 1);
    frame.fillRoundedRect(centerX - modal.width / 2, centerY - modal.maxHeight / 2, modal.width, modal.maxHeight, panel.radius);
    frame.strokeRoundedRect(centerX - modal.width / 2, centerY - modal.maxHeight / 2, modal.width, modal.maxHeight, panel.radius);

    const title = this.add.text(centerX, 155, '', {
      fontFamily: typography.fontFamily,
      fontSize: `${typography.sizes.title}px`,
      color: typography.color,
    }).setOrigin(0.5);
    const score = this.add.text(centerX, 265, '', {
      fontFamily: typography.bodyFontFamily,
      fontSize: `${typography.sizes.heading}px`,
      color: typography.color,
    }).setOrigin(0.5);
    const record = data.record === undefined ? undefined : this.add.text(centerX, 330, '', {
      fontFamily: typography.bodyFontFamily,
      fontSize: `${typography.sizes.body}px`,
      color: typography.mutedColor,
    }).setOrigin(0.5);

    // Temporary route until C5 exposes the new-run API.
    const replay = new Button(this, {
      x: centerX, y: 445, text: '', onClick: () => this.scene.start('IntroScene'),
    });
    const menu = new Button(this, {
      x: centerX, y: 525, text: '', onClick: () => this.scene.start('MenuScene'),
    });

    const refreshTexts = (): void => {
      title.setText(t(data.status === 'won' ? 'victory' : 'defeat'));
      score.setText(`${t('score')}: ${data.score}`);
      if (record) record.setText(`${t('record')}: ${data.record}`);
      replay.setText(t('playAgain'));
      menu.setText(t('mainMenu'));
    };
    refreshTexts();
    const unsubscribe = subscribeLanguage(refreshTexts);
    const cleanup = (): void => {
      this.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanup);
      this.events.off(Phaser.Scenes.Events.DESTROY, cleanup);
      unsubscribe();
      replay.destroy();
      menu.destroy();
    };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
    this.events.once(Phaser.Scenes.Events.DESTROY, cleanup);
  }
}
