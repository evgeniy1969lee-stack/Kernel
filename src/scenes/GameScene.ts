import Phaser from 'phaser';
import balance from '../data/balance.json';
import { audioManager } from '../audio/AudioManager';
import { musicForLevel, SFX_KEYS, type SfxKey } from '../audio/keys';
import { buildSnowdrift, placeSnowman, pushToIce, rollSnowball, type ActionResult } from '../game/actions';
import type { Dir } from '../game/Grid';
import { getLevelDef } from '../game/LevelLoader';
import { applyTurn, onRunFinished, openLevel, startRun, type LevelSession, type RunState } from '../game/RunState';
import { addRecord } from '../storage/records';
import { endTurn, type TurnResult } from '../game/TurnManager';
import { hasPendingWaves } from '../game/waves';
import type { ActionKind, GameEvent, GameState, Pos, Unit, UnitKind } from '../game/types';
import { ActionBar } from '../ui/ActionBar';
import { HUD } from '../ui/HUD';
import { TutorialHints, type TutorialActionResult } from '../ui/TutorialHints';
import { LevelHint } from '../ui/LevelHint';
import { createMinerMouseTexture } from '../ui/easter/minerMouse';
import { createShanyrakTexture } from '../ui/easter/shanyrakTile';
import { PauseOverlay } from '../ui/PauseOverlay';
import { Button } from '../ui/Button';
import { subscribeLanguage, t, type TranslationKey } from '../i18n/i18n';
import { NutcrackerView } from '../ui/NutcrackerView';
import { TileView } from '../ui/TileView';
import { FIELD_AREA, ACTION_BUTTON_FIRST_X, ACTION_BUTTON_STEP, ACTION_BUTTON_Y, ACTION_BUTTON_WIDTH, ACTION_BUTTON_HEIGHT, layoutFor, tileAt, tileCenter, type Layout } from '../ui/layout';

// Слои сцены. NutcrackerView сам ставит себе depth 20 и остаётся поверх всего.
const DEPTH_TILES = 0;
const DEPTH_MARKS = 5;
const DEPTH_UNITS = 10;

const UNIT_COLORS: Record<UnitKind, number> = {
  nutcracker: 0xc0392b,
  snowman: 0xffffff,
  snowball: 0xdfeaf2,
  mouse: 0x8d8d8d,
  candleMouse: 0xd8a24a,
  minerMouse: 0x6d5a45,
  mouseKing: 0x7a3b8f,
};

const UNIT_LABELS: Record<UnitKind, TranslationKey> = {
  nutcracker: 'unit.nutcracker',
  snowman: 'unit.snowman',
  snowball: 'unit.snowball',
  mouse: 'unit.mouse',
  candleMouse: 'unit.candleMouse',
  minerMouse: 'unit.minerMouse',
  mouseKing: 'unit.mouseKing',
};

function samePos(a: Pos, b: Pos): boolean {
  return a.x === b.x && a.y === b.y;
}

/**
 * Игровая сцена: показывает текущий уровень, принимает выбор клеток и подсвечивает цели.
 * Правил здесь нет: ход считает TurnManager, исход и переходы — RunState.
 * События (this.events): 'tileSelected' (Pos), 'tileDeselected'.
 */
export class GameScene extends Phaser.Scene {
  private session!: LevelSession;
  private layout!: Layout;
  private tileViews: TileView[] = [];
  private tileLayer!: Phaser.GameObjects.Container;
  private markLayer!: Phaser.GameObjects.Container;
  private unitLayer!: Phaser.GameObjects.Container;
  private nutcrackerView: NutcrackerView | null = null;
  private selected: Pos | null = null;
  private targets: Pos[] = [];
  private inputEnabled = true;
  private processing = false;
  private action: ActionKind | null = null;
  private pendingPointer: { id: number; pos: Pos; action: ActionKind | null } | null = null;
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
  private pauseButton: Button | null = null;
  private unsubscribePauseLanguage: (() => void) | null = null;
  private unsubscribeUnitLanguage: (() => void) | null = null;
  private paused = false;
  private readonly onEscape = (event: KeyboardEvent): void => {
    if (event.repeat) return;
    if (this.paused) this.resumeGame();
    else this.openPause();
  };

