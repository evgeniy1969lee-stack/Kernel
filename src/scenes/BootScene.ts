import Phaser from 'phaser';
import { preloadAudio } from '../audio/keys';
import { t } from '../i18n/i18n';

export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'BootScene' });
  }

  preload(): void {
    preloadAudio(this);
  }

  async create(): Promise<void> {
    this.add
      .text(640, 360, t('loading'), {
        fontSize: '48px',
        color: '#ffffff',
        fontFamily: 'sans-serif',
      })
      .setOrigin(0.5);

    try {
      const base = (import.meta as ImportMeta & { env: { BASE_URL: string } }).env.BASE_URL;
      const font = new FontFace('Kernel Noto Serif', `url("${base}fonts/NotoSerif-Regular.ttf")`);
      const loaded = await Promise.race([
        font.load(),
        new Promise<null>(resolve => window.setTimeout(() => resolve(null), 3000)),
      ]);
      if (loaded) document.fonts.add(loaded);
    } catch {
      // System fonts remain available if loading fails.
    }
    if (this.sys.isActive()) this.scene.start('MenuScene');
  }
}
