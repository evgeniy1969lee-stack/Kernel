import Phaser from 'phaser';

/**
 * Процедурные декоративные элементы в стиле королевского рождественского UI:
 * снежные шапки, сосульки, золотая филигрань, корона, сердце-медальон, снежинка, бантик и колокольчики.
 */

/** Пушистая снежная шапка вдоль верхней кромки плашки. */
export function drawSnowCap(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  width: number,
  thickness = 7,
): void {
  const bumps = Math.max(3, Math.floor(width / 18));
  const step = width / bumps;

  // Мягкая голубая тень под снегом
  g.fillStyle(0xb9dcf2, 0.85);
  g.fillRoundedRect(x + 2, y + 1, width - 4, thickness, thickness / 2);

  // Белые бугорки сугроба
  g.fillStyle(0xf7fbff, 0.98);
  for (let i = 0; i <= bumps; i++) {
    const cx = x + i * step;
    const r = thickness * (i === 0 || i === bumps ? 0.52 : i % 2 === 0 ? 0.82 : 0.66);
    g.fillCircle(cx, y + thickness * 0.25, r);
  }
  g.fillRoundedRect(x + 2, y - thickness * 0.22, width - 4, thickness * 0.8, thickness * 0.4);

  // Яркий блик сверху
  g.fillStyle(0xffffff, 0.9);
  g.fillRoundedRect(x + 8, y - thickness * 0.28, Math.max(8, width - 16), Math.max(2, thickness * 0.3), 2);
}

/** Прозрачные ледяные сосульки, свисающие с нижней кромки. */
export function drawIcicles(
  g: Phaser.GameObjects.Graphics,
  positions: Array<{ x: number; y: number; len: number; width?: number }>,
): void {
  for (const ic of positions) {
    const hw = (ic.width ?? 6) / 2;
    g.fillStyle(0xa8e4ff, 0.88);
    g.fillTriangle(ic.x - hw, ic.y, ic.x + hw, ic.y, ic.x, ic.y + ic.len);
    g.fillStyle(0xe8f9ff, 0.92);
    g.fillTriangle(ic.x - hw * 0.45, ic.y, ic.x + hw * 0.15, ic.y, ic.x - hw * 0.1, ic.y + ic.len * 0.82);
  }
}

/** Рубиновое сердце с золотой короной и филигранными листьями слева от полосы здоровья. */
export function drawHeartMedallion(g: Phaser.GameObjects.Graphics, cx: number, cy: number, r = 22): void {
  // Золотые декоративные завитки сзади
  g.fillStyle(0xb98532, 1);
  g.fillEllipse(cx - r * 0.72, cy, r * 0.65, r * 0.55);
  g.fillEllipse(cx + r * 0.72, cy, r * 0.65, r * 0.55);
  g.lineStyle(1.5, 0xf7db8b, 0.9);
  g.strokeEllipse(cx - r * 0.72, cy, r * 0.65, r * 0.55);

  // Золотой обод в форме щита-сердца
  g.fillStyle(0xd9a648, 1);
  g.fillCircle(cx - r * 0.42, cy - r * 0.18, r * 0.62);
  g.fillCircle(cx + r * 0.42, cy - r * 0.18, r * 0.62);
  g.fillTriangle(cx - r * 0.96, cy - r * 0.02, cx + r * 0.96, cy - r * 0.02, cx, cy + r * 1.02);

  // Глубокий рубиновый центр сердца
  const ir = r * 0.82;
  g.fillStyle(0xb91c2e, 1);
  g.fillCircle(cx - ir * 0.42, cy - ir * 0.18, ir * 0.6);
  g.fillCircle(cx + ir * 0.42, cy - ir * 0.18, ir * 0.6);
  g.fillTriangle(cx - ir * 0.95, cy - ir * 0.02, cx + ir * 0.95, cy - ir * 0.02, cx, cy + ir * 0.98);

  // Стеклянный блик на сердце
  g.fillStyle(0xff8fa3, 0.55);
  g.fillEllipse(cx - r * 0.34, cy - r * 0.28, r * 0.46, r * 0.28);

  // Мини-корона в центре сердца
  drawMiniCrown(g, cx, cy + 2, 0.52);
}

/** Кристальная 6-лучевая снежинка-медальон слева от полосы снега. */
export function drawSnowflakeMedallion(g: Phaser.GameObjects.Graphics, cx: number, cy: number, r = 21): void {
  // Тёмно-синяя морозная подложка
  g.fillStyle(0x132b45, 0.95).fillCircle(cx, cy, r * 0.95);
  g.lineStyle(2, 0x9bd7f5, 0.95).strokeCircle(cx, cy, r * 0.95);

  // 6 основных лучей с веточками
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 - Math.PI / 2;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    const x2 = cx + cos * r * 0.95;
    const y2 = cy + sin * r * 0.95;

    g.lineStyle(3.2, 0x7ecbf2, 1);
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(x2, y2);
    g.strokePath();

    g.lineStyle(1.6, 0xf0faff, 1);
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(x2, y2);
    g.strokePath();

    // Боковые веточки-кристаллы
    for (const frac of [0.5, 0.74]) {
      const bx = cx + cos * r * frac;
      const by = cy + sin * r * frac;
      const bLen = r * (frac === 0.5 ? 0.34 : 0.22);
      for (const side of [-1, 1]) {
        const ba = a + side * 0.72;
        g.lineStyle(2, 0xbce8ff, 0.95);
        g.beginPath();
        g.moveTo(bx, by);
        g.lineTo(bx + Math.cos(ba) * bLen, by + Math.sin(ba) * bLen);
        g.strokePath();
      }
    }
  }

  g.fillStyle(0xffffff, 1).fillCircle(cx, cy, 3.5);
}

