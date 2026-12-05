import Phaser from 'phaser';
import balance from '../data/balance.json';
import levelsData from '../data/levels.json';
import type { GameState } from '../game/types';
import { getLanguage, setLanguage, subscribeLanguage, t, type Language } from '../i18n/i18n';
import { KingBar } from './KingBar';
import { typography } from './theme';

const TOTAL_LEVELS = levelsData.length;

/**
 * Верхний HUD в стиле Концепта 1 + Референса 2:
 * - слева: Здоровье (сердца) + Снег (ведёрко и полоса);
 * - по центру: плашка названия или полоса Мышиного Короля на уровне 5;
 * - справа: Уровень (Волна X/5), Ход, Очки и переключатель KZ | RU | EN.
 */
export class HUD extends Phaser.GameObjects.Container {
  private readonly leftPanel: Phaser.GameObjects.Graphics;
  private readonly centerPanel: Phaser.GameObjects.Graphics;
  private readonly rightPanel: Phaser.GameObjects.Graphics;
  private readonly heartsLabel: Phaser.GameObjects.Text;
  private readonly heartsIcons: Phaser.GameObjects.Text;
  private readonly snowLabel: Phaser.GameObjects.Text;
  private readonly snowValue: Phaser.GameObjects.Text;
  private readonly snowBar: Phaser.GameObjects.Graphics;
  private readonly titleText: Phaser.GameObjects.Text;
  private readonly turnBadge: Phaser.GameObjects.Text;
  private readonly levelLabel: Phaser.GameObjects.Text;
  private readonly levelValue: Phaser.GameObjects.Text;
  private readonly scoreLabel: Phaser.GameObjects.Text;
  private readonly scoreValue: Phaser.GameObjects.Text;
  private readonly langItems: Array<{ lang: Language; text: Phaser.GameObjects.Text }> = [];
  private readonly kingBar: KingBar;
  private readonly unsubscribeLanguage: () => void;
  private lastState: GameState | null = null;
  private lastRunScore = 0;
  private destroyed = false;
  private readonly handleSceneEnd = (): void => {
    this.destroy();
  };

