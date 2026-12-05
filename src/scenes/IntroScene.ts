import Phaser from 'phaser';
import { t } from '../i18n/i18n';

export class IntroScene extends Phaser.Scene {
  constructor() {
    super({ key: 'IntroScene' });
  }

  create(): void {
    this.add
      .text(640, 360, t('intro'), {
        fontSize: '48px',
        color: '#ffffff',
        fontFamily: 'sans-serif',
      })
      .setOrigin(0.5);
  }
}
