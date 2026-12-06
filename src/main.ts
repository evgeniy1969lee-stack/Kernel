import Phaser from 'phaser';
import { USE_RESIZE_SCALE } from './ui/viewport';
import { audioManager } from './audio/AudioManager';
import { BootScene } from './scenes/BootScene';
import { MenuScene } from './scenes/MenuScene';
import { IntroScene } from './scenes/IntroScene';
import { GameScene } from './scenes/GameScene';
import { ResultScene } from './scenes/ResultScene';

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'app',
  width: 1280,
  height: 720,
  backgroundColor: '#132238',
  scale: {
    mode: USE_RESIZE_SCALE ? Phaser.Scale.RESIZE : Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [BootScene, MenuScene, IntroScene, GameScene, ResultScene],
};

new Phaser.Game(config);

// Браузер держит AudioContext в suspended до первого жеста: возобновляем на pointerdown/keydown (один раз).
audioManager.unlockOnGesture(window);
