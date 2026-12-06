import Phaser from 'phaser';
import { audioManager } from '../audio/AudioManager';
import { musicForLevel, SFX_KEYS, type SfxKey } from '../audio/keys';
import balance from '../data/balance.json';
import { buildSnowdrift, placeSnowman, pushToIce, rollSnowball, type ActionResult } from '../game/actions';
import type { Dir } from '../game/Grid';
import { faceTarget } from '../game/Nutcracker';
import { applyTurn, onRunFinished, openLevel, startRun, type LevelSession, type RunState } from '../game/RunState';
import { endTurn, type TurnResult } from '../game/TurnManager';
import type { ActionKind, GameEvent, GameState, Pos } from '../game/types';
import { hasPendingWaves } from '../game/waves';
import { subscribeLanguage, t } from '../i18n/i18n';
import { addRecord } from '../storage/records';
import { ActionBar } from '../ui/ActionBar';
import { CameraController } from '../ui/CameraController';
import { HUD } from '../ui/HUD';
import { PauseShieldButton } from '../ui/PauseShieldButton';
import {
  ISO_FIELD_AREA,
  isoDepth,
  isoLayoutFor,
  screenToTile,
  tileDiamondPoints,
  tileToScreen,
  type IsoLayout,
} from '../ui/iso';
import { createShanyrakTexture } from '../ui/easter/shanyrakTile';
import {
  ACTION_BUTTON_FIRST_X,
  ACTION_BUTTON_HEIGHT,
  ACTION_BUTTON_STEP,
  ACTION_BUTTON_WIDTH,
  ACTION_BUTTON_Y,
  SCREEN_HEIGHT,
  SCREEN_WIDTH,
} from '../ui/layout';
import { LevelHint } from '../ui/LevelHint';
import { NutcrackerView } from '../ui/NutcrackerView';
import { PauseOverlay } from '../ui/PauseOverlay';
import { RoomBackdrop } from '../ui/RoomBackdrop';
import { SnowEffects } from '../ui/SnowEffects';
import { UnitView } from '../ui/sprites/UnitView';
import { TileView } from '../ui/TileView';
import { playSnowFadeIn, transitionWithSnow } from '../ui/transitions';
import { TutorialHints, type TutorialActionResult } from '../ui/TutorialHints';
import { keyboardCommand, moveCursor } from '../ui/input/keyboard';
import { finishGesture, updateGesture, type DirectionVector, type Gesture } from '../ui/input/gesture';
import { deferTouchEndCleanup } from '../ui/input/touchEndCleanup';
import { DEFEAT, ENDING, levelStory } from '../ui/storyFlow';
import type { ResultSceneData } from './ResultScene';

// Мировые слои сцены. Внутри unitLayer юниты и Щелкунчик сортируются по x + y.
const DEPTH_TILES = 0;
const DEPTH_MARKS = 120;
const DEPTH_UNITS = 180;

function samePos(a: Pos, b: Pos): boolean {
  return a.x === b.x && a.y === b.y;
}

/**
 * Игровая сцена (этап 2): изометрический вид, живая камера (зум, слежение, тряска),
 * спрайты с анимациями и моушн-эффекты снега.
 * Игровых правил здесь нет: ход считает TurnManager, исход и переходы — RunState.
 */
