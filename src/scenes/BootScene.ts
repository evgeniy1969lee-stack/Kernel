import Phaser from 'phaser';
import { preloadAudio } from '../audio/keys';
import { t } from '../i18n/i18n';
import { TEXTURE_KEYS, TEXTURE_PATHS } from '../ui/sprites/animationKeys';

export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'BootScene' });
  }

  preload(): void {
    preloadAudio(this);
    for (const [key, path] of Object.entries(TEXTURE_PATHS)) {
      this.load.image(key, path);
    }
  }

  async create(): Promise<void> {
    this.createProceduralParticleTextures();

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

  private createProceduralParticleTextures(): void {
    if (!this.textures.exists(TEXTURE_KEYS.particleSnow)) {
      const g = this.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0xffffff, 0.35);
      g.fillCircle(8, 8, 8);
      g.fillStyle(0xffffff, 0.95);
      g.fillCircle(8, 8, 4.5);
      g.generateTexture(TEXTURE_KEYS.particleSnow, 16, 16);
      g.destroy();
    }

    if (!this.textures.exists(TEXTURE_KEYS.particleSpark)) {
      const g = this.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0xffc966, 0.45);
      g.fillCircle(6, 6, 6);
      g.fillStyle(0xfff6d1, 1);
      g.fillCircle(6, 6, 3);
      g.generateTexture(TEXTURE_KEYS.particleSpark, 12, 12);
      g.destroy();
    }
  }
}
