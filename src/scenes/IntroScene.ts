import Phaser from 'phaser';
import { minTextSize } from '../ui/layout';
import { subscribeLanguage, t } from '../i18n/i18n';
import { storyText } from '../i18n/story';
import { Button } from '../ui/Button';
import { SnowEffects } from '../ui/SnowEffects';
import { StoryFlow, type StoryDestination, type StorySceneData } from '../ui/storyFlow';
import { TEXTURE_KEYS } from '../ui/sprites/animationKeys';
import { colors, layout, panel, typography } from '../ui/theme';
import { playSnowFadeIn, transitionWithSnow } from '../ui/transitions';

export class IntroScene extends Phaser.Scene {
  constructor() { super({ key: 'IntroScene' }); }

  create(data: StorySceneData): void {
    const flow = new StoryFlow(data.keys, data.destination);
    let transitioning = false;
    let lastAdvance = -Infinity;
    const snow = new SnowEffects(this, true);
    this.cameras.main.setBackgroundColor(colors.background);
    if (this.textures.exists(TEXTURE_KEYS.menuBg)) {
      this.add.image(layout.centerX, layout.centerY, TEXTURE_KEYS.menuBg)
        .setDisplaySize(layout.width, layout.height).setAlpha(0.32).setDepth(-1);
    }
    this.add.graphics()
      .fillStyle(panel.fill, 0.96).fillRoundedRect(70, 130, 1140, 450, panel.radius)
      .lineStyle(3, panel.border).strokeRoundedRect(70, 130, 1140, 450, panel.radius);
    const text = this.add.text(640, 290, '', {
      fontFamily: typography.fontFamily, fontSize: `${minTextSize(38)}px`, color: typography.color,
      align: 'center', wordWrap: { width: 1000 },
    }).setOrigin(0.5);
    const hint = this.add.text(640, 535, '', {
      fontFamily: typography.bodyFontFamily, fontSize: `${minTextSize(20)}px`, color: typography.mutedColor,
    }).setOrigin(0.5);
    const button = new Button(this, { x: 640, y: 465, text: '', onClick: () => advance(false) });

    const leave = (destination: StoryDestination): void => {
      if (transitioning) return;
      transitioning = true;
      button.setEnabled(false);
      this.input.keyboard?.off('keydown', onKey);
      transitionWithSnow(this, () => {
        if (destination.scene === 'GameScene') {
          this.scene.start('GameScene', { run: destination.run, inputLock: destination.inputLock });
        } else {
          this.scene.start('ResultScene', destination.result);
        }
      });
    };
    const refresh = (): void => {
      const key = flow.current();
      const translated = key ? storyText(key) : null;
      if (!translated) { const destination = flow.next(); if (destination) leave(destination); else refresh(); return; }
      text.setText(translated);
      button.setText(t('tutorial.next'));
      hint.setText(t('story.skip'));
    };
    const advance = (skip: boolean): void => {
      if (transitioning) return;
      const now = this.time.now;
      if (now - lastAdvance < 220) return;
      lastAdvance = now;
      const destination = skip ? flow.skip() : flow.next();
      if (destination) leave(destination);
      else refresh();
    };
    const onKey = (event: KeyboardEvent): void => {
      if (event.repeat || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(target.tagName))) return;
      if (event.code === 'Escape') advance(true);
      else if (event.code === 'Enter' || event.code === 'NumpadEnter' || event.code === 'Space') {
        if (event.cancelable) event.preventDefault();
        advance(false);
      }
    };
    const unsubscribe = subscribeLanguage(refresh);
    this.input.keyboard?.on('keydown', onKey);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.keyboard?.off('keydown', onKey);
      unsubscribe();
      button.destroy();
      snow.destroy();
    });
    playSnowFadeIn(this);
    refresh();
  }
}
