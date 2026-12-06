import Phaser from 'phaser';
import { minTextSize } from './layout';
import balance from '../data/balance.json';
import levelsData from '../data/levels.json';
import type { GameState } from '../game/types';
import { getLanguage, setLanguage, subscribeLanguage, t, type Language } from '../i18n/i18n';
import { KingBar } from './KingBar';
import {
  drawBowAndBells,
  drawFiligreeTip,
  drawHeartMedallion,
  drawIcicles,
  drawLaurel,
  drawMiniCrown,
  drawSnowCap,
  drawSnowflakeMedallion,
} from './ornateChrome';
import { typography } from './theme';

const TOTAL_LEVELS = levelsData.length;

/**
 * Королевский новогодний верхний HUD по референсу пользователя:
 * - слева: две вытянутые резные полосы («ЗДОРОВЬЕ» с рубиновым сердцем-короной и золотыми сегментами,
 *   «СНЕГ» со снежинкой, снежными шапками, сосульками и ледяной шкалой);
 * - по центру-справа: резной герб «УРОВЕНЬ / ОЧКИ» с золотой короной, лаврами, красным бантом,
 *   колокольчиками и подвесной пергаментной табличкой «✦ ХОД N ✦»;
 * - справа: заснеженный переключатель KZ | RU | EN с активной бордовой плашкой (кнопка Паузы стыкуется рядом).
 */
/** Сердце-иконка: две дуги и остриё, обводка и блик. size — ширина в пикселях. */
export function drawHeart(g: Phaser.GameObjects.Graphics, cx: number, cy: number, size: number, filled: boolean, warn = false): void {
  const r = size * 0.27;
  const draw = (fill: number, alpha: number): void => {
    g.fillStyle(fill, alpha);
    g.fillCircle(cx - r, cy - r * 0.5, r);
    g.fillCircle(cx + r, cy - r * 0.5, r);
    g.fillTriangle(cx - r * 1.95, cy - r * 0.2, cx + r * 1.95, cy - r * 0.2, cx, cy + size * 0.5);
  };
  draw(0x1b0c10, 1);
  if (filled) {
    draw(warn ? 0xff3b4e : 0xe5384f, 1);
    g.fillStyle(0xffd0d6, 0.85).fillCircle(cx - r * 1.1, cy - r * 0.9, r * 0.32);
  } else {
    draw(0x3a1815, 0.95);
  }
}

/** Время уровня: остаток до лимита (M:SS) или прошедшее время. */
export function timeLabel(state: GameState): string {
  const limit = state.rules.timeLimitMs;
  const ms = limit === null ? state.timeMs : Math.max(0, limit - state.timeMs);
  const total = Math.ceil(ms / 1000);
  const mm = Math.floor(total / 60);
  const ss = String(total % 60).padStart(2, '0');
  return `✦ ${t('hud.time').toUpperCase()} ${mm}:${ss} ✦`;
}

export class HUD extends Phaser.GameObjects.Container {
  private readonly barsChrome: Phaser.GameObjects.Graphics;
  private readonly healthSegments: Phaser.GameObjects.Graphics;
  private readonly snowFill: Phaser.GameObjects.Graphics;
  private readonly crestChrome: Phaser.GameObjects.Graphics;
  private readonly turnPlaque: Phaser.GameObjects.Graphics;
  private readonly langChrome: Phaser.GameObjects.Graphics;

  private readonly heartsLabel: Phaser.GameObjects.Text;
  private readonly snowLabel: Phaser.GameObjects.Text;
  private readonly snowValue: Phaser.GameObjects.Text;
  private readonly levelLabel: Phaser.GameObjects.Text;
  private readonly levelValue: Phaser.GameObjects.Text;
  private readonly scoreLabel: Phaser.GameObjects.Text;
  private readonly scoreValue: Phaser.GameObjects.Text;
  private readonly turnText: Phaser.GameObjects.Text;
  private readonly langItems: Array<{ lang: Language; text: Phaser.GameObjects.Text; x: number }> = [];
  private readonly kingBar: KingBar;

  private readonly unsubscribeLanguage: () => void;
  private lastState: GameState | null = null;
  private destroyed = false;
  private readonly handleSceneEnd = (): void => {
    this.destroy();
  };

