import { describe, it, expect, vi } from 'vitest';
import type Phaser from 'phaser';
import { colors } from '../src/ui/theme';
import { renderShanyrakPixels, createShanyrakTexture, SHANYRAK_TILE_KEY } from '../src/ui/easter/shanyrakTile';
import { createMinerMouseTexture, lampSpec, cssColor, MINER_MOUSE_KEY, MINER_MOUSE_BASE_KEY } from '../src/ui/easter/minerMouse';
import ru from '../src/i18n/ru/story.json';
import kz from '../src/i18n/kz/story.json';
import en from '../src/i18n/en/story.json';
import uiRu from '../src/i18n/ru/ui.json';
import uiKz from '../src/i18n/kz/ui.json';
import uiEn from '../src/i18n/en/ui.json';

// Phaser в тестах не нужен: функции создания текстур принимают минимальный
// объект сцены, а холст имитируется записывающим контекстом (без DOM).

/** Контекст, который принимает любой вызов метода и запоминает его имя. */
function recordingContext(calls: string[]) {
  const target: Record<string | symbol, unknown> = {
    // Единственный метод, у которого нужен настоящий результат: буфер пикселей.
    createImageData: (width: number, height: number) => ({
      data: new Uint8ClampedArray(width * height * 4),
      width,
      height,
    }),
  };
  return new Proxy(target, {
    get(obj, prop) {
      if (prop in obj) return obj[prop];
      return () => {
        calls.push(String(prop));
        return undefined;
      };
    },
    set(obj, prop, value) {
      obj[prop] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}

function fakeScene(existing: string[] = []) {
  const calls: string[] = [];
  const ctx = recordingContext(calls);
  const texture = {
    getContext: () => ctx,
    refresh: vi.fn(),
  };
  const textures = {
    exists: (key: string) => existing.includes(key),
    createCanvas: vi.fn(() => texture),
    get: vi.fn(() => ({ getSourceImage: () => ({}) })),
  };
  return { scene: { textures } as unknown as Phaser.Scene, texture, textures, calls, ctx };
}

describe('шанырак: процедурная плитка', () => {
  it('рендерит RGBA-буфер нужного размера с непрозрачными пикселями', () => {
    const size = 32;
    const data = renderShanyrakPixels(size);
    expect(data.length).toBe(size * size * 4);
    for (let i = 3; i < data.length; i += 4) expect(data[i]).toBe(255);
  });

  it('использует только цвета палитры камина', () => {
    const palette = [colors.panel, colors.primary, colors.accent].map(hex => [
      (hex >> 16) & 0xff, (hex >> 8) & 0xff, hex & 0xff,
    ].join(','));
    const data = renderShanyrakPixels(48);
    for (let i = 0; i < data.length; i += 4) {
      expect(palette).toContain([data[i], data[i + 1], data[i + 2]].join(','));
    }
  });

  it('центр плитки золотой (accent)', () => {
    const size = 33;
    const data = renderShanyrakPixels(size);
    const i = ((size >> 1) * size + (size >> 1)) * 4;
    expect([data[i], data[i + 1], data[i + 2]]).toEqual([
      (colors.accent >> 16) & 0xff, (colors.accent >> 8) & 0xff, colors.accent & 0xff,
    ]);
  });

  it('createShanyrakTexture создаёт текстуру без ошибок и возвращает ключ', () => {
    const { scene, texture, textures } = fakeScene();
    expect(createShanyrakTexture(scene)).toBe(SHANYRAK_TILE_KEY);
    expect(textures.createCanvas).toHaveBeenCalledWith(SHANYRAK_TILE_KEY, 64, 64);
    expect(texture.refresh).toHaveBeenCalledOnce();
  });

  it('повторный вызов не перерисовывает существующую текстуру', () => {
    const { scene, textures } = fakeScene([SHANYRAK_TILE_KEY]);
    expect(createShanyrakTexture(scene)).toBe(SHANYRAK_TILE_KEY);
    expect(textures.createCanvas).not.toHaveBeenCalled();
  });
});

describe('мышь-шахтёр: лампа и текстура', () => {
  it('лампа лежит внутри текстуры и на верхней половине головы', () => {
    const size = 64;
    const lamp = lampSpec(size);
    expect(lamp.cx).toBeGreaterThan(0);
    expect(lamp.cx + lamp.glow).toBeLessThan(size);
    expect(lamp.cy - lamp.glow).toBeGreaterThan(0);
    expect(lamp.cy).toBeLessThan(size / 2);
  });

  it('cssColor переводит 0xRRGGBB в #rrggbb', () => {
    expect(cssColor(0xc9a35f)).toBe('#c9a35f');
    expect(cssColor(0x0a0b0c)).toBe('#0a0b0c');
  });

  it('создаёт текстуру процедурной мыши, если базового PNG нет', () => {
    const { scene, texture, textures, calls } = fakeScene();
    expect(createMinerMouseTexture(scene)).toBe(MINER_MOUSE_KEY);
    expect(textures.createCanvas).toHaveBeenCalledWith(MINER_MOUSE_KEY, 64, 64);
    expect(textures.get).not.toHaveBeenCalled();
    expect(calls).toContain('ellipse');
    expect(calls).toContain('arc');
    expect(texture.refresh).toHaveBeenCalledOnce();
  });

  it('берёт базовую мышь из Kenney-текстуры, если она загружена', () => {
    const { scene, textures, calls } = fakeScene([MINER_MOUSE_BASE_KEY]);
    expect(createMinerMouseTexture(scene)).toBe(MINER_MOUSE_KEY);
    expect(textures.get).toHaveBeenCalledWith(MINER_MOUSE_BASE_KEY);
    expect(calls).toContain('drawImage');
    expect(calls).not.toContain('ellipse');
  });
});

describe('фраза результата easter.result (ui.json, не story.json)', () => {
  it.each([
    ['ru', uiRu, ru, 'Снег растаял, но ёлка устояла'],
    ['kz', uiKz, kz, 'Қар еріді, бірақ шырша аман қалды'],
    ['en', uiEn, en, 'The snow melted, but the tree stood tall'],
  ])('%s: ключ в ui.json, дубля в story.json нет', (_lang, ui, story, expected) => {
    expect((ui as Record<string, string>)['easter.result']).toBe(expected);
    expect(Object.keys(story)).not.toContain('easterEgg.result');
  });
});