  constructor() {
    super({ key: 'GameScene' });
  }

  /**
   * Запуск уровня. По умолчанию — текущий уровень забега (run) или новый забег.
   * state задаёт готовое состояние уровня (для тестов и отладки), волны тогда не спавнятся.
   */
  init(data?: { state?: GameState; run?: RunState; inputLock?: boolean }): void {
    const session = openLevel(data?.run ?? startRun());
    this.session = data?.state ? { ...session, state: data.state, turnBase: data.state } : session;
    this.selected = null;
    this.targets = [];
    this.inputEnabled = true;
    this.processing = data?.inputLock === true;
    this.action = null;
    this.pendingPointer = null;
    this.actionEvents = [];
    this.allowedActions = null;
    this.endTurnRestricted = false;
    this.tutorial = null;
    this.tutorialOperation = 0;
    this.paused = false;
    this.tileViews = [];
    this.nutcrackerView = null;
  }

  create(): void {
    audioManager.attachSoundManager(this.sound);
    audioManager.playMusic(musicForLevel(this.state.levelId));
    this.tileLayer = this.add.container(0, 0).setDepth(DEPTH_TILES);
    this.markLayer = this.add.container(0, 0).setDepth(DEPTH_MARKS);
    this.unitLayer = this.add.container(0, 0).setDepth(DEPTH_UNITS);

    this.input.on('pointerdown', this.onPointerDown, this);
    this.input.on('pointerup', this.onPointerUp, this);
    this.input.on('pointerupoutside', this.cancelPointer, this);
    this.input.on('gameout', this.cancelPointer, this);
    this.game.events.on(Phaser.Core.Events.BLUR, this.cancelPointer, this);
    this.events.once('shutdown', this.onShutdown, this);

    this.render();
    this.unsubscribeUnitLanguage = subscribeLanguage(() => this.renderUnits());
    this.hud = new HUD(this);
    this.actionBar = new ActionBar(this, action => this.selectAction(action), () => this.finishTurn());
    if (this.state.levelId === '1') {
      this.tutorial = new TutorialHints(this, { levelId: this.state.levelId, onComplete: () => this.refreshUI() });
    }
    if (this.state.levelId !== '1') {
      this.levelHint = new LevelHint(this, this.state.levelId);
    }
    this.pauseOverlay = new PauseOverlay(this, {
      onResume: () => this.resumeGame(),
      onMenu: () => this.scene.start('MenuScene'),
    });
    this.pauseButton = new Button(this, { x: 1130, y: 125, width: 180, height: 56,
      text: t('pauseButton'), onClick: () => this.openPause() });
    this.unsubscribePauseLanguage = subscribeLanguage(() => this.pauseButton?.setText(t('pauseButton')));
    this.input.keyboard?.on('keydown-ESC', this.onEscape);
    this.refreshUI();
    if (this.processing) this.unlockAfterTurn();
  }

  private get state(): GameState {
    return this.session.state;
  }

  /**
   * Заменяет состояние уровня и перерисовывает поле без пересоздания сцены.
   * Выделение снимается (с 'tileDeselected'), если клетка вышла за поле.
   * Переданный state не изменяется.
   */
  setState(state: GameState): void {
    this.session = { ...this.session, state };
    if (this.selected && !state.grid.inBounds(this.selected.x, this.selected.y)) {
      this.clearSelection();
    }
    this.render();
    if (this.hud && this.actionBar) this.refreshUI();
  }

  /** Выбранная клетка (копия) или null. */
  getSelectedTile(): Pos | null {
    return this.selected ? { ...this.selected } : null;
  }

