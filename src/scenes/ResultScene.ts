import Phaser from 'phaser';

export class ResultScene extends Phaser.Scene {
  constructor() {
    super({ key: 'ResultScene' });
  }

  create(): void {
    this.add
      .text(640, 360, 'Результат', {
        fontSize: '48px',
        color: '#ffffff',
        fontFamily: 'sans-serif',
      })
      .setOrigin(0.5);
  }
}
