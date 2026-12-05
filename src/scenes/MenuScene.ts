import Phaser from 'phaser';
import { audioManager } from '../audio/AudioManager';
import { MUSIC_KEYS } from '../audio/keys';
import { startRun } from '../game/RunState';
import { getLanguage, setLanguage, subscribeLanguage, t, type Language, type TranslationKey } from '../i18n/i18n';
import { Button } from '../ui/Button';
import { button, colors, layout, modal, panel, spacing, typography } from '../ui/theme';

export class MenuScene extends Phaser.Scene {
  constructor() {
    super({ key: 'MenuScene' });
  }

  create(): void {
    audioManager.attachSoundManager(this.sound);
    audioManager.playMusic(MUSIC_KEYS.menu);
    const { centerX, centerY, width, height } = layout;
    this.cameras.main.setBackgroundColor(colors.background);

    const title = this.add.text(centerX, 110, '', {
      fontFamily: typography.fontFamily,
      fontSize: `${typography.sizes.title}px`,
      color: typography.color,
      align: 'center',
    }).setOrigin(0.5);

    let starting = false;
    const play = new Button(this, {
      x: centerX, y: 235, text: '', onClick: () => {
        if (starting) return;
        starting = true;
        this.scene.start('GameScene', { run: startRun() });
      },
    });
    const rules = new Button(this, {
      x: centerX, y: 315, text: '', onClick: () => setModalVisible(true),
    });
    const sound = new Button(this, {
      x: centerX, y: 395, text: '', onClick: () => {
        audioManager.toggleMute();
        refreshTexts();
      },
    });

    const languageLabel = this.add.text(centerX, 480, '', {
      fontFamily: typography.bodyFontFamily,
      fontSize: `${typography.sizes.body}px`,
      color: typography.color,
    }).setOrigin(0.5);
    const languageHighlight = this.add.graphics();
    const languages: Language[] = ['kz', 'ru', 'en'];
    const languageButtons = languages.map((language, index) => new Button(this, {
      x: centerX + (index - 1) * 130,
      y: 535,
      width: 110,
      height: 56,
      text: language.toUpperCase(),
      onClick: () => setLanguage(language),
    }));
    const menuButtons = [play, rules, sound, ...languageButtons];

    const backdrop = this.add.rectangle(centerX, centerY, width, height, modal.backdrop, modal.backdropAlpha);
    const frame = this.add.graphics();
    frame.fillStyle(panel.fill, 1);
    frame.lineStyle(panel.borderWidth, panel.border, 1);
    frame.fillRoundedRect(centerX - modal.width / 2, centerY - modal.maxHeight / 2, modal.width, modal.maxHeight, panel.radius);
    frame.strokeRoundedRect(centerX - modal.width / 2, centerY - modal.maxHeight / 2, modal.width, modal.maxHeight, panel.radius);
    const rulesTitle = this.add.text(centerX, 120, '', {
      fontFamily: typography.fontFamily,
      fontSize: `${typography.sizes.heading}px`,
      color: typography.color,
    }).setOrigin(0.5);
    const ruleKeys: TranslationKey[] = ['ruleGoal', 'ruleTurn', 'ruleSnow', 'ruleIce', 'ruleHeat'];
    const ruleTexts = ruleKeys.map((key, index) => this.add.text(centerX - modal.width / 2 + modal.padding, 175 + index * 72, t(key), {
      fontFamily: typography.bodyFontFamily,
      fontSize: '20px',
      color: typography.color,
      wordWrap: { width: modal.width - modal.padding * 2 },
    }));
    const close = new Button(this, {
      x: centerX, y: 610, text: '', onClick: () => setModalVisible(false),
    });
    const modalObjects = [backdrop, frame, rulesTitle, ...ruleTexts, close];

    function setModalVisible(visible: boolean): void {
      for (const item of menuButtons) item.setEnabled(!visible);
      for (const item of modalObjects) item.setVisible(visible);
      close.setEnabled(visible);
    }

    const refreshTexts = (): void => {
      title.setText(t('gameTitle')).setScale(1);
      title.setScale(Math.min(1, layout.contentWidth / title.width));
      play.setText(t('play'));
      rules.setText(t('howToPlay'));
      sound.setText(t(audioManager.isMuted() ? 'soundOff' : 'soundOn'));
      languageLabel.setText(t('language'));
      rulesTitle.setText(t('rulesTitle'));
      ruleTexts.forEach((text, index) => text.setText(t(ruleKeys[index])));
      close.setText(t('close'));
      const active = languageButtons[languages.indexOf(getLanguage())];
      languageHighlight.clear();
      languageHighlight.lineStyle(button.borderWidth * 2, colors.ice, 1);
      languageHighlight.strokeRoundedRect(active.x - active.width / 2 - spacing.xs, active.y - active.height / 2 - spacing.xs, active.width + spacing.sm, active.height + spacing.sm, button.radius);
    };

    setModalVisible(false);
    refreshTexts();
    const unsubscribe = subscribeLanguage(refreshTexts);
    this.sound.on(Phaser.Sound.Events.GLOBAL_MUTE, refreshTexts);
    const cleanup = (): void => {
      this.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanup);
      this.events.off(Phaser.Scenes.Events.DESTROY, cleanup);
      unsubscribe();
      this.sound.off(Phaser.Sound.Events.GLOBAL_MUTE, refreshTexts);
      for (const item of [...menuButtons, close]) item.destroy();
    };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
    this.events.once(Phaser.Scenes.Events.DESTROY, cleanup);
  }
}
