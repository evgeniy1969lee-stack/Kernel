import Phaser from 'phaser';
import { audioManager } from '../audio/AudioManager';
import { musicForLevel, SFX_KEYS, type SfxKey } from '../audio/keys';
import { actionAt, aimDirection, unavailableCode, type ActionResult, type FailCode } from '../game/actions';
import type { Dir } from '../game/Grid';
import { getHero, HERO_REPEAT_MS, nudgeHero, setHeroTarget } from '../game/hero';
import type { Facing } from '../game/Nutcracker';
import { applyTick, onRunFinished, openLevel, startRun, type LevelSession, type RunState } from '../game/RunState';
import { advance } from '../game/tick';
import type { ActionKind, GameEvent, GameState, Pos, Unit } from '../game/types';
import { isEnemy, isMouseUnit, manhattan, samePos } from '../game/units';
import { subscribeLanguage, t, type TranslationKey } from '../i18n/i18n';
import balance from '../data/balance.json';
import { addRecord } from '../storage/records';
import { ActionBar } from '../ui/ActionBar';
import { CameraController } from '../ui/CameraController';
import { createShanyrakTexture } from '../ui/easter/shanyrakTile';
import { HUD } from '../ui/HUD';
import { finishGesture, updateGesture, type DirectionVector, type Gesture } from '../ui/input/gesture';
import { cursorDirectionForKey, HeldKeys, isApplyKey, isGameKey, moveDirectionForKey } from '../ui/input/keyboard';
import { deferTouchEndCleanup } from '../ui/input/touchEndCleanup';
import { ISO_FIELD_AREA, isoDepth, isoLayoutFor, screenToTile, tileDiamondPoints, tileToScreen, type IsoLayout } from '../ui/iso';
import { SCREEN_HEIGHT, SCREEN_WIDTH } from '../ui/layout';
import { LevelHint } from '../ui/LevelHint';
import { NutcrackerView } from '../ui/NutcrackerView';
import { PauseOverlay } from '../ui/PauseOverlay';
import { PauseShieldButton } from '../ui/PauseShieldButton';
import { RoomBackdrop } from '../ui/RoomBackdrop';
import { SnowEffects } from '../ui/SnowEffects';
import { UnitView } from '../ui/sprites/UnitView';
import { DEFEAT, ENDING, levelStory } from '../ui/storyFlow';
import type { ResultSceneData } from './ResultScene';
import { typography } from '../ui/theme';
import { getViewport } from '../ui/viewport';
import { TileView } from '../ui/TileView';
import { playSnowFadeIn, transitionWithSnow } from '../ui/transitions';

// Мировые слои сцены. Внутри unitLayer юниты и Щелкунчик сортируются по x + y.
const DEPTH_TILES = 0;
const DEPTH_MARKS = 120;
const DEPTH_UNITS = 180;

/** Через сколько миллисекунд обновлять подсветку допустимых клеток. */
const MARK_REFRESH_MS = 120;

const SOUNDS: Partial<Record<GameEvent['type'], SfxKey>> = {
  hit: SFX_KEYS.snowballHit,
  melt: SFX_KEYS.snowdriftMelt,
  heartLost: SFX_KEYS.treeDamage,
  stunned: SFX_KEYS.stun,
  summon: SFX_KEYS.mouseSummon,
  snowballFired: SFX_KEYS.snowballRoll,
  pushed: SFX_KEYS.iceSlide,
};

function facingOf(dir: Dir): Facing {
  if (dir.dx > 0) return 'right';
  if (dir.dx < 0) return 'left';
  return dir.dy > 0 ? 'down' : 'up';
}

/** Дробная клетка юнита: плавный шаг между клетками по прогрессу движения. */
function renderPosOf(unit: Unit): Pos {
  if (!unit.move) return unit.pos;
  const p = Math.min(1, unit.move.elapsedMs / unit.move.totalMs);
  return {
    x: unit.move.from.x + (unit.pos.x - unit.move.from.x) * p,
    y: unit.move.from.y + (unit.pos.y - unit.move.from.y) * p,
  };
}