  constructor(scene: Phaser.Scene) {
    super(scene, 0, 0);

    // 1. Левые полосы: Здоровье + Снег
    this.barsChrome = scene.add.graphics();
    this.healthSegments = scene.add.graphics();
    this.snowFill = scene.add.graphics();
    this.drawBarsChrome();

    this.heartsLabel = scene.add
      .text(156, 31, '', {
        fontFamily: typography.fontFamily,
        fontSize: `${minTextSize(16)}px`,
        fontStyle: 'bold',
        color: '#f8ead0',
        stroke: '#2a0b10',
        strokeThickness: 2,
      })
      .setOrigin(0.5);

    this.snowLabel = scene.add
      .text(134, 71, '', {
        fontFamily: typography.fontFamily,
        fontSize: `${minTextSize(16)}px`,
        fontStyle: 'bold',
        color: '#e8f7ff',
        stroke: '#0d2036',
        strokeThickness: 2,
      })
      .setOrigin(0.5);

    this.snowValue = scene.add
      .text(548, 71, '', {
        fontFamily: typography.bodyFontFamily,
        fontSize: `${minTextSize(18)}px`,
        fontStyle: 'bold',
        color: '#dff6ff',
        stroke: '#0c2138',
        strokeThickness: 3,
      })
      .setOrigin(1, 0.5);

    // 2. Резной герб УРОВЕНЬ / ОЧКИ с короной, лаврами и бантиком (x: 598..914)
    this.crestChrome = scene.add.graphics();
    this.drawCrestChrome();

    this.levelLabel = scene.add
      .text(680, 30, '', {
        fontFamily: typography.fontFamily,
        fontSize: `${minTextSize(16)}px`,
        fontStyle: 'bold',
        color: '#e8d4ad',
      })
      .setOrigin(0.5);

    this.levelValue = scene.add
      .text(680, 54, '', {
        fontFamily: typography.fontFamily,
        fontSize: `${minTextSize(25)}px`,
        fontStyle: 'bold',
        color: '#fff6e2',
        stroke: '#1d100a',
        strokeThickness: 3,
      })
      .setOrigin(0.5);

    this.scoreLabel = scene.add
      .text(832, 30, '', {
        fontFamily: typography.fontFamily,
        fontSize: `${minTextSize(16)}px`,
        fontStyle: 'bold',
        color: '#e8d4ad',
      })
      .setOrigin(0.5);

    this.scoreValue = scene.add
      .text(832, 54, '', {
        fontFamily: typography.fontFamily,
        fontSize: `${minTextSize(25)}px`,
        fontStyle: 'bold',
        color: '#ffd978',
        stroke: '#1d100a',
        strokeThickness: 3,
      })
      .setOrigin(0.5);

    // 3. Подвесная пергаментная табличка «✦ ХОД N ✦»
    this.turnPlaque = scene.add.graphics();
    this.turnText = scene.add
      .text(756, 98, '', {
        fontFamily: typography.fontFamily,
        fontSize: `${minTextSize(21)}px`,
        fontStyle: 'bold',
        color: '#341d11',
      })
      .setOrigin(0.5);
    this.drawTurnPlaque(756, 98, true);

    // Полоса Короля (на уровне 5 занимает место под гербом, а табличка Ход смещается под KZ|RU|EN)
    this.kingBar = new KingBar(scene);

    // 4. Заснеженный переключатель языков KZ | RU | EN (x: 940..1128)
    this.langChrome = scene.add.graphics();
    const langs: Language[] = ['kz', 'ru', 'en'];
    langs.forEach((lang, idx) => {
      const lx = 972 + idx * 62;
      const txt = scene.add
        .text(lx, 50, lang.toUpperCase(), {
          fontFamily: typography.fontFamily,
          fontSize: `${minTextSize(17)}px`,
          fontStyle: 'bold',
          color: '#e6eef7',
        })
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });

      txt.on(
        'pointerdown',
        (_p: Phaser.Input.Pointer, _x: number, _y: number, ev: Phaser.Types.Input.EventData) => {
          ev.stopPropagation();
          setLanguage(lang);
        },
      );
      this.langItems.push({ lang, text: txt, x: lx });
    });

    this.add([
      this.barsChrome,
      this.healthSegments,
      this.snowFill,
      this.heartsLabel,
      this.snowLabel,
      this.snowValue,
      this.crestChrome,
      this.levelLabel,
      this.levelValue,
      this.scoreLabel,
      this.scoreValue,
      this.turnPlaque,
      this.turnText,
      this.kingBar,
      this.langChrome,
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

  private drawBarsChrome(): void {
    const g = this.barsChrome;
    g.clear();

    // --- Полоса ЗДОРОВЬЕ (бордово-золотая с филигранью и шапкой снега) ---
    g.fillStyle(0x4b1118, 0.96).fillRoundedRect(50, 15, 514, 32, 12);
    g.fillStyle(0x691922, 0.85).fillRoundedRect(54, 17, 506, 13, 8);
    g.lineStyle(2.5, 0xdca94f, 1).strokeRoundedRect(50, 15, 514, 32, 12);
    g.lineStyle(1, 0xfff0b8, 0.55).strokeRoundedRect(53, 18, 508, 26, 9);
    drawFiligreeTip(g, 564, 31, 1);
    drawSnowCap(g, 435, 13, 114, 6);
    drawHeartMedallion(g, 46, 31, 21);

    // --- Полоса СНЕГ (морозно-синяя со снежными шапками и сосульками) ---
    g.fillStyle(0x162d47, 0.96).fillRoundedRect(50, 55, 514, 32, 12);
    g.fillStyle(0x214468, 0.82).fillRoundedRect(54, 57, 506, 13, 8);
    g.lineStyle(2.5, 0x9bd7f5, 0.96).strokeRoundedRect(50, 55, 514, 32, 12);
    g.lineStyle(1, 0xe8f8ff, 0.65).strokeRoundedRect(53, 58, 508, 26, 9);
    drawSnowCap(g, 112, 53, 112, 6);
    drawSnowCap(g, 444, 53, 108, 6);
    drawIcicles(g, [
      { x: 90, y: 87, len: 14, width: 6 },
      { x: 108, y: 87, len: 9, width: 5 },
      { x: 164, y: 87, len: 11, width: 5 },
      { x: 256, y: 87, len: 8, width: 5 },
      { x: 540, y: 87, len: 15, width: 6 },
      { x: 551, y: 87, len: 10, width: 5 },
    ]);
    drawSnowflakeMedallion(g, 46, 71, 20);
  }

  private drawCrestChrome(): void {
    const g = this.crestChrome;
    g.clear();

    // Тень под гербом
    g.fillStyle(0x0b0604, 0.55).fillRoundedRect(602, 20, 316, 62, 14);

    // Основной щит-герб тёмного дерева с двойной золотой рамкой
    g.fillStyle(0x2b1912, 0.96).fillRoundedRect(598, 16, 316, 62, 14);
    g.fillStyle(0x3b2319, 0.72).fillRoundedRect(602, 19, 308, 24, 10);
    g.lineStyle(2.8, 0xdfa94b, 1).strokeRoundedRect(598, 16, 316, 62, 14);
    g.lineStyle(1.2, 0xfff0be, 0.5).strokeRoundedRect(603, 21, 306, 52, 10);

    // Вертикальный золотой разделитель между Уровнем и Очками
    g.lineStyle(1.5, 0xd9a84e, 0.65);
    g.beginPath();
    g.moveTo(756, 26);
    g.lineTo(756, 68);
    g.strokePath();

    // Лавровые веточки слева и справа
    drawLaurel(g, 620, 48, -1);
    drawLaurel(g, 892, 48, 1);

    // Королевская корона сверху герба
    drawMiniCrown(g, 756, 15, 0.85);

    // Красный рождественский бантик и два золотых колокольчика снизу
    drawBowAndBells(g, 756, 77);
  }

  private drawTurnPlaque(cx: number, cy: number, withChains: boolean): void {
    const g = this.turnPlaque;
    g.clear();
    const w = 208;
    const h = 32;
    const left = cx - w / 2;
    const top = cy - h / 2;

    if (withChains) {
      g.lineStyle(1.6, 0xdca94f, 0.9);
      g.beginPath();
      g.moveTo(cx - 38, top - 8);
      g.lineTo(cx - 38, top);
      g.moveTo(cx + 38, top - 8);
      g.lineTo(cx + 38, top);
      g.strokePath();
    }

    // Пергаментная табличка «✦ ХОД N ✦»
    g.fillStyle(0xecd6ad, 0.98).fillRoundedRect(left, top, w, h, 8);
    g.lineStyle(2, 0xc99641, 1).strokeRoundedRect(left, top, w, h, 8);
    g.fillStyle(0x9b6b27, 1).fillCircle(left + 9, cy, 2.2);
    g.fillCircle(left + w - 9, cy, 2.2);

    this.turnText.setPosition(cx, cy);
  }

  private drawLangChrome(): void {
    const g = this.langChrome;
    g.clear();

    // Общая заснеженная капсула KZ | RU | EN
    g.fillStyle(0x16273c, 0.96).fillRoundedRect(940, 26, 188, 48, 12);
    g.lineStyle(2.4, 0xdca94f, 1).strokeRoundedRect(940, 26, 188, 48, 12);
    drawSnowCap(g, 954, 24, 160, 6);

    // Активный язык в бордово-золотой королевской рамке (как RU на референсе)
    const active = getLanguage();
    for (const item of this.langItems) {
      const isCurrent = item.lang === active;
      if (isCurrent) {
        g.fillStyle(0x7c1b26, 1).fillRoundedRect(item.x - 27, 30, 54, 40, 9);
        g.lineStyle(2, 0xf3cc74, 1).strokeRoundedRect(item.x - 27, 30, 54, 40, 9);
      }
      item.text.setColor(isCurrent ? '#fff8e7' : '#c6d8ea');
    }
  }

  update(state: GameState, runScore: number): void {
    if (this.destroyed) return;
    this.lastState = state;

    // 1. Сегменты Здоровья (4 золотых светящихся блока по референсу)
    const totalHearts = Math.max(1, balance.hearts);
    const filled = Number.isFinite(state.hearts)
      ? Math.max(0, Math.min(totalHearts, Math.floor(state.hearts)))
      : 0;

    // Сердца-иконки на сетке 8 px: шаг 56, размер 24. На последнем сердце — пульс.
    const heartStartX = 272;
    const heartY = 30;
    const heartStep = 56;
    const lastHeart = filled === 1;
    const pulse = lastHeart ? 1 + 0.18 * Math.sin(state.timeMs / 140) : 1;
    this.healthSegments.clear();
    for (let i = 0; i < totalHearts; i++) {
      const cx = heartStartX + i * heartStep;
      drawHeart(this.healthSegments, cx, heartY, i < filled ? (lastHeart ? 24 * pulse : 24) : 24, i < filled, lastHeart && i < filled);
    }

    // 2. Морозная полоса Снега + число X/8
    const ratio =
      Number.isFinite(state.snow) && balance.snow.max > 0
        ? Math.max(0, Math.min(1, state.snow / balance.snow.max))
        : 0;

    const barX = 204;
    const barY = 63;
    const barW = 304;
    const barH = 16;

    this.snowFill.clear();
    this.snowFill.fillStyle(0x0f2035, 0.95).fillRoundedRect(barX, barY, barW, barH, 7);
    if (ratio > 0) {
      const fillW = Math.max(12, (barW - 4) * ratio);
      this.snowFill.fillStyle(0x3eb8ee, 1).fillRoundedRect(barX + 2, barY + 2, fillW, barH - 4, 5);
      this.snowFill.fillStyle(0xb9f0ff, 0.7).fillRoundedRect(barX + 4, barY + 3, Math.max(6, fillW - 4), 5, 3);
    }
    this.snowFill.lineStyle(1.5, 0x9cd8f5, 0.9).strokeRoundedRect(barX, barY, barW, barH, 7);
    this.snowValue.setText(`${state.snow}/${balance.snow.max}`);

    // 3. Герб Уровень / Очки + табличка Ход / Полоса Короля
    this.levelValue.setText(`${state.levelId}/${TOTAL_LEVELS}`);
    this.scoreValue.setText(String(runScore));
    this.turnText.setText(timeLabel(state));

    const king = state.levelId === '5' ? state.units.find((u) => u.kind === 'mouseKing') : undefined;
    const showKing = king !== undefined;
    this.kingBar.updateKing(king);

    // На 5 уровне под гербом показываем полосу Короля, а табличку «ХОД» вешаем под KZ|RU|EN
    if (showKing) {
      this.drawTurnPlaque(1034, 92, false);
    } else {
      this.drawTurnPlaque(756, 100, true);
    }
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

    this.heartsLabel.setText(`✦ ${t('hud.hearts').toUpperCase()} ✦`).setScale(1);
    if (this.heartsLabel.width > 168) {
      this.heartsLabel.setScale(168 / this.heartsLabel.width);
    }

    this.snowLabel.setText(`✦ ${t('hud.snow').toUpperCase()} ✦`).setScale(1);
    if (this.snowLabel.width > 122) {
      this.snowLabel.setScale(122 / this.snowLabel.width);
    }

    this.levelLabel.setText(t('hud.level').toUpperCase()).setScale(1);
    if (this.levelLabel.width > 120) this.levelLabel.setScale(120 / this.levelLabel.width);

    this.scoreLabel.setText(t('hud.score').toUpperCase()).setScale(1);
    if (this.scoreLabel.width > 120) this.scoreLabel.setScale(120 / this.scoreLabel.width);

    if (this.lastState) {
      this.turnText.setText(timeLabel(this.lastState));
    }

    this.drawLangChrome();
    this.kingBar.refreshLanguage();
  }
}
