import Phaser from 'phaser';
import { audioManager } from '../audio/AudioManager';
import { MUSIC_KEYS } from '../audio/keys';
import { startRun } from '../game/RunState';
import { subscribeLanguage, t } from '../i18n/i18n';
import type { AddRecordResult, RecordEntry } from '../storage/records';
import { Button } from '../ui/Button';
import { PROLOGUE } from '../ui/storyFlow';
import { cssColor } from '../ui/easter/minerMouse';
import { RecordsTable } from '../ui/RecordsTable';
import { SnowEffects } from '../ui/SnowEffects';
import { TEXTURE_KEYS } from '../ui/sprites/animationKeys';
import { colors, layout, panel, typography } from '../ui/theme';
import { playSnowFadeIn, transitionWithSnow } from '../ui/transitions';

export interface ResultSceneData {
  status: 'won' | 'lost';
  score: number;
  record?: { score: number; name: string } | undefined;
  /** Snapshot returned by addRecord, supplied by the owner of the completed run. */
  recordsResult?: AddRecordResult | undefined;
}

export function isResultSceneData(data: unknown): data is ResultSceneData {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return false;
  const result = data as Record<string, unknown>;
  if ((result.status !== 'won' && result.status !== 'lost')
    || typeof result.score !== 'number' || !Number.isSafeInteger(result.score) || result.score < 0) return false;
  if (result.record !== undefined) {
    if (typeof result.record !== 'object' || result.record === null || Array.isArray(result.record)) return false;
    const entry = result.record as Record<string, unknown>;
    if (typeof entry.score !== 'number' || !Number.isSafeInteger(entry.score) || entry.score < 0
      || typeof entry.name !== 'string') return false;
  }
  if (result.recordsResult === undefined) return true;
  const saved = result.recordsResult;
  if (typeof saved !== 'object' || saved === null) return false;
  const snapshot = saved as Record<string, unknown>;
  return typeof snapshot.qualified === 'boolean' && typeof snapshot.available === 'boolean'
    && Array.isArray(snapshot.records) && snapshot.records.length <= 5 && snapshot.records.every((entry: unknown) => {
      if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) return false;
      const item = entry as Record<string, unknown>;
      return typeof item.score === 'number' && Number.isSafeInteger(item.score) && item.score >= 0
        && (item.name === undefined || typeof item.name === 'string');
    });
}

export function resultView(data: ResultSceneData): {
  records: readonly RecordEntry[];
  best: number | undefined;
  noticeKey: 'records.unavailable' | 'records.qualified' | 'records.notQualified' | undefined;
} {
  const snapshot = data.recordsResult;
  const records = snapshot?.available ? snapshot.records : [];
  return {
    records,
    best: records[0]?.score,
    noticeKey: snapshot === undefined ? undefined : !snapshot.available ? 'records.unavailable'
      : snapshot.qualified ? 'records.qualified' : 'records.notQualified',
  };
}

export class ResultScene extends Phaser.Scene {
  constructor() { super({ key: 'ResultScene' }); }

  create(data: unknown): void {
    this.sys.settings.data = {};
    if (!isResultSceneData(data)) { this.scene.start('MenuScene'); return; }
    audioManager.attachSoundManager(this.sound);
    audioManager.playMusic(MUSIC_KEYS.result);
    const { records, best, noticeKey } = resultView(data);
    this.cameras.main.setBackgroundColor(colors.background);

    // Праздничный фон + мягкий падающий снег
    if (this.textures.exists(TEXTURE_KEYS.menuBg)) {
      this.add.image(layout.centerX, layout.centerY, TEXTURE_KEYS.menuBg).setDisplaySize(layout.width, layout.height).setAlpha(0.45);
    }
    const snowFx = new SnowEffects(this, true);
    if (data.status === 'won') {
      snowFx.playSnowBurst({ x: 360, y: 180 }, 18, 0xffe066);
      snowFx.playSnowBurst({ x: 920, y: 180 }, 18, 0xffe066);
    }

    const frame = this.add.graphics();
    frame.fillStyle(panel.fill, 0.92).fillRoundedRect(32, 40, 1216, 640, panel.radius);
    frame.lineStyle(3, panel.border).strokeRoundedRect(32, 40, 1216, 640, panel.radius);

    const makeText = (x: number, y: number, size: number, color: string): Phaser.GameObjects.Text =>
      this.add.text(x, y, '', { fontFamily: typography.bodyFontFamily, fontSize: `${size}px`, color }).setOrigin(0.5);
    const title = makeText(layout.centerX, 105, typography.sizes.title, data.status === 'won' ? '#ffe58f' : typography.color);
    const score = makeText(320, 240, typography.sizes.heading, typography.color);
    const record = makeText(320, 305, typography.sizes.body, typography.mutedColor);
    const notice = makeText(320, 365, typography.sizes.body, typography.color);
    const easter = makeText(320, 430, typography.sizes.body, cssColor(colors.accent));
    if (data.recordsResult?.available !== false) new RecordsTable(this, 620, 190, records);

    let starting = false;
    const replay = new Button(this, { x: 460, y: 585, text: '', onClick: () => {
      if (starting) return;
      starting = true;
      transitionWithSnow(this, () => {
        const run = startRun();
        this.scene.start('IntroScene', { keys: PROLOGUE, destination: { scene: 'GameScene', run } });
      });
    } });
    const menu = new Button(this, { x: 820, y: 585, text: '', onClick: () => {
      if (starting) return;
      starting = true;
      transitionWithSnow(this, () => this.scene.start('MenuScene'));
    } });

    const fit = (item: Phaser.GameObjects.Text, value: string, width: number): void => {
      item.setScale(1).setText(value);
      if (item.width > width) item.setScale(width / item.width, 1);
    };
    const refreshTexts = (): void => {
      fit(title, t(data.status === 'won' ? 'victory' : 'defeat'), 1100);
      fit(score, `${t('score')}: ${data.score}`, 510);
      fit(record, best === undefined ? '' : `${t('record')}: ${best}`, 510);
      fit(notice, noticeKey ? t(noticeKey) : '', 510);
      fit(easter, data.status === 'won' ? t('easter.result') : '', 510);
      replay.setText(t('playAgain'));
      menu.setText(t('mainMenu'));
    };
    refreshTexts();
    playSnowFadeIn(this);

    const unsubscribe = subscribeLanguage(refreshTexts);
    const cleanup = (): void => {
      this.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanup);
      this.events.off(Phaser.Scenes.Events.DESTROY, cleanup);
      snowFx.destroy();
      unsubscribe(); replay.destroy(); menu.destroy();
    };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
    this.events.once(Phaser.Scenes.Events.DESTROY, cleanup);
  }
}