/** Золотая корона с рубиновым бархатом и жемчужинами. */
export function drawMiniCrown(g: Phaser.GameObjects.Graphics, cx: number, cy: number, scale = 1): void {
  const s = scale;
  // Бархатная подушечка
  g.fillStyle(0x9b1c2c, 1);
  g.fillEllipse(cx, cy - 2 * s, 26 * s, 14 * s);

  // Золотой каркас короны
  g.fillStyle(0xf2c65a, 1);
  g.beginPath();
  g.moveTo(cx - 15 * s, cy + 7 * s);
  g.lineTo(cx - 18 * s, cy - 8 * s);
  g.lineTo(cx - 8 * s, cy - 1 * s);
  g.lineTo(cx, cy - 14 * s);
  g.lineTo(cx + 8 * s, cy - 1 * s);
  g.lineTo(cx + 18 * s, cy - 8 * s);
  g.lineTo(cx + 15 * s, cy + 7 * s);
  g.closePath();
  g.fillPath();

  g.lineStyle(1.4 * Math.max(0.7, s), 0x6e4711, 0.95);
  g.strokePath();

  // Жемчужины на зубцах
  g.fillStyle(0xfff4cf, 1);
  g.fillCircle(cx - 18 * s, cy - 9 * s, 2.5 * s);
  g.fillCircle(cx, cy - 15 * s, 3 * s);
  g.fillCircle(cx + 18 * s, cy - 9 * s, 2.5 * s);

  // Рубин по центру обода
  g.fillStyle(0xe11d48, 1);
  g.fillCircle(cx, cy + 2 * s, 2.8 * s);
}

/** Красный рождественский бантик и два золотых колокольчика под гербом. */
export function drawBowAndBells(g: Phaser.GameObjects.Graphics, cx: number, cy: number): void {
  // Два золотых колокольчика
  for (const dir of [-1, 1]) {
    const bx = cx + dir * 7;
    const by = cy + 9;
    g.fillStyle(0xe6b54c, 1);
    g.fillTriangle(bx, by - 7, bx - 6, by + 4, bx + 6, by + 4);
    g.fillEllipse(bx, by + 4, 12, 4);
    g.fillStyle(0xfff2be, 0.85).fillCircle(bx - 1.5, by - 1, 1.8);
    g.fillStyle(0x7c4e12, 1).fillCircle(bx, by + 6, 1.8);
  }

  // Красный атласный бантик поверх
  g.fillStyle(0xb91c2e, 1);
  g.fillTriangle(cx, cy, cx - 13, cy - 6, cx - 11, cy + 6);
  g.fillTriangle(cx, cy, cx + 13, cy - 6, cx + 11, cy + 6);
  g.lineStyle(1.2, 0x5c0c16, 0.9);
  g.strokeTriangle(cx, cy, cx - 13, cy - 6, cx - 11, cy + 6);
  g.strokeTriangle(cx, cy, cx + 13, cy - 6, cx + 11, cy + 6);
  g.fillStyle(0xe11d48, 1).fillCircle(cx, cy, 4);
}

/** Декоративная золотая лавровая веточка (левая или правая). */
export function drawLaurel(g: Phaser.GameObjects.Graphics, cx: number, cy: number, side: -1 | 1): void {
  g.lineStyle(1.6, 0xd9a84e, 0.9);
  g.beginPath();
  g.moveTo(cx, cy + 16);
  g.lineTo(cx + side * 6, cy + 4);
  g.lineTo(cx + side * 4, cy - 8);
  g.lineTo(cx - side * 2, cy - 18);
  g.strokePath();

  g.fillStyle(0xebc267, 0.95);
  const leaves: Array<[number, number]> = [
    [side * 3, 10],
    [side * 8, 2],
    [side * 6, -6],
    [side * 1, -13],
  ];
  for (const [lx, ly] of leaves) {
    g.fillEllipse(cx + lx, cy + ly, 6, 3.2);
  }
}

/** Золотой декоративный наконечник-завиток с краю полосы. */
export function drawFiligreeTip(g: Phaser.GameObjects.Graphics, x: number, y: number, dir: -1 | 1): void {
  g.fillStyle(0xd9a84e, 1);
  g.fillTriangle(x, y - 6, x, y + 6, x + dir * 10, y);
  g.fillStyle(0xfff1bf, 0.9).fillCircle(x + dir * 2, y, 2);
}
