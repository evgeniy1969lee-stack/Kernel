import Phaser from 'phaser';
import type { ActionKind, Pos, UnitKind } from '../game/types';
import { subscribeLanguage, t } from '../i18n/i18n';
import type { TranslationKey } from '../i18n/i18n';
import { Button } from './Button';
import { button, colors, panel, spacing, typography } from './theme';

export type TutorialStep = 'selectPush' | 'pushToIce' | 'selectSnowball' | 'hitMouse' | 'complete';

/** Rectangles are in Phaser's logical screen coordinates, not browser pixels. */
export interface TutorialRect { x: number; y: number; width: number; height: number }
export interface TutorialHighlights {
  actions?: Partial<Record<ActionKind, TutorialRect>>;
  mouse?: TutorialRect | null;
  ice?: TutorialRect | null;
}

/** A result confirmed by the game, not an attempted or locally simulated action. */
export type TutorialActionResult = { eventId: string } & (
  | { action: 'pushToIce'; success: boolean; targetKind: UnitKind; targetId: string;
      destination: Pos; destinationKind: 'ice' | 'other'; stunned: boolean }
  | { action: 'rollSnowball'; success: boolean; targetKind: UnitKind; targetId: string; hit: boolean }
  | { action: 'buildSnowdrift' | 'placeSnowman'; success: boolean });

export interface TutorialHintsConfig {
  levelId: string;
  onComplete: () => void;
  /** Each choice is immediately followed by its action; completion is always last. */
  steps?: readonly Exclude<TutorialStep, 'complete'>[];
}

type ActionStep = Exclude<TutorialStep, 'complete'>;
// Above the default scene and HUD depth, below PauseOverlay's modal layers.
const tutorialDepth = 1000;
const defaultSteps: readonly ActionStep[] = ['selectPush', 'pushToIce', 'selectSnowball', 'hitMouse'];
const descriptions: Record<TutorialStep, { text: TranslationKey; action?: ActionKind }> = {
  selectPush: { text: 'tutorial.selectAction', action: 'pushToIce' },
  pushToIce: { text: 'tutorial.pushToIce', action: 'pushToIce' },
  selectSnowball: { text: 'tutorial.selectSnowball', action: 'rollSnowball' },
  hitMouse: { text: 'tutorial.hitMouse', action: 'rollSnowball' },
  complete: { text: 'tutorial.complete' },
};

export class TutorialHints {
  private readonly steps: readonly TutorialStep[];
  private readonly active: boolean;
  private readonly highlight: Phaser.GameObjects.Graphics;
  private readonly frame: Phaser.GameObjects.Graphics;
  private readonly label: Phaser.GameObjects.Text;
  private readonly next: Button;
  private readonly unsubscribe: () => void;
  private highlights: TutorialHighlights = {};
  private index = 0;
  private readonly handledResults = new Set<string>();
  private blocked = false;
  private completed = false;
  private destroyed = false;

  constructor(private readonly scene: Phaser.Scene, private readonly config: TutorialHintsConfig) {
    const order = config.steps ?? defaultSteps;
    if (order.length !== defaultSteps.length || new Set(order).size !== defaultSteps.length
      || !defaultSteps.every(step => order.includes(step))
      || order.indexOf('selectPush') + 1 !== order.indexOf('pushToIce')
      || order.indexOf('selectSnowball') + 1 !== order.indexOf('hitMouse')) {
      throw new Error('TutorialHints: each choice must be followed by its action, and each step must appear once');
    }
    this.steps = [...order, 'complete'];
    this.active = config.levelId === '1';
    this.highlight = scene.add.graphics().setScrollFactor(0).setDepth(tutorialDepth);
    this.frame = scene.add.graphics().setScrollFactor(0).setDepth(tutorialDepth + 1);
    const width = 300;
    const x = 960;
    const y = 345;
    const height = 148;
    this.frame.fillStyle(panel.fill, 0.95).fillRoundedRect(x, y, width, height, panel.radius);
    this.frame.lineStyle(panel.borderWidth, panel.border).strokeRoundedRect(x, y, width, height, panel.radius);
    this.label = scene.add.text(x + width / 2, y + height / 2, '', {
      fontFamily: typography.bodyFontFamily,
      fontSize: '19px', color: typography.color,
      align: 'center', wordWrap: { width: width - 2 * spacing.md },
    }).setOrigin(0.5).setScrollFactor(0).setDepth(tutorialDepth + 2);
    this.next = new Button(scene, {
      x: x + width / 2, y: y + height + 12 + 26,
      width: 170, height: 52, text: '', enabled: false,
      onClick: () => this.finish(),
    }).setScrollFactor(0).setDepth(tutorialDepth + 3);
    this.next.on('pointerdown', this.stopPointer);
    this.next.on('pointerup', this.stopPointer);
    this.unsubscribe = subscribeLanguage(() => this.refresh());
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
    scene.events.once(Phaser.Scenes.Events.DESTROY, this.destroy, this);
    this.refresh();
  }

