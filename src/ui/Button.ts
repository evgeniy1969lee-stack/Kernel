import Phaser from 'phaser';
import { audioManager } from '../audio/AudioManager';
import { SFX_KEYS } from '../audio/keys';
import { button as theme, spacing, typography } from './theme';

export interface ButtonConfig {
  x: number;
  y: number;
  text: string;
  onClick: () => void;
  width?: number;
  height?: number;
  enabled?: boolean;
  /** Смещение центра подписи по X (например, если слева в кнопке есть иконка). */
  textOffsetX?: number;
}

type ButtonState = keyof typeof theme.states;

/** 44 px на экране при масштабе FIT на телефоне в альбоме (844 / 1280 ≈ 0,66) = 68 логических px. */
export const MIN_TOUCH_TARGET = 68;

export class Button extends Phaser.GameObjects.Container {
  private readonly background: Phaser.GameObjects.Graphics;
  private readonly label: Phaser.GameObjects.Text;
  private readonly onClick: () => void;
  private readonly textOffsetX: number;
  private enabled = true;
  private hovered = false;
  private pressedPointer: number | null = null;
  private initialized = false;

  constructor(scene: Phaser.Scene, config: ButtonConfig) {
    super(scene, config.x, config.y);

    const width = config.width ?? theme.width;
    const height = config.height ?? theme.height;
    this.onClick = config.onClick;
    this.textOffsetX = config.textOffsetX ?? 0;
    this.background = scene.add.graphics();
    this.label = scene.add.text(this.textOffsetX, 0, config.text, {
      fontFamily: typography.bodyFontFamily,
      fontSize: `${typography.sizes.button}px`,
      color: typography.color,
      align: 'center',
    }).setOrigin(0.5);

    this.add([this.background, this.label]);
    this.setSize(width, height);
    // Зона нажатия не меньше MIN_TOUCH_TARGET (44 px на экране телефона 844×390 при масштабе FIT ≈ 0,66).
    const hitW = Math.max(width, MIN_TOUCH_TARGET);
    const hitH = Math.max(height, MIN_TOUCH_TARGET);
    this.setInteractive(
      new Phaser.Geom.Rectangle(-(hitW - width) / 2, -(hitH - height) / 2, hitW, hitH),
      Phaser.Geom.Rectangle.Contains,
    );
    this.on('pointerover', this.handleOver, this);
    this.on('pointerout', this.handleOut, this);
    this.on('pointerdown', this.handleDown, this);
    this.on('pointerup', this.handleUp, this);
    scene.input.on('pointerup', this.handleGlobalUp, this);
    scene.input.on('pointerupoutside', this.handleGlobalUp, this);
    scene.add.existing(this);

    this.fitText();
    this.setEnabled(config.enabled ?? true);
    this.initialized = true;
  }

  setText(text: string): this {
    this.label.setText(text);
    this.fitText();
    return this;
  }

  setEnabled(enabled: boolean): this {
    // Панель вызывает это каждый кадр: повтор того же состояния не должен сбрасывать нажатие,
    // иначе тап на телефоне (дольше одного кадра) терялся и кнопка не срабатывала.
    if (this.initialized && enabled === this.enabled) return this;
    this.enabled = enabled;
    this.pressedPointer = null;
    this.hovered = false;
    if (enabled) this.setInteractive();
    else this.disableInteractive();
    this.draw();
    return this;
  }

  override setVisible(value: boolean): this {
    super.setVisible(value);
    if (!value) {
      this.pressedPointer = null;
      this.hovered = false;
      if (this.background) this.draw();
    }
    return this;
  }

  override destroy(fromScene?: boolean): void {
    if (!this.scene) return;
    this.scene.input.off('pointerup', this.handleGlobalUp, this);
    this.scene.input.off('pointerupoutside', this.handleGlobalUp, this);
    super.destroy(fromScene);
  }

  private handleOver(): void {
    if (!this.enabled) return;
    this.hovered = true;
    this.draw();
  }

  private handleOut(pointer: Phaser.Input.Pointer): void {
    this.hovered = false;
    if (this.pressedPointer === pointer.id) this.pressedPointer = null;
    this.draw();
  }

  private handleDown(pointer: Phaser.Input.Pointer): void {
    if (!this.enabled || !this.visible || this.pressedPointer !== null) return;
    if (!pointer.wasTouch && pointer.button !== 0) return;
    this.pressedPointer = pointer.id;
    this.draw();
  }

  private handleUp(pointer: Phaser.Input.Pointer): void {
    if (!this.enabled || !this.visible || this.pressedPointer !== pointer.id) return;
    this.pressedPointer = null;
    this.draw();
    if (!pointer.wasCanceled && (pointer.wasTouch || pointer.button === 0)) {
      audioManager.playSfx(SFX_KEYS.uiClick);
      this.onClick();
    }
  }

  private handleGlobalUp(pointer: Phaser.Input.Pointer): void {
    if (this.pressedPointer !== pointer.id) return;
    this.pressedPointer = null;
    this.draw();
  }

  private fitText(): void {
    this.label.setScale(1);
    const leftPad = this.textOffsetX > 0 ? this.textOffsetX * 2 : spacing.md;
    const maxWidth = Math.max(1, this.width - leftPad - spacing.md);
    const maxHeight = Math.max(1, this.height - spacing.sm * 2);
    this.label.setScale(Math.min(1, maxWidth / this.label.width, maxHeight / this.label.height));
  }

  private draw(): void {
    const state: ButtonState = !this.enabled ? 'disabled'
      : this.pressedPointer !== null ? 'pressed'
        : this.hovered ? 'hover' : 'normal';
    const style = theme.states[state];
    const inset = theme.borderWidth / 2;
    this.background.clear();
    this.background.fillStyle(style.fill, style.alpha);
    this.background.lineStyle(theme.borderWidth, style.border, style.alpha);
    this.background.fillRoundedRect(-this.width / 2 + inset, -this.height / 2 + inset, this.width - theme.borderWidth, this.height - theme.borderWidth, theme.radius);
    this.background.strokeRoundedRect(-this.width / 2 + inset, -this.height / 2 + inset, this.width - theme.borderWidth, this.height - theme.borderWidth, theme.radius);
    this.label.setColor(this.enabled ? typography.color : typography.disabledColor);
  }
}
