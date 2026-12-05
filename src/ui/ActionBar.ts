import Phaser from 'phaser';
import balance from '../data/balance.json';
import type { ActionKind, GameState } from '../game/types';
import { subscribeLanguage, t } from '../i18n/i18n';
import { Button } from './Button';
import {
  ACTION_BUTTON_FIRST_X,
  ACTION_BUTTON_HEIGHT,
  ACTION_BUTTON_STEP,
  ACTION_BUTTON_WIDTH,
  ACTION_BUTTON_Y,
} from './layout';
import { TEXTURE_KEYS } from './sprites/animationKeys';
import { button as buttonTheme, colors, typography } from './theme';

/** Availability and usage counts supplied by the game logic for the current state. */
export interface ActionAvailability {
  enabled: Readonly<Record<ActionKind, boolean>>;
  pushUsedThisTurn: boolean;
  snowmenPlaced: number;
}

const actions: readonly ActionKind[] = [
  'rollSnowball',
  'buildSnowdrift',
  'pushToIce',
  'placeSnowman',
];

const ACTION_ICONS: Record<ActionKind, string> = {
  rollSnowball: TEXTURE_KEYS.iconRoll,
  buildSnowdrift: TEXTURE_KEYS.iconDrift,
  pushToIce: TEXTURE_KEYS.iconPush,
  placeSnowman: TEXTURE_KEYS.iconSnowman,
};

/**
 * Нижняя панель действий с деревянно-золотой рамкой и иконками по Концепту 1.
 * Координаты кнопок сохранены (совместимость с TutorialHints и мобильной раскладкой).
 */