  constructor(scene: Phaser.Scene) {
    super(scene, 0, 0);
    const smallStyle = {
      fontFamily: typography.bodyFontFamily,
      fontSize: '15px',
      fontStyle: 'bold',
      color: '#f4e8d0',
    };

    // 1. Левая плашка: Здоровье (сердца) + Снег (ведёрко и голубая полоса)
    this.leftPanel = scene.add.graphics();
    this.drawLeftFrame();

    this.heartsLabel = scene.add.text(64, 18, '', smallStyle);
    this.heartsIcons = scene.add.text(64, 36, '', {
      fontFamily: 'Arial, sans-serif',
      fontSize: '21px',
      color: '#ff5c6c',
      stroke: '#2c0d14',
      strokeThickness: 3,
    });

    this.snowLabel = scene.add.text(224, 18, '', smallStyle);
    this.snowValue = scene.add
      .text(370, 18, '', {
        fontFamily: typography.bodyFontFamily,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#bae6fd',
      })
      .setOrigin(1, 0);
    this.snowBar = scene.add.graphics();

    // 2. Центральная плашка названия + «Ход N» (скрывается, когда виден KingBar на 5 уровне)
    this.centerPanel = scene.add.graphics();
    this.centerPanel.fillStyle(0x16263b, 0.92).fillRoundedRect(435, 14, 410, 44, 18);
    this.centerPanel.lineStyle(2, 0x8ecae6, 0.9).strokeRoundedRect(435, 14, 410, 44, 18);
    this.centerPanel.fillStyle(0x16263b, 0.9).fillRoundedRect(575, 58, 130, 26, 10);
    this.centerPanel.lineStyle(1.5, 0x8ecae6, 0.75).strokeRoundedRect(575, 58, 130, 26, 10);

    this.titleText = scene.add
      .text(640, 36, '', {
        fontFamily: typography.fontFamily,
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#f8f0dc',
      })
      .setOrigin(0.5);
    this.turnBadge = scene.add
      .text(640, 71, '', {
        fontFamily: typography.bodyFontFamily,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#d8eefc',
      })
      .setOrigin(0.5);

    this.kingBar = new KingBar(scene);

    // 3. Правая плашка: Уровень / Волна, Очки и переключатель KZ | RU | EN
    this.rightPanel = scene.add.graphics();
    this.rightPanel.fillStyle(0x2c1d18, 0.92).fillRoundedRect(880, 14, 240, 66, 14);
    this.rightPanel.lineStyle(2, 0xd9a84e, 1).strokeRoundedRect(880, 14, 240, 66, 14);

    // Плашка языков KZ | RU | EN (как на Концепте 1!)
    this.rightPanel.fillStyle(0x16263b, 0.92).fillRoundedRect(1132, 14, 128, 42, 16);
    this.rightPanel.lineStyle(2, 0x8ecae6, 0.9).strokeRoundedRect(1132, 14, 128, 42, 16);

    this.levelLabel = scene.add.text(940, 20, '', { ...smallStyle, fontSize: '14px', color: '#e6d3b3' }).setOrigin(0.5, 0);
    this.levelValue = scene.add
      .text(940, 42, '', {
        fontFamily: typography.bodyFontFamily,
        fontSize: '22px',
        fontStyle: 'bold',
        color: '#fff6e0',
      })
      .setOrigin(0.5, 0);

    this.scoreLabel = scene.add.text(1055, 20, '', { ...smallStyle, fontSize: '14px', color: '#e6d3b3' }).setOrigin(0.5, 0);
    this.scoreValue = scene.add
      .text(1055, 42, '', {
        fontFamily: typography.bodyFontFamily,
        fontSize: '22px',
        fontStyle: 'bold',
        color: '#ffd56b',
      })
      .setOrigin(0.5, 0);

    const langs: Language[] = ['kz', 'ru', 'en'];
    langs.forEach((lang, idx) => {
      const lx = 1154 + idx * 42;
      const txt = scene.add
        .text(lx, 35, lang.toUpperCase(), {
          fontFamily: typography.bodyFontFamily,
          fontSize: '15px',
          fontStyle: 'bold',
          color: '#b8d4e8',
        })
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });
      txt.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, ev: Phaser.Types.Input.EventData) => {
        ev.stopPropagation();
        setLanguage(lang);
      });
      this.langItems.push({ lang, text: txt });
    });

    this.add([
      this.leftPanel,
      this.heartsLabel,
      this.heartsIcons,
      this.snowLabel,
      this.snowValue,
      this.snowBar,
      this.centerPanel,
      this.titleText,
      this.turnBadge,
      this.kingBar,
      this.rightPanel,
      this.levelLabel,
      this.levelValue,
      this.scoreLabel,
      this.scoreValue,
      ...this.langItems.map((i) => i.text),
    ]);

    this.setScrollFactor(0);
    this.setDepth(500);
    scene.add.existing(this);

    this.refreshLanguage();
    this.unsubscribeLanguage = subscribeLanguage(() => this.refreshLanguage());
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.handleSceneEnd);
    scene.events.once(Phaser.Scenes.Events.DESTROY, this.handleSceneEnd);
  }

  private drawLeftFrame(): void {
    this.leftPanel.clear();
    // Подложка здоровья + снега
    this.leftPanel.fillStyle(0x2c1d18, 0.92).fillRoundedRect(18, 14, 370, 66, 14);
    this.leftPanel.lineStyle(2, 0xd9a84e, 1).strokeRoundedRect(18, 14, 370, 66, 14);

    // Иконка рубинового сердца слева
    this.leftPanel.fillStyle(0x4b1822, 1).fillCircle(40, 46, 17);
    this.leftPanel.lineStyle(2, 0xd9a84e, 1).strokeCircle(40, 46, 17);
    this.leftPanel.fillStyle(0xef4444, 1);
    this.leftPanel.fillCircle(35, 43, 5.5);
    this.leftPanel.fillCircle(45, 43, 5.5);
    this.leftPanel.fillTriangle(30, 45, 50, 45, 40, 56);

    // Иконка снежного ведёрка (по референсу 2)
    this.leftPanel.fillStyle(0x16324f, 1).fillCircle(200, 46, 17);
    this.leftPanel.lineStyle(2, 0x8ecae6, 1).strokeCircle(200, 46, 17);
    this.leftPanel.fillStyle(0x7cc8e8, 1).fillRoundedRect(191, 41, 18, 14, 3);
    this.leftPanel.fillStyle(0xffffff, 1).fillEllipse(200, 41, 20, 8);
    this.leftPanel.lineStyle(1.5, 0xe0f2fe, 1).strokeEllipse(200, 41, 20, 8);
  }

  update(state: GameState, runScore: number): void {
    if (this.destroyed) return;
    this.lastState = state;
    this.lastRunScore = runScore;

    const filled = Number.isFinite(state.hearts)
      ? Math.max(0, Math.min(balance.hearts, Math.floor(state.hearts)))
      : 0;
    this.heartsIcons.setText('♥'.repeat(filled) + '♡'.repeat(balance.hearts - filled));

    this.snowValue.setText(`${state.snow}/${balance.snow.max}`);
    const ratio =
      Number.isFinite(state.snow) && balance.snow.max > 0
        ? Math.max(0, Math.min(1, state.snow / balance.snow.max))
        : 0;

    this.snowBar.clear();
    this.snowBar.fillStyle(0x1a1310, 1).fillRoundedRect(224, 42, 146, 16, 6);
    if (ratio > 0) {
      this.snowBar.fillStyle(0x38bdf8, 1).fillRoundedRect(226, 44, 142 * ratio, 12, 4);
      this.snowBar.fillStyle(0xbae6fd, 0.55).fillRoundedRect(228, 45, 138 * ratio, 4, 2);
    }
    this.snowBar.lineStyle(1.5, 0xd9a84e, 0.9).strokeRoundedRect(224, 42, 146, 16, 6);

    this.levelValue.setText(`${state.levelId}/${TOTAL_LEVELS}`);
    this.scoreValue.setText(String(runScore));
    this.turnBadge.setText(`${t('hud.turn')} ${state.turn}`);

    const king = state.levelId === '5' ? state.units.find((u) => u.kind === 'mouseKing') : undefined;
    const showKing = king !== undefined;
    this.kingBar.updateKing(king);
    this.centerPanel.setVisible(!showKing);
    this.titleText.setVisible(!showKing);
    this.turnBadge.setPosition(640, showKing ? 94 : 71);
  }

  override destroy(fromScene?: boolean): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.unsubscribeLanguage();
    this.scene.events.off(Phaser.Scenes.Events.SHUTDOWN, this.handleSceneEnd);
    this.scene.events.off(Phaser.Scenes.Events.DESTROY, this.handleSceneEnd);
    super.destroy(fromScene);
  }

  private refreshLanguage(): void {
    if (this.destroyed) return;
    this.heartsLabel.setText(t('hud.hearts'));
    this.snowLabel.setText(t('hud.snow'));
    this.levelLabel.setText(t('hud.level'));
    this.scoreLabel.setText(t('hud.score'));
    this.titleText.setText(t('gameTitle')).setScale(1);
    if (this.titleText.width > 380) {
      this.titleText.setScale(380 / this.titleText.width);
    }
    if (this.lastState) {
      this.turnBadge.setText(`${t('hud.turn')} ${this.lastState.turn}`);
    }
    const active = getLanguage();
    for (const item of this.langItems) {
      const isCurrent = item.lang === active;
      item.text.setColor(isCurrent ? '#ffffff' : '#85a6c2');
      item.text.setScale(isCurrent ? 1.12 : 1);
    }
    this.kingBar.refreshLanguage();
  }
}