  getStep(): TutorialStep | null {
    return this.active && !this.completed && !this.destroyed ? this.steps[this.index] : null;
  }

  confirmCompletion(): void {
    this.finish();
  }

  onActionSelected(action: ActionKind | null): void {
    if (!this.canAdvance()) return;
    const step = this.steps[this.index];
    if ((step === 'selectPush' && action === 'pushToIce')
      || (step === 'selectSnowball' && action === 'rollSnowball')) {
      this.advance();
      return;
    }
    // Cancelling or selecting another action returns to the corresponding choice.
    if ((step === 'pushToIce' || step === 'hitMouse') && action !== descriptions[step].action) {
      const choice: ActionStep = step === 'pushToIce' ? 'selectPush' : 'selectSnowball';
      const choiceIndex = this.steps.indexOf(choice);
      if (choiceIndex < this.index) this.index = choiceIndex;
      this.refresh();
    }
  }

  onActionResolved(result: TutorialActionResult): void {
    if (!this.canAdvance() || !result.success || !result.eventId || this.handledResults.has(result.eventId)) return;
    const step = this.steps[this.index];
    const mouse = 'targetKind' in result && result.targetKind === 'mouse';
    if (step === 'pushToIce' && result.action === 'pushToIce' && mouse
      && result.destinationKind === 'ice' && result.stunned) {
      this.handledResults.add(result.eventId);
      this.advance();
    } else if (step === 'hitMouse' && result.action === 'rollSnowball' && mouse && result.hit) {
      this.handledResults.add(result.eventId);
      this.advance();
    }
  }

  updateHighlights(highlights: TutorialHighlights): void {
    if (this.destroyed) return;
    this.highlights = highlights;
    this.drawHighlight();
  }

  setInputBlocked(blocked: boolean): void {
    if (this.destroyed) return;
    this.blocked = blocked;
    this.refresh();
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.unsubscribe();
    this.scene.events.off(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
    this.scene.events.off(Phaser.Scenes.Events.DESTROY, this.destroy, this);
    this.next.off('pointerdown', this.stopPointer);
    this.next.off('pointerup', this.stopPointer);
    for (const item of [this.highlight, this.frame, this.label, this.next]) {
      if (item.scene) item.destroy();
    }
  }

  private canAdvance(): boolean {
    return this.active && !this.destroyed && !this.completed && !this.blocked;
  }

  private advance(): void {
    this.index += 1;
    this.refresh();
  }

  private finish(): void {
    if (!this.canAdvance() || this.steps[this.index] !== 'complete') return;
    this.completed = true;
    this.refresh();
    this.config.onComplete();
  }

  private refresh(): void {
    if (this.destroyed) return;
    const visible = this.active && !this.completed;
    const step = this.steps[this.index];
    this.frame.setVisible(visible);
    this.label.setVisible(visible).setText(t(descriptions[step].text));
    this.next.setText(t('tutorial.next'));
    const showNext = visible && step === 'complete';
    this.next.setVisible(showNext).setEnabled(showNext && !this.blocked);
    this.drawHighlight();
  }

  private drawHighlight(): void {
    this.highlight.clear();
    if (!this.active || this.destroyed || this.completed) return;
    const step = this.steps[this.index];
    const rect = step === 'selectPush' || step === 'selectSnowball'
      ? this.highlights.actions?.[descriptions[step].action!]
      : step === 'pushToIce' ? this.highlights.mouse ?? this.highlights.ice
        : step === 'hitMouse' ? this.highlights.mouse : null;
    if (!rect || ![rect.x, rect.y, rect.width, rect.height].every(Number.isFinite)
      || rect.width <= 0 || rect.height <= 0) return;
    this.highlight.lineStyle(4, colors.ice).strokeRoundedRect(rect.x, rect.y, rect.width, rect.height, panel.radius);
  }

  private stopPointer(_pointer: Phaser.Input.Pointer, _x: number, _y: number, event: Phaser.Types.Input.EventData): void {
    event.stopPropagation();
  }
}
