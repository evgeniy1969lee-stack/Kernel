// Numeric colors work with Phaser Graphics; text colors use CSS color strings.
export const colors = {
  background: 0x211713,
  panel: 0x38251e,
  panelInset: 0x281c18,
  primary: 0x792e35,
  primaryHover: 0x963f46,
  primaryPressed: 0x592127,
  accent: 0xc9a35f,
  ice: 0x8db9cc,
  green: 0x294638,
  shadow: 0x100b09,
  overlay: 0x100b09,
  disabled: 0x554943,
} as const;

export const typography = {
  // System fonts only; actual glyph coverage depends on the device.
  fontFamily: 'Georgia, "Times New Roman", serif',
  bodyFontFamily: 'Arial, "DejaVu Sans", sans-serif',
  color: '#F4E8D0',
  mutedColor: '#D1C0A5',
  disabledColor: '#C1B4A4',
  sizes: {
    small: 18,
    body: 24,
    button: 26,
    heading: 38,
    title: 56,
  },
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const layout = {
  width: 1280,
  height: 720,
  centerX: 640,
  centerY: 360,
  safeMargin: spacing.xl,
  contentWidth: 960,
} as const;

export const button = {
  width: 280,
  height: 64,
  compactWidth: 180,
  radius: 10,
  borderWidth: 2,
  states: {
    normal: { fill: colors.primary, border: colors.accent, alpha: 1 },
    hover: { fill: colors.primaryHover, border: colors.accent, alpha: 1 },
    pressed: { fill: colors.primaryPressed, border: colors.accent, alpha: 1 },
    disabled: { fill: colors.disabled, border: colors.disabled, alpha: 1 },
  },
} as const;

export const panel = {
  fill: colors.panel,
  insetFill: colors.panelInset,
  border: colors.accent,
  borderWidth: 2,
  radius: 12,
  padding: spacing.lg,
  shadow: colors.shadow,
  shadowAlpha: 0.4,
  shadowOffset: spacing.xs,
} as const;

export const modal = {
  width: 720,
  maxHeight: 600,
  backdrop: colors.overlay,
  backdropAlpha: 0.75,
  padding: spacing.xl,
  panel,
} as const;
