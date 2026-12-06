import Phaser from 'phaser';
import { minTextSize } from '../ui/layout';
import { audioManager } from '../audio/AudioManager';
import { MUSIC_KEYS } from '../audio/keys';
import { startRun } from '../game/RunState';
import { getLanguage, setLanguage, subscribeLanguage, t, type Language, type TranslationKey } from '../i18n/i18n';
import { Button } from '../ui/Button';
import { PROLOGUE } from '../ui/storyFlow';
import {
  drawBowAndBells,
  drawIcicles,
  drawLaurel,
  drawMiniCrown,
  drawSnowCap,
} from '../ui/ornateChrome';
import { SnowEffects } from '../ui/SnowEffects';
import { TEXTURE_KEYS } from '../ui/sprites/animationKeys';
import { button, colors, layout, modal, panel, spacing, typography } from '../ui/theme';
import { playSnowFadeIn, transitionWithSnow } from '../ui/transitions';

export class MenuScene extends Phaser.Scene {
  constructor() {
    super({ key: 'MenuScene' });
  }

  create(): void {
    audioManager.attachSoundManager(this.sound);
    audioManager.playMusic(MUSIC_KEYS.menu);
    const { centerX, centerY, width, height } = layout;
    this.cameras.main.setBackgroundColor(colors.background);

    // Иллюстрация титульного экрана с медленным кинематографическим наездом
    const bgLayer = this.add.container(0, 0);
    if (this.textures.exists(TEXTURE_KEYS.menuBg)) {
      const bg = this.add.image(centerX, centerY, TEXTURE_KEYS.menuBg).setDisplaySize(width, height);
      const vignette = this.add.rectangle(centerX, centerY, width, height, 0x0b1526, 0.24);
      bgLayer.add([bg, vignette]);
      this.tweens.add({
        targets: bg,
        scaleX: bg.scaleX * 1.055,
        scaleY: bg.scaleY * 1.055,
        duration: 7200,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }

    // Падающий мягкий снег на титульном экране
    const snowFx = new SnowEffects(this, true);

    // Королевская резная плашка заголовка с короной, снежными шапками, сосульками и лаврами
    const titleBanner = this.add.graphics();
    titleBanner.fillStyle(0x0d0705, 0.52).fillRoundedRect(centerX - 446, 54, 892, 98, 22);
    titleBanner.fillStyle(0x3a1419, 0.92).fillRoundedRect(centerX - 442, 48, 884, 96, 20);
    titleBanner.fillStyle(0x521c24, 0.72).fillRoundedRect(centerX - 436, 52, 872, 36, 14);
    titleBanner.lineStyle(3, 0xdfa94b, 1).strokeRoundedRect(centerX - 442, 48, 884, 96, 20);
    titleBanner.lineStyle(1.4, 0xfff0be, 0.55).strokeRoundedRect(centerX - 435, 55, 870, 82, 15);
    drawSnowCap(titleBanner, centerX - 418, 45, 220, 8);
    drawSnowCap(titleBanner, centerX + 198, 45, 220, 8);
    drawIcicles(titleBanner, [
      { x: centerX - 380, y: 144, len: 16, width: 6 },
      { x: centerX - 365, y: 144, len: 11, width: 5 },
      { x: centerX + 360, y: 144, len: 15, width: 6 },
      { x: centerX + 376, y: 144, len: 10, width: 5 },
    ]);
    drawLaurel(titleBanner, centerX - 416, 96, -1);
    drawLaurel(titleBanner, centerX + 416, 96, 1);
    drawMiniCrown(titleBanner, centerX, 46, 1.1);
    drawBowAndBells(titleBanner, centerX, 145);

    const title = this.add
      .text(centerX, 96, '', {
        fontFamily: typography.fontFamily,
        fontSize: `${typography.sizes.title}px`,
        color: '#fff4d4',
        stroke: '#1b110c',
        strokeThickness: 6,
        align: 'center',
      })
      .setOrigin(0.5);

    let starting = false;
    const play = new Button(this, {
      x: centerX,
      y: 235,
      text: '',
      onClick: () => {
        if (starting) return;
        starting = true;
        transitionWithSnow(this, () => {
          const run = startRun();
          this.scene.start('IntroScene', { keys: PROLOGUE, destination: { scene: 'GameScene', run } });
        });
      },
    });

    // Пульсирующая кнопка «Играть» (по задаче этапа 2)
    const playPulse = this.tweens.add({
      targets: play,
      scale: { from: 1, to: 1.05 },
      duration: 850,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    const rules = new Button(this, {
      x: centerX,
      y: 320,
      text: '',
      onClick: () => setModalVisible(true),
    });
    const sound = new Button(this, {
      x: centerX,
      y: 400,
      text: '',
      onClick: () => {
        audioManager.toggleMute();
        refreshTexts();
      },
    });

    const languageLabel = this.add
      .text(centerX, 482, '', {
        fontFamily: typography.bodyFontFamily,
        fontSize: `${typography.sizes.body}px`,
        color: '#f8ebd2',
        stroke: '#16110e',
        strokeThickness: 4,
      })
      .setOrigin(0.5);
    const languageHighlight = this.add.graphics();
    const languages: Language[] = ['kz', 'ru', 'en'];
    const languageButtons = languages.map(
      (language, index) =>
        new Button(this, {
          x: centerX + (index - 1) * 124,
          y: 538,
          width: 106,
          height: 52,
          text: language.toUpperCase(),
          onClick: () => setLanguage(language),
        }),
    );
    const menuButtons = [play, rules, sound, ...languageButtons];
    const rulesWidth = 1120;
    const columnWidth = (rulesWidth - modal.padding * 3) / 2;

    const backdrop = this.add
      .rectangle(centerX, centerY, width, height, modal.backdrop, modal.backdropAlpha)
      .setDepth(600);
    const frame = this.add.graphics().setDepth(601);
    frame.fillStyle(panel.fill, 0.97);
    frame.lineStyle(panel.borderWidth, panel.border, 1);
    frame.fillRoundedRect(
      centerX - rulesWidth / 2,
      centerY - modal.maxHeight / 2,
      rulesWidth,
      modal.maxHeight,
      panel.radius,
    );
    frame.strokeRoundedRect(
      centerX - rulesWidth / 2,
      centerY - modal.maxHeight / 2,
      rulesWidth,
      modal.maxHeight,
      panel.radius,
    );
    const rulesTitle = this.add
      .text(centerX, 120, '', {
        fontFamily: typography.fontFamily,
        fontSize: `${typography.sizes.heading}px`,
        color: typography.color,
      })
      .setOrigin(0.5)
      .setDepth(602);
    const ruleKeys: TranslationKey[] = ['ruleGoal', 'ruleTurn', 'ruleSnow', 'ruleIce', 'ruleHeat'];
    const ruleTexts = ruleKeys.map((key, index) =>
      this.add
        .text(centerX - rulesWidth / 2 + modal.padding, 175 + index * 72, t(key), {
          fontFamily: typography.bodyFontFamily,
          fontSize: `${minTextSize(20)}px`,
          color: typography.color,
          wordWrap: { width: columnWidth },
        })
        .setDepth(602),
    );
    const controlKeys: TranslationKey[] = ['controls.title', 'controls.cursor', 'controls.action', 'controls.confirm', 'controls.endTurn', 'controls.pause', 'controls.swipe', 'controls.tap'];
    const controlTexts = controlKeys.map((key, index) => this.add.text(centerX + modal.padding / 2, 175, t(key), {
      fontFamily: typography.bodyFontFamily,
      fontSize: index === 0 ? '24px' : '20px',
      color: typography.color,
      wordWrap: { width: columnWidth },
    }).setDepth(602));
    const close = new Button(this, {
      x: centerX,
      y: 610,
      text: '',
      onClick: () => setModalVisible(false),
    }).setDepth(603);
    const modalObjects = [backdrop, frame, rulesTitle, ...ruleTexts, ...controlTexts, close];

    function setModalVisible(visible: boolean): void {
      for (const item of menuButtons) item.setEnabled(!visible);
      for (const item of modalObjects) item.setVisible(visible);
      close.setEnabled(visible);
    }

    const refreshTexts = (): void => {
      title.setText(t('gameTitle')).setScale(1);
      title.setScale(Math.min(1, 820 / Math.max(1, title.width)));
      play.setText(t('play'));
      rules.setText(t('howToPlay'));
      sound.setText(t(audioManager.isMuted() ? 'soundOff' : 'soundOn'));
      languageLabel.setText(t('language'));
      rulesTitle.setText(t('rulesTitle'));
      let ruleY = 175;
      ruleTexts.forEach((text, index) => {
        text.setText(t(ruleKeys[index])).setY(ruleY);
        ruleY += text.height + 16;
      });
      let controlY = 175;
      controlTexts.forEach((text, index) => {
        text.setText(t(controlKeys[index])).setY(controlY);
        controlY += text.height + (index === 0 || index === 5 ? 14 : 7);
      });
      close.setText(t('close'));
      const active = languageButtons[languages.indexOf(getLanguage())];
      languageHighlight.clear();
      languageHighlight.fillStyle(0x15253a, 0.9).fillRoundedRect(centerX - 190, 504, 380, 68, 16);
      languageHighlight.lineStyle(2.5, 0xdfa94b, 1).strokeRoundedRect(centerX - 190, 504, 380, 68, 16);
      drawSnowCap(languageHighlight, centerX - 170, 502, 340, 7);
      languageHighlight.lineStyle(button.borderWidth * 2, colors.ice, 1);
      languageHighlight.strokeRoundedRect(
        active.x - active.width / 2 - spacing.xs,
        active.y - active.height / 2 - spacing.xs,
        active.width + spacing.sm,
        active.height + spacing.sm,
        button.radius,
      );
    };

    setModalVisible(false);
    refreshTexts();
    playSnowFadeIn(this);

    const unsubscribe = subscribeLanguage(refreshTexts);
    this.sound.on(Phaser.Sound.Events.GLOBAL_MUTE, refreshTexts);
    const cleanup = (): void => {
      this.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanup);
      this.events.off(Phaser.Scenes.Events.DESTROY, cleanup);
      playPulse.stop();
      snowFx.destroy();
      unsubscribe();
      this.sound.off(Phaser.Sound.Events.GLOBAL_MUTE, refreshTexts);
      for (const item of [...menuButtons, close]) item.destroy();
    };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
    this.events.once(Phaser.Scenes.Events.DESTROY, cleanup);
  }
}
