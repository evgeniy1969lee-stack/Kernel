import { describe, expect, it } from 'vitest';
import { button, typography } from '../src/ui/theme';

function luminance(hex: number): number {
  const channel = (v: number): number => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel((hex >> 16) & 255) + 0.7152 * channel((hex >> 8) & 255) + 0.0722 * channel(hex & 255);
}

function contrast(a: number, b: number): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

describe('контраст текста кнопок (WCAG AA ≥ 4.5:1)', () => {
  const text = (css: string): number => parseInt(css.slice(1), 16);
  it('disabled', () => {
    expect(contrast(text(typography.disabledColor), button.states.disabled.fill)).toBeGreaterThanOrEqual(4.5);
  });
  it.each(['normal', 'hover', 'pressed'] as const)('%s', (state) => {
    expect(contrast(text(typography.color), button.states[state].fill)).toBeGreaterThanOrEqual(4.5);
  });
});
