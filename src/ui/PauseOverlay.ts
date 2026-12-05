import Phaser from 'phaser';
import { audioManager } from '../audio/AudioManager';
import { subscribeLanguage, t } from '../i18n/i18n';
import { Button } from './Button';
import { layout, modal, panel, typography } from './theme';

export interface PauseOverlayConfig {
  onResume: () => void;
  onMenu: () => void;
}

export class PauseOverlay {
  private readonly backdrop: Phaser.GameObjects.Rectangle;
  private readonly frame: Phaser.GameObjects.Graphics;
  private readonly title: Phaser.GameObjects.Text;
  private readonly resume: Button;
  private readonly menu: Button;
  private readonly sound: Button;
  private readonly unsubscribe: () => void;
  private opened = false;
  private destroyed = false;
  private muted: boolean;

  constructor(private readonly scene: Phaser.Scene, config: PauseOverlayConfig) {
    const { centerX, centerY, width, height } = layout;
    this.muted = audioManager.isMuted();
    this.backdrop = scene.add.rectangle(centerX, centerY, width, height, modal.backdrop, modal.backdropAlpha)
      .setDepth(Number.MAX_SAFE_INTEGER - 1)
      .setInteractive();
    this.frame = scene.add.graphics().setDepth(Number.MAX_SAFE_INTEGER);
    this.frame.fillStyle(panel.fill, 1);
    this.frame.lineStyle(panel.borderWidth, panel.border, 1);
    this.frame.fillRoundedRect(centerX - modal.width / 2, centerY - modal.maxHeight / 2, modal.width, modal.maxHeight, panel.radius);
    this.frame.strokeRoundedRect(centerX - modal.width / 2, centerY - modal.maxHeight / 2, modal.width, modal.maxHeight, panel.radius);
    this.title = scene.add.text(centerX, 155, '', {
      fontFamily: typography.fontFamily,
      fontSize: `${typography.sizes.title}px`,
      color: typography.color,
    }).setOrigin(0.5).setDepth(Number.MAX_SAFE_INTEGER);

    this.resume = new Button(scene, {
      x: centerX, y: 275, text: '', onClick: () => {
        this.close();
        config.onResume();
      },
    }).setDepth(Number.MAX_SAFE_INTEGER);
    this.sound = new Button(scene, {
      x: centerX, y: 365, text: '', onClick: () => {
        this.muted = audioManager.toggleMute();
        this.refreshTexts();
      },
    }).setDepth(Number.MAX_SAFE_INTEGER);
    this.menu = new Button(scene, {
      x: centerX, y: 455, text: '', onClick: () => {
        this.close();
        config.onMenu();
      },
    }).setDepth(Number.MAX_SAFE_INTEGER);

    for (const item of [this.backdrop, this.frame, this.title, this.resume, this.sound, this.menu]) {
      item.setScrollFactor(0);
    }

    for (const item of [this.backdrop, this.resume, this.sound, this.menu]) {
      item.on('pointerdown', this.stopPointer);
      item.on('pointerup', this.stopPointer);
      item.on('pointermove', this.stopPointer);
    }
    this.unsubscribe = subscribeLanguage(() => this.refreshTexts());
    scene.sound.on(Phaser.Sound.Events.GLOBAL_MUTE, this.handleMute, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
    scene.events.once(Phaser.Scenes.Events.DESTROY, this.destroy, this);
    this.setVisible(false);
    this.refreshTexts();
  }

  open(): void {
    if (this.destroyed || this.opened) return;
    this.opened = true;
    this.muted = audioManager.isMuted();
    this.refreshTexts();
    this.setVisible(true);
  }

  close(): void {
    if (this.destroyed || !this.opened) return;
    this.opened = false;
    this.setVisible(false);
  }

  isOpen(): boolean {
    return this.opened;
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.opened = false;
    this.unsubscribe();
    this.scene.sound.off(Phaser.Sound.Events.GLOBAL_MUTE, this.handleMute, this);
    this.scene.events.off(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
    this.scene.events.off(Phaser.Scenes.Events.DESTROY, this.destroy, this);
    for (const item of [this.backdrop, this.frame, this.title, this.resume, this.sound, this.menu]) {
      if (item.scene) item.destroy();
    }
  }

  private setVisible(visible: boolean): void {
    this.backdrop.setVisible(visible);
    if (visible) this.backdrop.setInteractive();
    else this.backdrop.disableInteractive();
    this.frame.setVisible(visible);
    this.title.setVisible(visible);
    for (const item of [this.resume, this.sound, this.menu]) {
      item.setVisible(visible);
      item.setEnabled(visible);
    }
  }

  private refreshTexts(): void {
    this.title.setText(t('pause'));
    this.resume.setText(t('resume'));
    this.menu.setText(t('mainMenu'));
    this.sound.setText(t(this.muted ? 'soundOff' : 'soundOn'));
  }

  private handleMute(_manager: Phaser.Sound.BaseSoundManager, muted: boolean): void {
    this.muted = muted;
    this.refreshTexts();
  }

  private stopPointer(_pointer: Phaser.Input.Pointer, _x: number, _y: number, event: Phaser.Types.Input.EventData): void {
    event.stopPropagation();
  }
}