/** Копия состояния для пробного применения действия (подсветка допустимых клеток). */
function cloneForProbe(state: GameState): GameState {
  return {
    ...state,
    units: state.units.map((u) => ({ ...u, pos: { ...u.pos } })),
    cooldowns: { ...state.cooldowns },
    hero: { ...state.hero },
  };
}

/**
 * Игровая сцена (реальное время): изометрический вид, спрайты, снежные эффекты.
 * Игровых правил здесь нет: время считает tick() из src/game фиксированными шагами,
 * исход и переходы между уровнями — RunState. Сцена только вводит команды и рисует.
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
  private targets: Pos[] = [];
  private marksAt = 0;
  private lastGrid: GameState['grid'] | null = null;
  private accumulatorMs = 0;
  private pendingEvents: GameEvent[] = [];
  private trailMs: Map<string, number> = new Map();
  private lastStep: Map<string, string> = new Map();
  private inputEnabled = true;
  private transitioning = false;
  private outcomeHandled = false;
  private action: ActionKind | null = null;
  private readonly held = new HeldKeys();
  /** Курсор-прицел: клетка, куда попадёт действие. Не двигается вместе со Щелкунчиком. */
  private cursor: Pos = { x: 0, y: 0 };
  private cursorMark!: Phaser.GameObjects.Graphics;
  private repeatMs = 0;
  private rangeCells: Pos[] = [];
  private pendingPointer: { id: number; pos: Pos; gesture: Gesture } | null = null;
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
  private hud!: HUD;
  private actionBar!: ActionBar;
  private levelHint: LevelHint | null = null;
  private warning: Phaser.GameObjects.Text | null = null;
  private shanyrakDecor: Phaser.GameObjects.Image | null = null;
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
  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(target.tagName))) return;
    if (isGameKey(event) && event.cancelable) event.preventDefault();
    if (!this.canPlay()) return;
    const move = moveDirectionForKey(event);
    if (move) {
      // Одно нажатие — один шаг; удержание повторяет шаг по таймеру (см. update).
      if (event.repeat) return;
      this.held.press(event.code);
      this.repeatMs = 0;
      nudgeHero(this.state, move);
      return;
    }
    const aim = cursorDirectionForKey(event);
    if (aim) {
      this.moveCursor(aim.dx, aim.dy);
      return;
    }
    // Клавиши 1–4 обрабатывает сама ActionBar. Space/Enter: одно нажатие — одно применение.
    if (event.repeat) return;
    if (isApplyKey(event)) this.applyAtCursor();
  };
  private readonly onKeyUp = (event: KeyboardEvent): void => {
    if (!moveDirectionForKey(event)) return;
    this.held.release(event.code);
  };
  private readonly onBlur = (): void => {
    this.held.clear();
    this.cancelPointer();
    this.openPause();
  };

  constructor() {
    super({ key: 'GameScene' });
  }

  /** Текущая изометрическая раскладка (единая проекция для координации с Бекой). */
  getIsoLayout(): IsoLayout {
    return this.isoLayout;
  }

  init(data?: { run?: RunState; inputLock?: boolean }): void {
    this.session = openLevel(data?.run ?? startRun());
    // Узкий экран (телефон): мыши медленнее на 20%.
    if (window.innerWidth < balance.mice.smallScreenWidthPx) {
      this.session.state.mouseSpeedScale = balance.mice.smallScreenSpeedMultiplier;
    }
    this.targets = [];
    this.inputEnabled = true;
    this.transitioning = false;
    this.outcomeHandled = false;
    this.action = null;
    this.held.clear();
    this.cursor = { ...(getHero(this.session.state)?.pos ?? { x: 0, y: 0 }) };
    this.rangeCells = [];
    this.cancelPointer();
    this.repeatMs = 0;
    this.accumulatorMs = 0;
    this.pendingEvents = [];
    this.trailMs = new Map();
    this.lastStep = new Map();
    this.lastGrid = null;
    this.marksAt = 0;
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
    const viewport = getViewport(this);
    this.uiCamera = this.cameras.add(0, 0, viewport.width, viewport.height);
    this.uiCamera.setScroll(0, 0).setZoom(1);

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
    this.game.events.on(Phaser.Core.Events.BLUR, this.onBlur, this);
    this.game.canvas.addEventListener('touchstart', this.onTouchStartCapture, true);
    this.game.canvas.addEventListener('touchmove', this.onTouchMoveCapture, true);
    this.game.canvas.addEventListener('touchend', this.onTouchEndCapture, true);
    this.game.canvas.addEventListener('touchcancel', this.onTouchCancelCapture, true);
    this.events.once('shutdown', this.onShutdown, this);

    this.layoutField();
    this.cursorMark = this.add.graphics();
    this.markLayer.add(this.cursorMark);
    this.renderFrame(0);
    this.unsubscribeUnitLanguage = subscribeLanguage(() => {
      for (const view of this.unitViews.values()) view.destroy();
      this.unitViews.clear();
    });

    // UI-слои (видны только через uiCamera — никогда не зумируются и не трясутся!)
    const beforeUi = new Set(this.children.list);

    this.hud = new HUD(this);
    this.actionBar = new ActionBar(
      this,
      (action) => this.selectAction(action),
      () => this.applyAtCursor(),
    );
    this.levelHint = new LevelHint(this, this.state.levelId);
    this.warning = this.add
      .text(SCREEN_WIDTH / 2, 128, '', {
        fontFamily: typography.fontFamily,
        fontSize: '24px',
        fontStyle: 'bold',
        color: '#ffe3e6',
        stroke: '#5a0d1a',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(950)
      .setAlpha(0);
    this.pauseOverlay = new PauseOverlay(this, {
      onResume: () => this.resumeGame(),
      onMenu: () =>
        transitionWithSnow(this, () => this.scene.start('MenuScene'), this.uiCamera),
    });
    this.pauseButton = new PauseShieldButton(this, 1206, 50, t('pauseButton'), () => this.openPause());
    this.unsubscribePauseLanguage = subscribeLanguage(() => this.pauseButton?.setText(t('pauseButton')));

    const uiObjects = this.children.list.filter((obj) => !beforeUi.has(obj));
    this.cameras.main.ignore(uiObjects);

    this.input.keyboard?.on('keydown-ESC', this.onEscape);
    this.input.keyboard?.on('keydown', this.onKeyDown);
    this.input.keyboard?.on('keyup', this.onKeyUp);
    this.syncInput();

    // Плавный вход на уровень: снежная вспышка + наезд камеры от 0.9 до 1.0
    playSnowFadeIn(this, this.uiCamera);
    this.cameraCtrl.playLevelIntro();
  }

  private get state(): GameState {
    return this.session.state;
  }

  /** Можно ли сейчас играть: не пауза, не переход, нет карточки, уровень идёт. */
  private canPlay(): boolean {
    return (
      this.inputEnabled &&
      !this.paused &&
      !this.transitioning &&
      this.state.status === 'playing'
    );
  }

  private syncInput(): void {
    this.actionBar?.setInputBlocked(!this.canPlay());
  }

  private openPause(): void {
    if (this.paused || this.transitioning || !this.pauseOverlay || this.state.status !== 'playing') return;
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
    this.syncInput();
  }

  private selectAction(action: ActionKind | null): void {
    this.action = action;
    this.marksAt = 0;
  }

  // ───────────────────────── Игровой цикл ─────────────────────────

  override update(time: number, delta: number): void {
    if (!this.session || !this.hud) return;
    if (this.canPlay() && this.held.direction()) {
      // Удержание WASD повторяет шаг каждые 0,25 с.
      this.repeatMs += delta;
      while (this.repeatMs >= HERO_REPEAT_MS) {
        this.repeatMs -= HERO_REPEAT_MS;
        nudgeHero(this.state, this.held.direction()!);
      }
    }
    if (!this.paused && !this.transitioning && this.state.status === 'playing') {
      const stepped = advance(this.state, this.accumulatorMs, delta);
      this.accumulatorMs = stepped.accumulatorMs;
      this.pendingEvents.push(...stepped.events);
    }
    if (this.pendingEvents.length > 0 || (this.state.status !== 'playing' && !this.outcomeHandled)) {
      const events = this.pendingEvents;
      this.pendingEvents = [];
      this.playEvents(events);
      const applied = applyTick(this.session, events);
      this.session = applied.session;
      if (applied.outcome !== 'playing' && !this.outcomeHandled) {
        this.outcomeHandled = true;
        this.handleOutcome(applied.outcome);
      }
    }
    this.renderFrame(time);
  }

  private handleOutcome(outcome: 'advance' | 'finished'): void {
    this.transitioning = true;
    this.held.clear();
    this.syncInput();
    const run = this.session.run;

    if (outcome === 'advance') {
      this.cameraCtrl.playVictoryZoomOut();
      this.snowEffects.playSnowBurst({ x: SCREEN_WIDTH / 2, y: SCREEN_HEIGHT / 2 }, 22, 0xffe066);
      this.time.delayedCall(340, () => {
        if (!this.sys.isActive()) return;
        transitionWithSnow(
          this,
          () => {
            this.scene.start('IntroScene', {
              keys: levelStory(this.session.def.storyAfter),
              destination: { scene: 'GameScene', run, inputLock: true },
            });
          },
          this.uiCamera,
        );
      });
      return;
    }

    const won = run.status === 'won';
    audioManager.playSfx(won ? SFX_KEYS.victory : SFX_KEYS.defeat);
    audioManager.stopMusic();
    if (won) {
      this.cameraCtrl.playVictoryZoomOut();
      this.snowEffects.playSnowBurst({ x: SCREEN_WIDTH / 2, y: 310 }, 24, 0xffe066);
    } else {
      this.nutcrackerView?.playDefeat();
      this.cameraCtrl.shake(4, 150);
    }

    const finish = onRunFinished(run, addRecord);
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

  // ───────────────────────── Команды игрока ─────────────────────────

  /** Выполняет действие. События идут в эффекты и в счётчики очков на ближайшем кадре. */
  private perform(kind: ActionKind, pos: Pos): ActionResult {
    const result = actionAt(this.state, kind, pos);
    if (!result.ok) {
      this.explain(result.code);
    } else {
      this.pendingEvents.push(...result.events);
      const hero = getHero(this.state);
      if (hero) this.nutcrackerView?.setFacing(facingOf(hero.dir));
      this.nutcrackerView?.playAction(kind);
      if (kind !== 'rollSnowball') {
        this.snowEffects.playSnowBurst(this.screenOf(pos), 10);
      }
    }
    return result;
  }

  /** Space / кнопка «Применить»: действие к клетке под курсором. */
  private applyAtCursor(): void {
    if (!this.canPlay()) return;
    if (!this.action) {
      this.flashWarning(t('reason.noAction'), 1.6);
      return;
    }
    this.perform(this.action, this.cursor);
  }

  /** Короткая причина отказа (i18n reason.<код>); «уровень закончен» молчит. */
  private explain(code: FailCode): void {
    if (code === 'finished') return;
    this.flashWarning(t(`reason.${code}` as TranslationKey), 1.6);
  }

  private moveCursor(dx: number, dy: number): void {
    const { grid } = this.state;
    this.setCursor({
      x: Math.max(0, Math.min(grid.width - 1, this.cursor.x + dx)),
      y: Math.max(0, Math.min(grid.height - 1, this.cursor.y + dy)),
    });
  }

  private setCursor(pos: Pos): void {
    if (samePos(pos, this.cursor)) return;
    this.cursor = { ...pos };
    this.marksAt = 0;
  }

  private handleTap(pos: Pos): void {
    const state = this.state;
    const hero = getHero(state);
    if (!hero) return;
    const enemy = state.units.find((u) => isEnemy(u.kind) && samePos(u.pos, pos));
    const adjacent = manhattan(hero.pos, pos) === 1;
    const kind = this.action;
    this.setCursor(pos); // тап/клик ставит прицел

    // Выбранное действие применяется сразу к тапнутой клетке.
    if (kind) {
      this.perform(kind, pos);
      return;
    }
    if (enemy && adjacent && unavailableCode(state, 'pushToIce') === null) {
      this.perform('pushToIce', pos);
      return;
    }
    const tile = state.grid.get(pos.x, pos.y);
    if (tile.kind === 'rock' || tile.kind === 'tree') return;
    setHeroTarget(state, pos);
    this.snowEffects.playSnowBurst(this.screenOf(pos), 6, 0x9be7ff);
  }

  // ───────────────────────── Указатель: тап и свайп ─────────────────────────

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
    if (!this.canPlay()) return;
    if (!pointer.wasTouch && pointer.button !== 0) return;
    if (pointer.wasTouch && 'touches' in pointer.event && (pointer.event as TouchEvent).touches.length !== 1) return;
    const pos = this.pointerToTile(pointer);
    const hero = getHero(this.state);
    if (!pos || !hero) return;

    // Свайп бросает ком по направлениям изометрической сетки, считанным от клетки Щелкунчика.
    const originWorld = tileToScreen(hero.pos, this.isoLayout);
    const origin = this.cameraCtrl.worldToScreen(originWorld.x, originWorld.y);
    const logical: Dir[] = [{ dx: 1, dy: 0 }, { dx: -1, dy: 0 }, { dx: 0, dy: 1 }, { dx: 0, dy: -1 }];
    const directions: DirectionVector[] = logical.map((direction) => {
      const world = tileToScreen({ x: hero.pos.x + direction.dx, y: hero.pos.y + direction.dy }, this.isoLayout);
      const screen = this.cameraCtrl.worldToScreen(world.x, world.y);
      return { direction, vector: { x: screen.x - origin.x, y: screen.y - origin.y } };
    });
    const gesture: Gesture = {
      id: pointer.id, start: { x: pointer.x, y: pointer.y }, tile: { ...pos },
      action: null, directions, crossed: false, consumed: false,
    };
    this.pendingPointer = { id: pointer.id, pos, gesture };
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (!pointer.wasTouch && this.canPlay()) {
      const tile = this.pointerToTile(pointer);
      if (tile) this.setCursor(tile); // мышь двигает прицел
    }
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
    if (!this.canPlay() || pointer.wasCanceled || (!pointer.wasTouch && pointer.button !== 0)) return;

    const result = finishGesture(pending.gesture, pointer.id, { x: pointer.x, y: pointer.y }, null, true, pointer.wasCanceled);
    if (result.type === 'cancel') return;
    if (result.type === 'swipe') {
      const hero = getHero(this.state);
      if (hero) {
        this.perform('rollSnowball', {
          x: hero.pos.x + result.direction.dx,
          y: hero.pos.y + result.direction.dy,
        });
      }
      return;
    }
    const pos = this.pointerToTile(pointer);
    if (!pos || !samePos(pos, pending.pos)) return;
    this.handleTap(pos);
  }

  // ───────────────────────── Отрисовка ─────────────────────────

  private screenOf(pos: Pos): { x: number; y: number } {
    return tileToScreen(pos, this.isoLayout);
  }

  private layoutField(): void {
    const { grid } = this.state;
    this.isoLayout = isoLayoutFor(grid.width, grid.height, ISO_FIELD_AREA);
    this.roomBackdrop.alignToLayout(this.isoLayout);
    this.renderDecor();
  }

  private renderFrame(timeMs: number): void {
    const state = this.state;
    if (state.grid !== this.lastGrid) {
      this.lastGrid = state.grid;
      this.renderTiles();
    }
    this.renderUnits(timeMs);
    this.drawCursor();
    if (this.hud && this.actionBar) {
      this.hud.update(state, this.session.run.score);
      const enabled = Object.fromEntries(
        (['rollSnowball', 'buildSnowdrift', 'pushToIce', 'placeSnowman'] as const).map((a) => [
          a,
          unavailableCode(state, a) === null,
        ]),
      ) as Record<ActionKind, boolean>;
      this.actionBar.update(state, { enabled, snowmenPlaced: state.snowmenPlaced });
      this.syncInput();
    }
    if (timeMs - this.marksAt > MARK_REFRESH_MS) {
      this.marksAt = timeMs;
      this.setTargetHighlights(this.computeTargets());
    }
  }

  /** Рамка курсора-прицела на клетке: всегда видна (тёмная обводка + светлая линия). */
  private drawCursor(): void {
    if (!this.cursorMark?.scene) return;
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
   * Подсветка под курсор: зелёным — куда сработает действие (линия кома до препятствия,
   * допустимые клетки сугроба/снеговика/толчка), жёлтым — дальность снеговика (3 клетки вокруг курсора).
   */
  private computeTargets(): Pos[] {
    const kind = this.action;
    this.rangeCells = [];
    if (!kind || !this.canPlay()) return [];
    const hero = getHero(this.state);
    if (!hero) return [];
    if (kind === 'rollSnowball') {
      const dir = aimDirection(hero.pos, this.cursor);
      return dir ? this.state.grid.line(hero.pos, dir, this.state.grid.width + this.state.grid.height) : [];
    }
    const out: Pos[] = [];
    for (let y = 0; y < this.state.grid.height; y++) {
      for (let x = 0; x < this.state.grid.width; x++) {
        if (kind === 'placeSnowman' && manhattan(this.cursor, { x, y }) <= balance.actions.placeSnowman.attackRange) {
          this.rangeCells.push({ x, y });
        }
        if (manhattan(hero.pos, { x, y }) > 2) continue;
        if (actionAt(cloneForProbe(this.state), kind, { x, y }).ok) out.push({ x, y });
      }
    }
    return out;
  }

  setTargetHighlights(tiles: Pos[]): void {
    this.targets = tiles.map((p) => ({ ...p }));
    const { grid } = this.state;
    this.tileViews.forEach((view, i) => {
      const p = { x: i % grid.width, y: Math.floor(i / grid.width) };
      view.highlight(this.targets.some((target) => samePos(target, p)), 'target');
      view.highlight(this.rangeCells.some((cell) => samePos(cell, p)), 'selected');
    });
  }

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
      view.setTile(grid.get(i % grid.width, Math.floor(i / grid.width)));
    });
  }

  private renderUnits(timeMs: number): void {
    const hero = getHero(this.state);
    if (hero) {
      if (!this.nutcrackerView) {
        this.nutcrackerView = new NutcrackerView(this, {
          tileToWorld: (p) => tileToScreen(p, this.isoLayout),
          spriteHeight: () => Math.max(76, this.isoLayout.tileHeight * 2.1),
        });
        this.unitLayer.add(this.nutcrackerView.getGameObject());
        this.nutcrackerView.setPosition(hero.pos);
      }
      this.nutcrackerView.moveTo(renderPosOf(hero));
      this.nutcrackerView.setFacing(facingOf(hero.dir));
    }

    const alive = new Set<string>();
    for (const unit of this.state.units) {
      if (unit.kind === 'nutcracker') continue;
      alive.add(unit.id);
      let view = this.unitViews.get(unit.id);
      if (!view) {
        view = new UnitView(this, unit, this.isoLayout, false);
        this.unitViews.set(unit.id, view);
        this.unitLayer.add(view.getGameObject());
      }
      const rp = renderPosOf(unit);
      view.place(unit, this.isoLayout, rp, timeMs);
      if (unit.kind === 'snowball') this.emitTrail(unit, rp, timeMs);
      else if (isMouseUnit(unit.kind)) this.stepSound(unit);
    }
    for (const [id, view] of this.unitViews.entries()) {
      if (!alive.has(id)) {
        this.unitViews.delete(id);
        this.trailMs.delete(id);
        this.lastStep.delete(id);
        view.playDeath();
      }
    }
    this.unitLayer.sort('depth');
  }

  /** Шаг мыши: один звук на начало каждого шага (а не на каждый кадр). */
  private stepSound(unit: Unit): void {
    if (!unit.move) return;
    const key = `${unit.move.from.x},${unit.move.from.y}>${unit.pos.x},${unit.pos.y}`;
    if (this.lastStep.get(unit.id) === key) return;
    this.lastStep.set(unit.id, key);
    audioManager.playMouseSfx('step');
  }

  /** След у кома: редкие мелкие вспышки снега (частиц немного, до 200 одновременно). */
  private emitTrail(unit: Unit, rp: Pos, timeMs: number): void {
    const last = this.trailMs.get(unit.id) ?? 0;
    if (timeMs - last < 70) return;
    this.trailMs.set(unit.id, timeMs);
    this.snowEffects.playSnowBurst(this.screenOf(rp), 2, 0xdff4ff);
  }

  private flashWarning(text: string, seconds = 2.4): void {
    if (!this.warning) return;
    this.tweens.killTweensOf(this.warning);
    this.warning.setText(text).setAlpha(1);
    this.tweens.add({ targets: this.warning, alpha: 0, delay: seconds * 1000, duration: 400 });
  }

  /** Звук, эффекты и отдача по событиям шага. */
  private playEvents(events: readonly GameEvent[]): void {
    const played = new Set<SfxKey>();
    for (const ev of events) {
      const key = SOUNDS[ev.type];
      if (key && !played.has(key)) {
        played.add(key);
        audioManager.playSfx(key);
      }
      switch (ev.type) {
        case 'hit': {
          const at = this.screenOf(ev.pos);
          const isKing = ev.kind === 'mouseKing';
          const isDouble = isKing && ev.damage >= 2;
          this.snowEffects.playSnowBurst(at, 14);
          audioManager.playMouseSfx('squeak');
          this.unitViews.get(ev.unitId)?.playHit(isDouble);
          if (isKing) {
            this.cameraCtrl.shake(4, 150);
            if (isDouble) this.snowEffects.playDoubleDamageFlash(at);
          }
          break;
        }
        case 'stunned':
          audioManager.playMouseSfx('slide');
          break;
        case 'snowballImpact':
          this.snowEffects.playSnowBurst(this.screenOf(ev.pos), 8);
          break;
        case 'snowmanThrow':
          this.unitViews.get(ev.unitId)?.playSnowmanThrow();
          this.snowEffects.playSnowballThrow(this.screenOf(ev.from), this.screenOf(ev.to), {
            arcHeight: 28,
            grow: false,
            duration: 220,
          });
          break;
        case 'melt':
          this.snowEffects.playMeltEffect(this.screenOf(ev.pos));
          break;
        case 'pushed':
          this.snowEffects.playIceSlideSparks(this.screenOf(ev.from), this.screenOf(ev.to));
          break;
        case 'heartLost': {
          this.cameraCtrl.shake(4, 150);
          const tree = this.findTree();
          if (tree) this.snowEffects.playHeartLostEffect(this.screenOf(tree));
          if (ev.remaining === 1) this.flashWarning(t('warning.lastHeart'));
          break;
        }
        case 'kingDown':
          this.snowEffects.playSnowBurst({ x: SCREEN_WIDTH / 2, y: 300 }, 24, 0xffe066);
          break;
        default:
          break;
      }
    }
  }

  private findTree(): Pos | null {
    const { grid } = this.state;
    for (let y = 0; y < grid.height; y++) {
      for (let x = 0; x < grid.width; x++) if (grid.get(x, y).kind === 'tree') return { x, y };
    }
    return null;
  }

  private onShutdown(): void {
    this.cancelPointer();
    this.input.off('pointerdown', this.onPointerDown, this);
    this.input.off('pointermove', this.onPointerMove, this);
    this.input.off('pointerup', this.onPointerUp, this);
    this.input.off('pointerupoutside', this.cancelPointer, this);
    this.input.off('gameout', this.cancelPointer, this);
    this.game.events.off(Phaser.Core.Events.BLUR, this.onBlur, this);
    this.game.canvas.removeEventListener('touchstart', this.onTouchStartCapture, true);
    this.game.canvas.removeEventListener('touchmove', this.onTouchMoveCapture, true);
    this.game.canvas.removeEventListener('touchend', this.onTouchEndCapture, true);
    this.game.canvas.removeEventListener('touchcancel', this.onTouchCancelCapture, true);
    this.input.keyboard?.off('keydown-ESC', this.onEscape);
    this.input.keyboard?.off('keydown', this.onKeyDown);
    this.input.keyboard?.off('keyup', this.onKeyUp);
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
    this.levelHint?.destroy();
    this.levelHint = null;
    this.warning = null;
    this.hud = undefined!;
    this.actionBar = undefined!;
  }
}