export class ActionBar extends Phaser.GameObjects.Container {
  private readonly dockFrame: Phaser.GameObjects.Graphics;
  private readonly buttons: Button[] = [];
  private readonly icons: Array<Phaser.GameObjects.Image | null> = [];
  private readonly costs: Phaser.GameObjects.Text[] = [];
  private readonly details: Phaser.GameObjects.Text[] = [];
  private readonly highlight: Phaser.GameObjects.Graphics;
  private readonly unsubscribeLanguage: () => void;
  private selected: ActionKind | null = null;
  private enabled: Record<ActionKind, boolean> = {
    rollSnowball: false,
    buildSnowdrift: false,
    pushToIce: false,
    placeSnowman: false,
  };
  private pushUsed = false;
  private snowmenPlaced = 0;
  private inputBlocked = false;
  private endTurnBlocked = false;
  private readonly endTurn: Button;
  private destroyed = false;
  private readonly handleSceneEnd = (): void => {
    this.destroy();
  };
  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) {
      return;
    }
    const index = ['1', '2', '3', '4'].indexOf(event.key);
    if (index >= 0) this.select(actions[index]);
  };

  constructor(
    scene: Phaser.Scene,
    private readonly onSelect: (action: ActionKind | null) => void,
    onEndTurn: () => void,
  ) {
    super(scene, 0, 0);

    // Деревянная золочёная панель-подложка (как на Концепте 1)
    this.dockFrame = scene.add.graphics();
    const dockLeft = ACTION_BUTTON_FIRST_X - ACTION_BUTTON_WIDTH / 2 - 16;
    const dockRight = ACTION_BUTTON_FIRST_X + 4 * ACTION_BUTTON_STEP + ACTION_BUTTON_WIDTH / 2 + 16;
    const dockTop = ACTION_BUTTON_Y - ACTION_BUTTON_HEIGHT / 2 - 10;
    const dockH = 136;
    this.dockFrame.fillStyle(0x2a1a13, 0.94).fillRoundedRect(dockLeft, dockTop, dockRight - dockLeft, dockH, 16);
    this.dockFrame.lineStyle(3, 0xd9a84e, 1).strokeRoundedRect(dockLeft, dockTop, dockRight - dockLeft, dockH, 16);
    // Золотые угловые заклёпки
    for (const [rx, ry] of [
      [dockLeft + 10, dockTop + 10],
      [dockRight - 10, dockTop + 10],
      [dockLeft + 10, dockTop + dockH - 10],
      [dockRight - 10, dockTop + dockH - 10],
    ]) {
      this.dockFrame.fillStyle(0xf5cf74, 1).fillCircle(rx, ry, 4);
    }
    this.add(this.dockFrame);

    const textStyle = {
      fontFamily: typography.bodyFontFamily,
      fontSize: '15px',
      fontStyle: 'bold',
      color: typography.color,
    };

    actions.forEach((action, index) => {
      const x = ACTION_BUTTON_FIRST_X + index * ACTION_BUTTON_STEP;
      const iconKey = ACTION_ICONS[action];
      const hasIcon = scene.textures.exists(iconKey);
      const button = new Button(scene, {
        x,
        y: ACTION_BUTTON_Y,
        width: ACTION_BUTTON_WIDTH,
        height: ACTION_BUTTON_HEIGHT,
        text: '',
        enabled: false,
        textOffsetX: hasIcon ? 28 : 0,
        onClick: () => this.select(action),
      });

      let icon: Phaser.GameObjects.Image | null = null;
      if (hasIcon) {
        icon = scene.add
          .image(x - ACTION_BUTTON_WIDTH / 2 + 31, ACTION_BUTTON_Y, iconKey)
          .setDisplaySize(48, 48);
      }

      const cost = scene.add.text(x, 673, '', { ...textStyle, fontSize: '14px', color: '#bae6fd' }).setOrigin(0.5, 0);
      const detail = scene.add.text(x, 691, '', { ...textStyle, fontSize: '13px', color: '#fde68a' }).setOrigin(0.5, 0);

      this.buttons.push(button);
      this.icons.push(icon);
      this.costs.push(cost);
      this.details.push(detail);
      this.add(icon ? [button, icon, cost, detail] : [button, cost, detail]);
    });

    this.endTurn = new Button(scene, {
      x: ACTION_BUTTON_FIRST_X + 4 * ACTION_BUTTON_STEP,
      y: ACTION_BUTTON_Y,
      width: ACTION_BUTTON_WIDTH,
      height: ACTION_BUTTON_HEIGHT,
      text: '',
      onClick: onEndTurn,
    });
    this.add(this.endTurn);

    this.highlight = scene.add.graphics();
    this.add(this.highlight);
    this.setScrollFactor(0);
    this.setDepth(500);
    scene.add.existing(this);

    this.refreshText();
    this.unsubscribeLanguage = subscribeLanguage(() => this.refreshText());
    scene.input.keyboard?.on('keydown', this.handleKeyDown);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.handleSceneEnd);
    scene.events.once(Phaser.Scenes.Events.DESTROY, this.handleSceneEnd);
  }

  update(state: GameState, availability: ActionAvailability): void {
    if (this.destroyed) return;
    for (const action of actions) {
      this.enabled[action] =
        state.status === 'playing' &&
        availability.enabled[action] &&
        state.snow >= balance.actions[action].cost;
    }
    this.pushUsed = availability.pushUsedThisTurn;
    this.snowmenPlaced = availability.snowmenPlaced;
    this.refreshEnabled();
    this.refreshText();
    if (this.selected && !this.enabled[this.selected]) this.resetSelection();
  }

  /** Clear the selection after an action is applied or cancelled by the scene. */
  resetSelection(): void {
    if (this.destroyed || this.selected === null) return;
    this.selected = null;
    this.drawSelection();
    this.onSelect(null);
  }

  setInputBlocked(blocked: boolean): void {
    if (this.destroyed || this.inputBlocked === blocked) return;
    this.inputBlocked = blocked;
    this.refreshEnabled();
  }

  setEndTurnBlocked(blocked: boolean): void {
    this.endTurnBlocked = blocked;
    this.refreshEnabled();
  }

  override destroy(fromScene?: boolean): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.unsubscribeLanguage();
    this.scene.input.keyboard?.off('keydown', this.handleKeyDown);
    this.scene.events.off(Phaser.Scenes.Events.SHUTDOWN, this.handleSceneEnd);
    this.scene.events.off(Phaser.Scenes.Events.DESTROY, this.handleSceneEnd);
    super.destroy(fromScene);
  }

  private select(action: ActionKind): void {
    if (this.destroyed || this.inputBlocked || !this.enabled[action]) return;
    if (this.selected === action) {
      this.resetSelection();
      return;
    }
    this.selected = action;
    this.drawSelection();
    this.onSelect(this.selected);
  }

  private refreshEnabled(): void {
    this.buttons.forEach((button, index) => {
      const active = !this.inputBlocked && this.enabled[actions[index]];
      button.setEnabled(active);
      const icon = this.icons[index];
      if (icon) icon.setAlpha(active ? 1 : 0.42);
    });
    this.endTurn.setEnabled(!this.inputBlocked && !this.endTurnBlocked);
  }

  private refreshText(): void {
    if (this.destroyed) return;
    this.endTurn.setText(t('actions.endTurn'));
    actions.forEach((action, index) => {
      this.buttons[index].setText(`[${index + 1}] ${t(`actions.${action}`)}`);
      this.costs[index].setText(`❄ ${t('actions.snow')}: ${balance.actions[action].cost}`);
      const detail =
        action === 'pushToIce' && this.pushUsed
          ? t('actions.used')
          : action === 'placeSnowman'
            ? `${t('actions.snowmanCount')}: ${this.snowmenPlaced}/${balance.actions.placeSnowman.maxPerLevel}`
            : '';
      this.details[index].setText(detail);
    });
  }

  private drawSelection(): void {
    this.highlight.clear();
    if (this.selected === null) return;
    const x = ACTION_BUTTON_FIRST_X + actions.indexOf(this.selected) * ACTION_BUTTON_STEP;
    this.highlight.lineStyle(4, colors.ice, 1).strokeRoundedRect(
      x - ACTION_BUTTON_WIDTH / 2 - 3,
      ACTION_BUTTON_Y - ACTION_BUTTON_HEIGHT / 2 - 3,
      ACTION_BUTTON_WIDTH + 6,
      ACTION_BUTTON_HEIGHT + 6,
      buttonTheme.radius + 2,
    );
  }
}