export class GameScene extends Phaser.Scene {
  private session!: LevelSession;
  private isoLayout!: IsoLayout;
  private uiCamera!: Phaser.Cameras.Scene2D.Camera;
  private cameraCtrl!: CameraController;
  private roomBackdrop!: RoomBackdrop;
  private snowEffects!: SnowEffects;
  private tileViews: TileView[] = [];
  private unitViews: Map<string, UnitView> = new Map();
  private tileLayer!: Phaser.GameObjects.Container;
  private markLayer!: Phaser.GameObjects.Container;
  private unitLayer!: Phaser.GameObjects.Container;
  private nutcrackerView: NutcrackerView | null = null;
  private selected: Pos | null = null;
  private cursor: Pos = { x: 0, y: 0 };
  private cursorMark!: Phaser.GameObjects.Graphics;
  private targets: Pos[] = [];
  private inputEnabled = true;
  private processing = false;
  private transitioning = false;
  private action: ActionKind | null = null;
  private pendingPointer: { id: number; pos: Pos; action: ActionKind | null; gesture: Gesture | null } | null = null;
  private cancelTouchEndCleanup: (() => void) | null = null;
  private readonly onTouchStartCapture = (event: TouchEvent): void => {
    if (event.touches.length > 1) this.cancelPointer();
  };
  private readonly onTouchMoveCapture = (event: TouchEvent): void => {
    if (event.touches.length > 1) { this.cancelPointer(); return; }
    const gesture = this.pendingPointer?.gesture;
    const touch = event.touches[0];
    if (gesture && touch) updateGesture(gesture, {
      x: this.scale.transformX(touch.pageX), y: this.scale.transformY(touch.pageY),
    });
  };
  private readonly onTouchEndCapture = (): void => {
    const pending = this.pendingPointer;
    // Phaser must process the native release before this fallback can clear it.
    if (pending?.gesture) {
      this.cancelTouchEndCleanup?.();
      this.cancelTouchEndCleanup = deferTouchEndCleanup(pending, () => this.pendingPointer, () => this.cancelPointer());
    }
  };
  private readonly onTouchCancelCapture = (): void => this.cancelPointer();
  private actionEvents: GameEvent[] = [];
  private hud!: HUD;
  private actionBar!: ActionBar;
  private allowedActions: ReadonlySet<ActionKind> | null = null;
  private endTurnRestricted = false;
  private tutorial: TutorialHints | null = null;
  private levelHint: LevelHint | null = null;
  private shanyrakDecor: Phaser.GameObjects.Image | null = null;
  private tutorialOperation = 0;
  private pauseOverlay: PauseOverlay | null = null;
  private pauseButton: PauseShieldButton | null = null;
  private unsubscribePauseLanguage: (() => void) | null = null;
  private unsubscribeUnitLanguage: (() => void) | null = null;
  private paused = false;
  private readonly onEscape = (event: KeyboardEvent): void => {
    if (event.repeat) return;
    if (this.paused) this.resumeGame();
    else this.openPause();
  };
  private readonly onGameKey = (event: KeyboardEvent): void => {
    if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(target.tagName))) return;
    const command = keyboardCommand(event);
    // Prevent scrolling for recognized game keys, including repeated confirmation keys.
    if (command || ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      if (event.cancelable) event.preventDefault();
    }
    if (!command || !this.inputEnabled || this.paused || this.processing || this.transitioning) return;
    if (command.type === 'move') {
      this.cursor = moveCursor(this.cursor, command.delta, this.state.grid.width, this.state.grid.height);
      this.drawCursor();
    } else if (command.type === 'confirm') {
      this.cancelPointer();
      if (this.tutorial?.getStep() === 'complete') this.tutorial.confirmCompletion();
      else if (this.action) this.confirmTile(this.cursor);
    } else {
      this.finishTurn();
    }
  };

  constructor() {
    super({ key: 'GameScene' });
  }

  /** Текущая изометрическая раскладка (единая проекция для координации с Бекой). */
  getIsoLayout(): IsoLayout {
    return this.isoLayout;
  }

  init(data?: { state?: GameState; run?: RunState; inputLock?: boolean }): void {
    const session = openLevel(data?.run ?? startRun());
    this.session = data?.state ? { ...session, state: data.state, turnBase: data.state } : session;
    this.cursor = { ...(this.state.units.find((unit) => unit.kind === 'nutcracker')?.pos ?? { x: 0, y: 0 }) };
    this.selected = null;
    this.targets = [];
    this.inputEnabled = true;
    this.processing = data?.inputLock === true;
    this.transitioning = false;
    this.action = null;
    this.cancelPointer();
    this.actionEvents = [];
    this.allowedActions = null;
    this.endTurnRestricted = false;
    this.tutorial = null;
    this.tutorialOperation = 0;
    this.paused = false;
    this.tileViews = [];
    this.unitViews = new Map();
    this.nutcrackerView = null;
    this.shanyrakDecor = null;
  }

  create(): void {
    audioManager.attachSoundManager(this.sound);
    audioManager.playMusic(musicForLevel(this.state.levelId));

    // Двойная камера: main — мировой вид с зумом/слежением/тряской, uiCamera — статичный HUD.
    this.cameraCtrl = new CameraController(this, 1.0);
    this.uiCamera = this.cameras.add(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);
    this.uiCamera.setScroll(0, 0).setZoom(1);

    // 1. Мировые слои (фон гостиной, ёлка, камин, тайлы, подсветки, юниты, частицы снега)
    this.roomBackdrop = new RoomBackdrop(this);
    this.tileLayer = this.add.container(0, 0).setDepth(DEPTH_TILES);
    this.markLayer = this.add.container(0, 0).setDepth(DEPTH_MARKS);
    this.unitLayer = this.add.container(0, 0).setDepth(DEPTH_UNITS);
    this.snowEffects = new SnowEffects(this, true);

    this.uiCamera.ignore([
      ...this.roomBackdrop.getWorldObjects(),
      this.tileLayer,
      this.markLayer,
      this.unitLayer,
      ...this.snowEffects.getWorldObjects(),
    ]);

    this.input.on('pointerdown', this.onPointerDown, this);
    this.input.on('pointermove', this.onPointerMove, this);
    this.input.on('pointerup', this.onPointerUp, this);
    this.input.on('pointerupoutside', this.cancelPointer, this);
    this.input.on('gameout', this.cancelPointer, this);
    this.game.events.on(Phaser.Core.Events.BLUR, this.cancelPointer, this);
    this.game.canvas.addEventListener('touchstart', this.onTouchStartCapture, true);
    this.game.canvas.addEventListener('touchmove', this.onTouchMoveCapture, true);
    this.game.canvas.addEventListener('touchend', this.onTouchEndCapture, true);
    this.game.canvas.addEventListener('touchcancel', this.onTouchCancelCapture, true);
    this.events.once('shutdown', this.onShutdown, this);

    this.render(false);
    this.cursorMark = this.add.graphics();
    this.markLayer.add(this.cursorMark);
    this.drawCursor();
    this.unsubscribeUnitLanguage = subscribeLanguage(() => this.renderUnits(false));

    // 2. UI-слои (видны только через uiCamera — никогда не зумируются и не трясутся!)
    const beforeUi = new Set(this.children.list);

    this.hud = new HUD(this);
    this.actionBar = new ActionBar(
      this,
      (action) => this.selectAction(action),
      () => this.finishTurn(),
    );
    if (this.state.levelId === '1') {
      this.tutorial = new TutorialHints(this, {
        levelId: this.state.levelId,
        onComplete: () => this.refreshUI(),
      });
    }
    if (this.state.levelId !== '1') {
      this.levelHint = new LevelHint(this, this.state.levelId);
    }
    this.pauseOverlay = new PauseOverlay(this, {
      onResume: () => this.resumeGame(),
      onMenu: () =>
        transitionWithSnow(this, () => this.scene.start('MenuScene'), this.uiCamera),
    });
    this.pauseButton = new PauseShieldButton(
      this,
      1206,
      50,
      t('pauseButton'),
      () => this.openPause(),
    );
    this.unsubscribePauseLanguage = subscribeLanguage(() =>
      this.pauseButton?.setText(t('pauseButton')),
    );

    const uiObjects = this.children.list.filter((obj) => !beforeUi.has(obj));
    this.cameras.main.ignore(uiObjects);

    this.input.keyboard?.on('keydown-ESC', this.onEscape);
    this.input.keyboard?.on('keydown', this.onGameKey);
    this.refreshUI();

    // Плавный вход на уровень: снежная вспышка + наезд камеры от 0.9 до 1.0
    playSnowFadeIn(this, this.uiCamera);
    this.cameraCtrl.playLevelIntro();

    if (this.processing) this.unlockAfterTurn();
  }

  private get state(): GameState {
    return this.session.state;
  }

  setState(state: GameState, animateUnits = true): void {
    this.session = { ...this.session, state };
    if (this.selected && !state.grid.inBounds(this.selected.x, this.selected.y)) {
      this.clearSelection();
    }
    this.render(animateUnits);
    if (this.hud && this.actionBar) this.refreshUI();
  }

  getSelectedTile(): Pos | null {
    return this.selected ? { ...this.selected } : null;
  }

  clearSelection(): void {
    if (!this.selected) return;
    this.selected = null;
    this.applyMarks();
    this.events.emit('tileDeselected');
  }

  setInputEnabled(enabled: boolean): void {
    this.inputEnabled = enabled;
    if (!enabled) this.cancelPointer();
    this.syncInput();
  }

  private syncInput(): void {
    this.actionBar?.setInputBlocked(!this.inputEnabled || this.paused || this.processing || this.transitioning);
    this.tutorial?.setInputBlocked(!this.inputEnabled || this.paused || this.transitioning);
  }

  private openPause(): void {
    if (this.paused || this.transitioning || !this.pauseOverlay) return;
    this.paused = true;
    this.cancelPointer();
    this.syncInput();
    this.pauseButton?.setEnabled(false);
    this.pauseOverlay.open();
  }

  private resumeGame(): void {
    if (!this.paused) return;
    this.pauseOverlay?.close();
    this.paused = false;
    this.pauseButton?.setEnabled(true);
    this.refreshUI();
  }

  setActionRestrictions(allowed: ReadonlySet<ActionKind> | null, endTurnBlocked: boolean): void {
    this.cancelPointer();
    this.allowedActions = allowed;
    this.endTurnRestricted = endTurnBlocked;
    this.refreshUI();
  }

  private selectAction(action: ActionKind | null): void {
    if (action && (!this.inputEnabled || this.paused || this.processing || this.transitioning || !this.actionAllowed(action))) {
      return;
    }
    this.cancelPointer();
    this.action = action;
    this.clearSelection();
    this.tutorial?.onActionSelected(action);
    this.setTargetHighlights(action ? this.validTargets(action) : []);
    this.events.emit('actionSelected', action);

    // Мягкий фокус на Щелкунчике при выборе действия
    if (action) {
      const nut = this.state.units.find((u) => u.kind === 'nutcracker');
      if (nut) this.cameraCtrl.focusOn(tileToScreen(nut.pos, this.isoLayout));
    } else {
      this.cameraCtrl.returnToCenter(260);
    }

    if (this.tutorial) this.refreshUI();
  }

  private actionAllowed(action: ActionKind): boolean {
    if (this.allowedActions && !this.allowedActions.has(action)) return false;
    const step = this.tutorial?.getStep();
    if (!step) return true;
    if (step === 'selectPush' || step === 'pushToIce') return action === 'pushToIce';
    if (step === 'selectSnowball' || step === 'hitMouse') return action === 'rollSnowball';
    return false;
  }

  private tutorialResult(
    action: ActionKind,
    pos: Pos,
    before: GameState,
    result: ActionResult,
    eventId: string,
  ): TutorialActionResult | null {
    if (!result.ok) return null;
    if (action === 'pushToIce') {
      const target = before.units.find((unit) => unit.kind === 'mouse' && samePos(unit.pos, pos));
      const moved = result.state.units.find((unit) => unit.id === target?.id);
      if (!target || !moved || !result.state.grid.inBounds(moved.pos.x, moved.pos.y)) return null;
      const stunned = result.events.some((event) => event.type === 'stunned' && event.unitId === target.id);
      return {
        eventId,
        action,
        success: true,
        targetKind: target.kind,
        targetId: target.id,
        destination: moved.pos,
        destinationKind: result.state.grid.get(moved.pos.x, moved.pos.y).kind === 'ice' ? 'ice' : 'other',
        stunned,
      };
    }
    if (action === 'rollSnowball') {
      const hit = result.events.find(
        (event) =>
          event.type === 'hit' && before.units.some((unit) => unit.id === event.unitId && unit.kind === 'mouse'),
      );
      if (!hit || hit.type !== 'hit') return null;
      return { eventId, action, success: true, targetKind: 'mouse', targetId: hit.unitId, hit: true };
    }
    return null;
  }

  private isTutorialTarget(action: ActionKind, pos: Pos, result: ActionResult | null): boolean {
    if (!this.tutorial?.getStep()) return true;
    if (!result) return false;
    const confirmed = this.tutorialResult(action, pos, this.state, result, 'preview');
    return (
      !!confirmed &&
      ((confirmed.action === 'pushToIce' && confirmed.destinationKind === 'ice' && confirmed.stunned) ||
        (confirmed.action === 'rollSnowball' && confirmed.hit))
    );
  }

  private directionTo(pos: Pos): Dir | null {
    const nut = this.state.units.find((unit) => unit.kind === 'nutcracker');
    if (!nut) return null;
    const dx = pos.x - nut.pos.x;
    const dy = pos.y - nut.pos.y;
    if ((dx === 0) === (dy === 0)) return null;
    const dir: Dir = { dx: dx === 0 ? 0 : dx > 0 ? 1 : -1, dy: dy === 0 ? 0 : dy > 0 ? 1 : -1 };
    return this.state.grid
      .line(nut.pos, dir, this.state.grid.width + this.state.grid.height)
      .some((cell) => samePos(cell, pos))
      ? dir
      : null;
  }

  private tryAction(action: ActionKind, pos: Pos): ActionResult | null {
    if (action === 'rollSnowball') {
      const dir = this.directionTo(pos);
      return dir ? rollSnowball(this.state, dir) : null;
    }
    if (action === 'buildSnowdrift') return buildSnowdrift(this.state, pos);
    if (action === 'pushToIce') return pushToIce(this.state, pos);
    return placeSnowman(this.state, pos);
  }

  private validTargets(action: ActionKind): Pos[] {
    const positions: Pos[] = [];
    for (let y = 0; y < this.state.grid.height; y++) {
      for (let x = 0; x < this.state.grid.width; x++) {
        const pos = { x, y };
        const result = this.tryAction(action, pos);
        if (result?.ok && this.isTutorialTarget(action, pos, result)) positions.push(pos);
      }
    }
    return positions;
  }

  private refreshUI(): void {
    const actions: ActionKind[] = ['rollSnowball', 'buildSnowdrift', 'pushToIce', 'placeSnowman'];
    const enabled = Object.fromEntries(
      actions.map((action) => [action, this.actionAllowed(action) && this.validTargets(action).length > 0]),
    ) as Record<ActionKind, boolean>;
    this.hud.update(this.state, this.session.run.score);
    this.actionBar.update(this.state, {
      enabled,
      pushUsedThisTurn: this.state.pushUsedThisTurn,
      snowmenPlaced: this.state.units.filter((unit) => unit.kind === 'snowman').length,
    });
    this.syncInput();
    this.actionBar.setEndTurnBlocked(
      this.endTurnRestricted || !!this.tutorial?.getStep() || this.state.status !== 'playing',
    );
    this.setTargetHighlights(this.action ? this.validTargets(this.action) : []);

    if (this.tutorial) {
      const mouse = this.state.units.find((unit) => unit.kind === 'mouse');
      const mouseRect = mouse
        ? (() => {
            const world = tileToScreen(mouse.pos, this.isoLayout);
            const screen = this.cameraCtrl.worldToScreen(world.x, world.y);
            const w = this.isoLayout.tileWidth * this.cameraCtrl.getZoom();
            const h = this.isoLayout.tileHeight * 1.45 * this.cameraCtrl.getZoom();
            return { x: screen.x - w / 2, y: screen.y - h * 0.68, width: w, height: h };
          })()
        : null;

      this.tutorial.updateHighlights({
        actions: {
          pushToIce: {
            x: ACTION_BUTTON_FIRST_X + 2 * ACTION_BUTTON_STEP - ACTION_BUTTON_WIDTH / 2,
            y: ACTION_BUTTON_Y - ACTION_BUTTON_HEIGHT / 2,
            width: ACTION_BUTTON_WIDTH,
            height: ACTION_BUTTON_HEIGHT,
          },
          rollSnowball: {
            x: ACTION_BUTTON_FIRST_X - ACTION_BUTTON_WIDTH / 2,
            y: ACTION_BUTTON_Y - ACTION_BUTTON_HEIGHT / 2,
            width: ACTION_BUTTON_WIDTH,
            height: ACTION_BUTTON_HEIGHT,
          },
        },
        mouse: mouseRect,
      });
    }
  }

  setTargetHighlights(tiles: Pos[]): void {
    this.targets = tiles.map((p) => ({ ...p }));
    this.applyMarks();
  }

  finishTurn(actionEvents: GameEvent[] = this.actionEvents): void {
    if (
      !this.inputEnabled ||
      this.paused ||
      this.processing ||
      this.transitioning ||
      this.endTurnRestricted ||
      this.tutorial?.getStep() ||
      this.session.run.status !== 'running'
    ) {
      return;
    }
    this.processing = true;
    this.cancelPointer();
    this.actionBar.setInputBlocked(true);

    const before = this.state;
    const result = endTurn(before, {
      snowmanDamage: balance.actions.placeSnowman.damage,
      hasPendingWaves: hasPendingWaves(before, this.session.def, this.session.carry),
    });

    this.playTurnVisualEffects(before, result.events);
    this.playEvents(result.events);
    this.cameraCtrl.returnToCenter(320);

    this.resolveTurn(result, actionEvents);
    this.actionEvents = [];
    this.unlockAfterTurn();
  }

  private playTurnVisualEffects(before: GameState, events: readonly GameEvent[]): void {
    const snowmen = before.units.filter((u) => u.kind === 'snowman');
    let treePos: Pos | null = null;
    for (let y = 0; y < before.grid.height && !treePos; y++) {
      for (let x = 0; x < before.grid.width; x++) {
        if (before.grid.get(x, y).kind === 'tree') {
          treePos = { x, y };
          break;
        }
      }
    }

    for (const ev of events) {
      if (ev.type === 'hit') {
        const targetUnit = before.units.find((u) => u.id === ev.unitId);
        if (targetUnit) {
          const toPt = tileToScreen(targetUnit.pos, this.isoLayout);
          if (snowmen.length > 0) {
            // Снеговик бросает снежок по дуге в ближайшую сбитую мышь
            const shooter = snowmen[0]!;
            this.unitViews.get(shooter.id)?.playSnowmanThrow();
            const fromPt = tileToScreen(shooter.pos, this.isoLayout);
            this.snowEffects.playSnowballThrow(fromPt, toPt, { arcHeight: 28, grow: false, duration: 220 });
          } else {
            this.snowEffects.playSnowBurst(toPt, 14);
          }
          const isDouble = targetUnit.kind === 'mouseKing' && ev.damage >= 2;
          this.unitViews.get(targetUnit.id)?.playHit(isDouble);
          if (targetUnit.kind === 'mouseKing') {
            this.cameraCtrl.shake(3.5, 150);
            if (isDouble) this.snowEffects.playDoubleDamageFlash(toPt);
          }
        }
      } else if (ev.type === 'melt') {
        this.snowEffects.playMeltEffect(tileToScreen(ev.pos, this.isoLayout));
      } else if (ev.type === 'heartLost') {
        this.cameraCtrl.shake(4, 150);
        if (treePos) this.snowEffects.playHeartLostEffect(tileToScreen(treePos, this.isoLayout));
      }
    }
  }

  private unlockAfterTurn(): void {
    this.time.delayedCall(260, () => {
      this.processing = false;
      if (this.sys.isActive() && !this.transitioning) this.refreshUI();
    });
  }

  resolveTurn(result: TurnResult, actionEvents: GameEvent[] = []): void {
    if (this.session.run.status !== 'running') return;
    const applied = applyTurn(this.session, result, actionEvents);

    if (applied.outcome === 'playing') {
      this.session = applied.session;
      this.actionBar.resetSelection();
      this.setState(applied.session.state, true);
      return;
    }

    if (applied.outcome === 'advance') {
      this.transitioning = true;
      this.syncInput();
      const next = applied.session.run;
      this.cameraCtrl.playVictoryZoomOut();
      this.snowEffects.playSnowBurst({ x: SCREEN_WIDTH / 2, y: SCREEN_HEIGHT / 2 }, 22, 0xffe066);
      this.time.delayedCall(340, () => {
        if (!this.sys.isActive()) return;
        transitionWithSnow(
          this,
          () => {
            this.scene.start('IntroScene', {
              keys: levelStory(this.session.def.storyAfter),
              destination: { scene: 'GameScene', run: next, inputLock: true },
            });
          },
          this.uiCamera,
        );
      });
      return;
    }

    this.transitioning = true;
    this.syncInput();
    this.session = applied.session;
    const won = applied.session.run.status === 'won';
    audioManager.playSfx(won ? SFX_KEYS.victory : SFX_KEYS.defeat);
    audioManager.stopMusic();

    if (won) {
      this.cameraCtrl.playVictoryZoomOut();
      this.snowEffects.playSnowBurst({ x: SCREEN_WIDTH / 2, y: 310 }, 24, 0xffe066);
    } else {
      this.nutcrackerView?.playDefeat();
      this.cameraCtrl.shake(4, 150);
    }

    const finish = onRunFinished(applied.session.run, addRecord);
    this.time.delayedCall(460, () => {
      if (!this.sys.isActive()) return;
      transitionWithSnow(
        this,
        () => {
          if (finish.status === null) {
            this.scene.start('MenuScene');
            return;
          }
          const result: ResultSceneData = {
            status: finish.status,
            score: finish.score,
            record: finish.record,
            recordsResult: finish.recordsResult,
          };
          this.scene.start('IntroScene', {
            keys: won ? ENDING : DEFEAT,
            destination: { scene: 'ResultScene', result },
          });
        },
        this.uiCamera,
      );
    });
  }

  private pointerToTile(pointer: Phaser.Input.Pointer): Pos | null {
    // Защита зон HUD и ActionBar: тап/клик по панелям не срабатывает на поле
    if (pointer.y < 98 || pointer.y > 578) return null;
    const world = this.cameraCtrl.screenToWorld(pointer.x, pointer.y);
    return screenToTile(world.x, world.y, this.isoLayout);
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.pendingPointer) {
      if (this.pendingPointer.id !== pointer.id) this.cancelPointer();
      return;
    }
    if (!this.inputEnabled || this.paused || this.processing || this.transitioning) return;
    if (!pointer.wasTouch && pointer.button !== 0) return;
    if (pointer.wasTouch && 'touches' in pointer.event && (pointer.event as TouchEvent).touches.length !== 1) return;
    const pos = this.pointerToTile(pointer);
    if (!pos) return;
    const nut = this.state.units.find((unit) => unit.kind === 'nutcracker');
    const swipeStart = pointer.wasTouch && this.action === 'rollSnowball' && !!nut && samePos(pos, nut.pos);
    if (this.action) {
      if (!this.actionAllowed(this.action)) return;
      if (!swipeStart) {
        const result = this.tryAction(this.action, pos);
        if (!result?.ok || !this.isTutorialTarget(this.action, pos, result)) return;
      }
    }
    let directions: DirectionVector[] | null = null;
    if (swipeStart) {
      const origin = tileToScreen(pos, this.isoLayout);
      const screenOrigin = this.cameraCtrl.worldToScreen(origin.x, origin.y);
      const logical: Dir[] = [{ dx: 1, dy: 0 }, { dx: -1, dy: 0 }, { dx: 0, dy: 1 }, { dx: 0, dy: -1 }];
      directions = logical.map((direction) => {
        const world = tileToScreen({ x: pos.x + direction.dx, y: pos.y + direction.dy }, this.isoLayout);
        const screen = this.cameraCtrl.worldToScreen(world.x, world.y);
        return { direction, vector: { x: screen.x - screenOrigin.x, y: screen.y - screenOrigin.y } };
      });
    }
    const gesture: Gesture | null = pointer.wasTouch ? {
      id: pointer.id, start: { x: pointer.x, y: pointer.y }, tile: { ...pos },
      action: this.action, directions, crossed: false, consumed: false,
    } : null;
    this.pendingPointer = { id: pointer.id, pos, action: this.action, gesture };
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    const gesture = this.pendingPointer?.gesture;
    if (gesture && gesture.id === pointer.id) updateGesture(gesture, { x: pointer.x, y: pointer.y });
  }

  private cancelPointer(): void {
    this.cancelTouchEndCleanup?.();
    this.cancelTouchEndCleanup = null;
    this.pendingPointer = null;
  }

  private onPointerUp(pointer: Phaser.Input.Pointer): void {
    const pending = this.pendingPointer;
    if (!pending || pending.id !== pointer.id) return;
    this.cancelPointer();
    if (
      !this.inputEnabled ||
      this.paused ||
      this.processing ||
      this.transitioning ||
      pointer.wasCanceled ||
      (!pointer.wasTouch && pointer.button !== 0) ||
      this.action !== pending.action
    ) {
      return;
    }
    if (pending.gesture) {
      const result = finishGesture(pending.gesture, pointer.id, { x: pointer.x, y: pointer.y }, this.action, true, pointer.wasCanceled);
      if (result.type === 'cancel') return;
      if (result.type === 'swipe') {
        const nut = this.state.units.find((unit) => unit.kind === 'nutcracker');
        if (this.action !== 'rollSnowball' || !this.actionAllowed('rollSnowball') || !nut || !samePos(nut.pos, pending.gesture.tile)) return;
        const target = this.validTargets('rollSnowball').find((pos) => {
          const dir = this.directionTo(pos);
          return dir?.dx === result.direction.dx && dir.dy === result.direction.dy;
        });
        if (target) this.confirmTile(target);
        return;
      }
    }
    const pos = this.pointerToTile(pointer);
    if (!pos || !samePos(pos, pending.pos)) return;

    this.confirmTile(pos, true);
  }

  private confirmTile(pos: Pos, allowSelection = false): void {
    if (!this.inputEnabled || this.paused || this.processing || this.transitioning) return;

    if (this.action) {
      const action = this.action;
      if (!this.actionAllowed(action)) return;
      const before = this.state;
      const result = this.tryAction(action, pos);
      if (!result?.ok || !this.isTutorialTarget(action, pos, result)) return;

      this.processing = true;
      this.syncInput();
      this.actionEvents.push(...result.events);

      // Поворот и анимация Щелкунчика
      const facing = faceTarget(before, pos, this.nutcrackerView?.getFacing() ?? 'right');
      this.nutcrackerView?.setFacing(facing);
      this.nutcrackerView?.playAction(action);

      const finishAction = (): void => {
        if (!this.sys.isActive()) return;
        const tutorialResult = this.tutorialResult(
          action,
          pos,
          before,
          result,
          `${this.session.run.runId}:${++this.tutorialOperation}`,
        );
        if (tutorialResult) this.tutorial?.onActionResolved(tutorialResult);
        this.actionBar.resetSelection();
        this.setState(result.state, true);
        this.events.emit('actionResolved', { action, pos, before, result });
        this.processing = false;
        this.refreshUI();
      };

      const targetScreen = tileToScreen(pos, this.isoLayout);
      const nutUnit = before.units.find((u) => u.kind === 'nutcracker');
      const nutScreen = nutUnit ? tileToScreen(nutUnit.pos, this.isoLayout) : targetScreen;

      if (action === 'rollSnowball') {
        audioManager.playSfx(SFX_KEYS.snowballRoll);
        const hitEv = result.events.find((e) => e.type === 'hit');
        const hitUnit =
          hitEv && hitEv.type === 'hit' ? before.units.find((u) => u.id === hitEv.unitId) : undefined;
        const impactPos = hitUnit ? hitUnit.pos : pos;
        const impactScreen = tileToScreen(impactPos, this.isoLayout);

        this.cameraCtrl.focusOn(impactScreen, 450);

        // Полёт кома синхронизирован с кадром удара и звуком попадания
        this.snowEffects.playSnowballThrow(nutScreen, impactScreen, {
          arcHeight: 12,
          grow: true,
          duration: 240,
          onImpact: () => {
            if (!this.sys.isActive()) return;
            this.playEvents(result.events);
            if (hitEv && hitEv.type === 'hit' && hitUnit) {
              const isKing = hitUnit.kind === 'mouseKing';
              const isDouble = isKing && hitEv.damage >= 2;
              this.unitViews.get(hitUnit.id)?.playHit(isDouble);
              if (isKing) {
                this.cameraCtrl.shake(3.5, 150);
                if (isDouble) this.snowEffects.playDoubleDamageFlash(impactScreen);
              }
            }
            finishAction();
          },
        });
        return;
      }

      if (action === 'pushToIce') {
        const pushedUnit = before.units.find((u) => samePos(u.pos, pos));
        const movedUnit = pushedUnit ? result.state.units.find((u) => u.id === pushedUnit.id) : undefined;
        const destScreen = movedUnit ? tileToScreen(movedUnit.pos, this.isoLayout) : targetScreen;

        this.cameraCtrl.focusOn(destScreen, 420);
        this.snowEffects.playIceSlideSparks(targetScreen, destScreen);
        if (result.events.some((event) => event.type === 'stunned')) {
          audioManager.playSfx(SFX_KEYS.iceSlide);
        }
        this.playEvents(result.events);
        finishAction();
        return;
      }

      // buildSnowdrift / placeSnowman
      this.cameraCtrl.focusOn(targetScreen, 380);
      this.snowEffects.playSnowBurst(targetScreen, 16);
      this.playEvents(result.events);
      finishAction();
      return;
    }

    if (!allowSelection) return;
    if (this.selected && samePos(this.selected, pos)) {
      this.clearSelection();
      return;
    }
    this.selected = pos;
    this.applyMarks();
    this.events.emit('tileSelected', { ...pos });
  }

  private onShutdown(): void {
    this.cancelPointer();
    this.input.off('pointerdown', this.onPointerDown, this);
    this.input.off('pointermove', this.onPointerMove, this);
    this.input.off('pointerup', this.onPointerUp, this);
    this.input.off('pointerupoutside', this.cancelPointer, this);
    this.input.off('gameout', this.cancelPointer, this);
    this.game.events.off(Phaser.Core.Events.BLUR, this.cancelPointer, this);
    this.game.canvas.removeEventListener('touchstart', this.onTouchStartCapture, true);
    this.game.canvas.removeEventListener('touchmove', this.onTouchMoveCapture, true);
    this.game.canvas.removeEventListener('touchend', this.onTouchEndCapture, true);
    this.game.canvas.removeEventListener('touchcancel', this.onTouchCancelCapture, true);
    this.input.keyboard?.off('keydown-ESC', this.onEscape);
    this.input.keyboard?.off('keydown', this.onGameKey);
    this.unsubscribePauseLanguage?.();
    this.unsubscribePauseLanguage = null;
    this.unsubscribeUnitLanguage?.();
    this.unsubscribeUnitLanguage = null;
    this.pauseButton?.destroy();
    this.pauseButton = null;
    this.pauseOverlay?.destroy();
    this.pauseOverlay = null;
    this.tweens.killAll();
    this.cameraCtrl?.destroy();
    this.roomBackdrop?.destroy();
    this.snowEffects?.destroy();
    this.nutcrackerView?.destroy();
    this.nutcrackerView = null;
    for (const v of this.tileViews) v.destroy();
    this.tileViews = [];
    this.shanyrakDecor?.destroy();
    this.shanyrakDecor = null;
    for (const u of this.unitViews.values()) u.destroy();
    this.unitViews.clear();
    this.actionEvents = [];
    this.tutorial?.destroy();
    this.tutorial = null;
    this.levelHint?.destroy();
    this.levelHint = null;
    this.hud = undefined!;
    this.actionBar = undefined!;
  }

  private render(animateUnits = true): void {
    const { grid } = this.state;
    this.isoLayout = isoLayoutFor(grid.width, grid.height, ISO_FIELD_AREA);
    this.roomBackdrop.alignToLayout(this.isoLayout);
    this.renderTiles();
    this.renderDecor();
    this.renderUnits(animateUnits);
    this.applyMarks();
    if (this.cursorMark?.scene) this.drawCursor();
  }

  private drawCursor(): void {
    const points = tileDiamondPoints(this.cursor, this.isoLayout);
    const g = this.cursorMark;
    g.clear();
    for (const [width, color] of [[7, 0x17213b], [3, 0xfff5ff]] as const) {
      g.lineStyle(width, color, 1).beginPath().moveTo(points[0].x, points[0].y);
      for (const point of points.slice(1)) g.lineTo(point.x, point.y);
      g.closePath().strokePath();
    }
  }

  /**
   * Декоративный шанырак у камина (пасхалка из main): только отрисовка в изометрии.
   * Клетка (0,0) — снег на уровнях 3 и 5, без препятствий.
   */
  private renderDecor(): void {
    const showDecor = this.state.levelId === '3' || this.state.levelId === '5';
    if (!showDecor) {
      this.shanyrakDecor?.destroy();
      this.shanyrakDecor = null;
      return;
    }
    const c = tileToScreen({ x: 0, y: 0 }, this.isoLayout);
    if (!this.shanyrakDecor || !this.shanyrakDecor.scene) {
      this.shanyrakDecor = this.add
        .image(c.x, c.y, createShanyrakTexture(this))
        .setDepth(isoDepth({ x: 0, y: 0 }, 2))
        .setAlpha(0.92);
      this.tileLayer.add(this.shanyrakDecor);
    }
    this.shanyrakDecor
      .setPosition(c.x, c.y)
      .setDisplaySize(this.isoLayout.tileWidth * 0.56, this.isoLayout.tileHeight * 0.56)
      .setDepth(isoDepth({ x: 0, y: 0 }, 2));
    this.tileLayer.sort('depth');
  }

  private renderTiles(): void {
    const { grid } = this.state;
    const count = grid.width * grid.height;
    if (this.tileViews.length !== count) {
      for (const v of this.tileViews) v.destroy();
      this.tileViews = [];
      for (let y = 0; y < grid.height; y++) {
        for (let x = 0; x < grid.width; x++) {
          this.tileViews.push(
            new TileView(this, this.tileLayer, this.markLayer, this.isoLayout, { x, y }, grid.get(x, y)),
          );
        }
      }
      this.tileLayer.sort('depth');
      return;
    }
    this.tileViews.forEach((view, i) => {
      const x = i % grid.width;
      const y = Math.floor(i / grid.width);
      view.setLayout(this.isoLayout);
      view.setTile(grid.get(x, y));
    });
  }

  private renderUnits(animateMove: boolean): void {
    const nutcracker = this.state.units.find((u) => u.kind === 'nutcracker');

    if (nutcracker) {
      if (!this.nutcrackerView) {
        this.nutcrackerView = new NutcrackerView(this, {
          tileToWorld: (p) => tileToScreen(p, this.isoLayout),
          spriteHeight: () => Math.max(76, this.isoLayout.tileHeight * 2.1),
        });
        this.unitLayer.add(this.nutcrackerView.getGameObject());
      }
      this.nutcrackerView.setPosition(nutcracker.pos);
    } else if (this.nutcrackerView) {
      this.nutcrackerView.destroy();
      this.nutcrackerView = null;
    }

    const activeIds = new Set<string>();
    for (const unit of this.state.units) {
      if (unit.kind === 'nutcracker') continue;
      activeIds.add(unit.id);
      const existing = this.unitViews.get(unit.id);
      if (existing) {
        existing.sync(unit, this.isoLayout, animateMove);
      } else {
        const view = new UnitView(this, unit, this.isoLayout, animateMove);
        this.unitViews.set(unit.id, view);
        this.unitLayer.add(view.getGameObject());
      }
    }

    for (const [id, view] of this.unitViews.entries()) {
      if (!activeIds.has(id)) {
        this.unitViews.delete(id);
        if (animateMove) view.playDeath();
        else view.destroy();
      }
    }

    // Сортировка глубины по x + y, чтобы передние спрайты перекрывали задние
    this.unitLayer.sort('depth');
  }

  private applyMarks(): void {
    const { grid } = this.state;
    this.tileViews.forEach((view, i) => {
      const p = { x: i % grid.width, y: Math.floor(i / grid.width) };
      view.highlight(this.selected !== null && samePos(this.selected, p), 'selected');
      view.highlight(this.targets.some((t) => samePos(t, p)), 'target');
    });
  }

  private playEvents(events: readonly GameEvent[]): void {
    const sounds: Partial<Record<GameEvent['type'], SfxKey>> = {
      hit: SFX_KEYS.snowballHit,
      melt: SFX_KEYS.snowdriftMelt,
      heartLost: SFX_KEYS.treeDamage,
      stunned: SFX_KEYS.stun,
      summon: SFX_KEYS.mouseSummon,
    };
    for (const event of events) {
      const key = sounds[event.type];
      if (key) audioManager.playSfx(key);
    }
  }
}