  /** Снимает выделение; если оно было, эмитит 'tileDeselected'. */
  clearSelection(): void {
    if (!this.selected) return;
    this.selected = null;
    this.applyMarks();
    this.events.emit('tileDeselected');
  }

  /** Включает или блокирует выбор клеток (пауза, окна поверх поля). */
  setInputEnabled(enabled: boolean): void {
    this.inputEnabled = enabled;
    if (!enabled) this.cancelPointer();
    this.syncInput();
  }

  private syncInput(): void {
    this.actionBar?.setInputBlocked(!this.inputEnabled || this.paused || this.processing);
    this.tutorial?.setInputBlocked(!this.inputEnabled || this.paused);
  }

  private openPause(): void {
    if (this.paused || !this.pauseOverlay) return;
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
    if (action && (!this.inputEnabled || this.paused || this.processing || !this.actionAllowed(action))) return;
    this.cancelPointer();
    this.action = action;
    this.clearSelection();
    this.tutorial?.onActionSelected(action);
    this.setTargetHighlights(action ? this.validTargets(action) : []);
    this.events.emit('actionSelected', action);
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

  private tutorialResult(action: ActionKind, pos: Pos, before: GameState, result: ActionResult, eventId: string): TutorialActionResult | null {
    if (!result.ok) return null;
    if (action === 'pushToIce') {
      const target = before.units.find(unit => unit.kind === 'mouse' && samePos(unit.pos, pos));
      const moved = result.state.units.find(unit => unit.id === target?.id);
      if (!target || !moved || !result.state.grid.inBounds(moved.pos.x, moved.pos.y)) return null;
      const stunned = result.events.some(event => event.type === 'stunned' && event.unitId === target.id);
      return { eventId, action, success: true, targetKind: target.kind, targetId: target.id,
        destination: moved.pos, destinationKind: result.state.grid.get(moved.pos.x, moved.pos.y).kind === 'ice' ? 'ice' : 'other', stunned };
    }
    if (action === 'rollSnowball') {
      const hit = result.events.find(event => event.type === 'hit' && before.units.some(unit => unit.id === event.unitId && unit.kind === 'mouse'));
      if (!hit || hit.type !== 'hit') return null;
      return { eventId, action, success: true, targetKind: 'mouse', targetId: hit.unitId, hit: true };
    }
    return null;
  }

  private isTutorialTarget(action: ActionKind, pos: Pos, result: ActionResult | null): boolean {
    if (!this.tutorial?.getStep()) return true;
    if (!result) return false;
    const confirmed = this.tutorialResult(action, pos, this.state, result, 'preview');
    return !!confirmed && ((confirmed.action === 'pushToIce' && confirmed.destinationKind === 'ice' && confirmed.stunned)
      || (confirmed.action === 'rollSnowball' && confirmed.hit));
  }

  private directionTo(pos: Pos): Dir | null {
    const nut = this.state.units.find(unit => unit.kind === 'nutcracker');
    if (!nut) return null;
    const dx = pos.x - nut.pos.x;
    const dy = pos.y - nut.pos.y;
    if ((dx === 0) === (dy === 0)) return null;
    const dir: Dir = { dx: dx === 0 ? 0 : dx > 0 ? 1 : -1, dy: dy === 0 ? 0 : dy > 0 ? 1 : -1 };
    return this.state.grid.line(nut.pos, dir, this.state.grid.width + this.state.grid.height)
      .some(cell => samePos(cell, pos)) ? dir : null;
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
    const enabled = Object.fromEntries(actions.map(action => [action,
      this.actionAllowed(action) && this.validTargets(action).length > 0,
    ])) as Record<ActionKind, boolean>;
    this.hud.update(this.state, this.session.run.score);
    this.actionBar.update(this.state, {
      enabled, pushUsedThisTurn: this.state.pushUsedThisTurn,
      snowmenPlaced: this.state.units.filter(unit => unit.kind === 'snowman').length,
    });
    this.syncInput();
    this.actionBar.setEndTurnBlocked(this.endTurnRestricted || !!this.tutorial?.getStep() || this.state.status !== 'playing');
    this.setTargetHighlights(this.action ? this.validTargets(this.action) : []);
    if (this.tutorial) {
      const mouse = this.state.units.find(unit => unit.kind === 'mouse');
      const rect = (pos: Pos) => ({ x: this.layout.offsetX + pos.x * this.layout.tileSize,
        y: this.layout.offsetY + pos.y * this.layout.tileSize, width: this.layout.tileSize, height: this.layout.tileSize });
      this.tutorial.updateHighlights({ actions: {
        pushToIce: { x: ACTION_BUTTON_FIRST_X + 2 * ACTION_BUTTON_STEP - ACTION_BUTTON_WIDTH / 2, y: ACTION_BUTTON_Y - ACTION_BUTTON_HEIGHT / 2, width: ACTION_BUTTON_WIDTH, height: ACTION_BUTTON_HEIGHT },
        rollSnowball: { x: ACTION_BUTTON_FIRST_X - ACTION_BUTTON_WIDTH / 2, y: ACTION_BUTTON_Y - ACTION_BUTTON_HEIGHT / 2, width: ACTION_BUTTON_WIDTH, height: ACTION_BUTTON_HEIGHT },
      }, mouse: mouse ? rect(mouse.pos) : null });
    }
  }

  /**
   * Подсвечивает клетки-цели, которые передал вызывающий код (ActionBar).
   * Пустой массив снимает подсветку. Сцена сама цели не выбирает.
   */
  setTargetHighlights(tiles: Pos[]): void {
    this.targets = tiles.map((p) => ({ ...p }));
    this.applyMarks();
  }

  /**
   * Конец хода: TurnManager с уроном снеговика из balance и флагом ожидаемых волн,
   * затем resolveTurn. Кнопки здесь нет (её добавляет B3).
   */
  finishTurn(actionEvents: GameEvent[] = this.actionEvents): void {
    if (!this.inputEnabled || this.paused || this.processing || this.endTurnRestricted || this.tutorial?.getStep() || this.session.run.status !== 'running') return;
    this.processing = true;
    this.cancelPointer();
    this.actionBar.setInputBlocked(true);
    const result = endTurn(this.state, {
      snowmanDamage: balance.actions.placeSnowman.damage,
      hasPendingWaves: hasPendingWaves(this.state, this.session.def, this.session.carry),
    });
    this.playEvents(result.events);
    this.resolveTurn(result, actionEvents);
    this.actionEvents = [];
    this.unlockAfterTurn();
  }

  private unlockAfterTurn(): void {
    this.time.delayedCall(200, () => {
      this.processing = false;
      if (this.sys.isActive()) this.refreshUI();
    });
  }

  /**
   * Обрабатывает итог хода: счётчики забега, спавн волн, переход на следующий уровень
   * или экран результата. actionEvents — события действий игрока за ход.
   */
  resolveTurn(result: TurnResult, actionEvents: GameEvent[] = []): void {
    if (this.session.run.status !== 'running') return;
    const applied = applyTurn(this.session, result, actionEvents);

    if (applied.outcome === 'playing') {
      this.session = applied.session;
      this.actionBar.resetSelection();
      this.setState(applied.session.state);
      return;
    }

    if (applied.outcome === 'advance') {
      const next = applied.session.run;
      this.scene.restart({
        run: next,
        inputLock: true,
        storyAfter: this.session.def.storyAfter,
        storyBefore: getLevelDef(next.levelIndex).storyBefore,
      });
      return;
    }

    this.session = applied.session;
    audioManager.playSfx(applied.session.run.status === 'won' ? SFX_KEYS.victory : SFX_KEYS.defeat);
    audioManager.stopMusic();
    // Рекорд пишется здесь ровно один раз: onRunFinished защищён флагом finished.
    const finish = onRunFinished(applied.session.run, addRecord);
    if (finish.status === null) {
      this.scene.start('MenuScene');
      return;
    }
    this.scene.start('ResultScene', {
      status: finish.status,
      score: finish.score,
      record: finish.record,
      recordsResult: finish.recordsResult,
    });
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (!this.inputEnabled || this.paused || this.processing || this.pendingPointer) return;
    if (!pointer.wasTouch && pointer.button !== 0) return;
    // Phaser.Scale.FIT уже переводит координаты указателя в логические 1280×720.
    const pos = tileAt(pointer.x, pointer.y, this.layout);
    if (!pos) return;
    if (this.action) {
      if (!this.actionAllowed(this.action)) return;
      const result = this.tryAction(this.action, pos);
      if (!result?.ok || !this.isTutorialTarget(this.action, pos, result)) return;
    }
    this.pendingPointer = { id: pointer.id, pos, action: this.action };
  }

  private cancelPointer(): void {
    this.pendingPointer = null;
  }

  private onPointerUp(pointer: Phaser.Input.Pointer): void {
    const pending = this.pendingPointer;
    if (!pending || pending.id !== pointer.id) return;
    this.cancelPointer();
    if (!this.inputEnabled || this.paused || this.processing || pointer.wasCanceled
      || (!pointer.wasTouch && pointer.button !== 0) || this.action !== pending.action) return;
    const pos = tileAt(pointer.x, pointer.y, this.layout);
    if (!pos || !samePos(pos, pending.pos)) return;
    if (this.action) {
      const action = this.action;
      if (!this.actionAllowed(action)) return;
      const before = this.state;
      const result = this.tryAction(action, pos);
      if (!result?.ok || !this.isTutorialTarget(action, pos, result)) return;
      this.processing = true;
      this.actionEvents.push(...result.events);
      if (action === 'rollSnowball') audioManager.playSfx(SFX_KEYS.snowballRoll);
      if (action === 'pushToIce' && result.events.some(event => event.type === 'stunned')) {
        audioManager.playSfx(SFX_KEYS.iceSlide);
      }
      this.playEvents(result.events);
      const tutorialResult = this.tutorialResult(action, pos, before, result, `${this.session.run.runId}:${++this.tutorialOperation}`);
      if (tutorialResult) this.tutorial?.onActionResolved(tutorialResult);
      this.actionBar.resetSelection();
      this.setState(result.state);
      this.events.emit('actionResolved', { action, pos, before, result });
      this.processing = false;
      this.refreshUI();
      return;
    }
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
    this.input.off('pointerup', this.onPointerUp, this);
    this.input.off('pointerupoutside', this.cancelPointer, this);
    this.input.off('gameout', this.cancelPointer, this);
    this.game.events.off(Phaser.Core.Events.BLUR, this.cancelPointer, this);
    this.input.keyboard?.off('keydown-ESC', this.onEscape);
    this.unsubscribePauseLanguage?.();
    this.unsubscribePauseLanguage = null;
    this.unsubscribeUnitLanguage?.();
    this.unsubscribeUnitLanguage = null;
    this.pauseButton?.destroy();
    this.pauseButton = null;
    this.pauseOverlay?.destroy();
    this.pauseOverlay = null;
    this.tweens.killAll();
    this.nutcrackerView?.destroy();
    this.nutcrackerView = null;
    this.tileViews = [];
    this.shanyrakDecor?.destroy();
    this.shanyrakDecor = null;
    this.actionEvents = [];
    this.tutorial?.destroy();
    this.tutorial = null;
    this.levelHint?.destroy();
    this.levelHint = null;
    this.hud = undefined!;
    this.actionBar = undefined!;
  }

  private render(): void {
    const { grid } = this.state;
    this.layout = layoutFor(
      grid.width,
      grid.height,
      FIELD_AREA.width,
      FIELD_AREA.height,
      FIELD_AREA.x,
      FIELD_AREA.y,
    );
    this.renderTiles();
    this.renderDecor();
    this.renderUnits();
    this.applyMarks();
  }

  /**
   * Декоративный шанырак у камина: только отрисовка, на логику хода не влияет.
   * Клетка (0,0) — снег на уровнях 3 и 5, без препятствий.
   */
  private renderDecor(): void {
    const showDecor = this.state.levelId === '3' || this.state.levelId === '5';
    if (!showDecor) {
      this.shanyrakDecor?.destroy();
      this.shanyrakDecor = null;
      return;
    }
    const c = tileCenter({ x: 0, y: 0 }, this.layout);
    const size = this.layout.tileSize;
    if (!this.shanyrakDecor || !this.shanyrakDecor.scene) {
      this.shanyrakDecor = this.add.image(c.x, c.y, createShanyrakTexture(this)).setDepth(1);
    }
    this.shanyrakDecor.setPosition(c.x, c.y).setDisplaySize(size, size);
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
            new TileView(this, this.tileLayer, this.markLayer, this.layout, { x, y }, grid.get(x, y)),
          );
        }
      }
      return;
    }
    this.tileViews.forEach((view, i) => {
      const x = i % grid.width;
      const y = Math.floor(i / grid.width);
      view.setLayout(this.layout);
      view.setTile(grid.get(x, y));
    });
  }

  private renderUnits(): void {
    this.unitLayer.removeAll(true);
    const nutcracker = this.state.units.find((u) => u.kind === 'nutcracker');

    if (nutcracker) {
      if (!this.nutcrackerView) {
        this.nutcrackerView = new NutcrackerView(this, {
          // layout читается при каждом вызове, не кешируется
          tileToWorld: (p) => tileCenter(p, this.layout),
        });
      }
      this.nutcrackerView.setPosition(nutcracker.pos);
    } else if (this.nutcrackerView) {
      this.nutcrackerView.destroy();
      this.nutcrackerView = null;
    }

    for (const unit of this.state.units) {
      if (unit.kind === 'nutcracker') continue;
      this.unitLayer.add(this.makeUnitObject(unit));
    }
  }

  private makeUnitObject(unit: Unit): Phaser.GameObjects.Container {
    const c = tileCenter(unit.pos, this.layout);
    const r = this.layout.tileSize * 0.32;
    const body: Phaser.GameObjects.GameObject = unit.kind === 'minerMouse'
      ? this.add.image(0, 0, createMinerMouseTexture(this)).setDisplaySize(r * 2, r * 2)
      : this.add.circle(0, 0, r, UNIT_COLORS[unit.kind]).setStrokeStyle(2, 0x0b1626);
    const extra = unit.kind === 'snowball' && unit.size ? ` ${unit.size}` : ` ${unit.hp}`;
    const label = this.add
      .text(0, 0, t(UNIT_LABELS[unit.kind]) + extra, {
        fontSize: '14px',
        color: unit.kind === 'snowman' || unit.kind === 'snowball' ? '#0b1626' : '#ffffff',
        fontFamily: 'sans-serif',
      })
      .setOrigin(0.5);
    const parts: Phaser.GameObjects.GameObject[] = [body, label];
    if (unit.stunned > 0) {
      parts.push(
        this.add
          .text(r, -r, t('unit.stunned'), { fontSize: '16px', color: '#0b1626', fontFamily: 'sans-serif' })
          .setOrigin(0.5),
      );
    }
    const container = this.add.container(c.x, c.y, parts);
    container.setAlpha(unit.stunned > 0 ? 0.5 : 1);
    return container;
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
      hit: SFX_KEYS.snowballHit, melt: SFX_KEYS.snowdriftMelt,
      heartLost: SFX_KEYS.treeDamage, stunned: SFX_KEYS.stun, summon: SFX_KEYS.mouseSummon,
    };
    for (const event of events) {
      const key = sounds[event.type];
      if (key) audioManager.playSfx(key);
    }
  }
}
