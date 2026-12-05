import Phaser from 'phaser';
import { subscribeLanguage, t } from '../i18n/i18n';
import { getRecords, type AddRecordResult } from '../storage/records';
import { Button } from '../ui/Button';
import { RecordsTable } from '../ui/RecordsTable';
import { colors, layout, panel, typography } from '../ui/theme';

export interface ResultSceneData {
  status: 'won' | 'lost';
  score: number;
  record?: number;
  /** Snapshot returned by addRecord, supplied by the owner of the completed run. */
  recordsResult?: AddRecordResult;
}

function isResultSceneData(data: unknown): data is ResultSceneData {
  if (typeof data !== 'object' || data === null) return false;
  const result = data as Record<string, unknown>;
  if ((result.status !== 'won' && result.status !== 'lost')
    || typeof result.score !== 'number' || !Number.isSafeInteger(result.score) || result.score < 0) return false;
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

export class ResultScene extends Phaser.Scene {
  constructor() { super({ key: 'ResultScene' }); }

  create(data: unknown): void {
    this.sys.settings.data = {};
    if (!isResultSceneData(data)) { this.scene.start('MenuScene'); return; }
    const records = data.recordsResult ? data.recordsResult.records : getRecords();
    const validLegacyRecord = typeof data.record === 'number' && Number.isSafeInteger(data.record) && data.record >= 0
      ? data.record : undefined;
    const best = records[0]?.score ?? (data.recordsResult === undefined ? validLegacyRecord : undefined);
    const noticeKey = data.recordsResult === undefined ? undefined
      : !data.recordsResult.available ? 'records.unavailable'
        : data.recordsResult.qualified ? 'records.qualified' : 'records.notQualified';
    this.cameras.main.setBackgroundColor(colors.background);
    const frame = this.add.graphics();
    frame.fillStyle(panel.fill).fillRoundedRect(32, 40, 1216, 640, panel.radius);
    frame.lineStyle(panel.borderWidth, panel.border).strokeRoundedRect(32, 40, 1216, 640, panel.radius);
    const makeText = (x: number, y: number, size: number, color: string): Phaser.GameObjects.Text =>
      this.add.text(x, y, '', { fontFamily: typography.bodyFontFamily, fontSize: `${size}px`, color }).setOrigin(0.5);
    const title = makeText(layout.centerX, 105, typography.sizes.title, typography.color);
    const score = makeText(320, 240, typography.sizes.heading, typography.color);
    const record = makeText(320, 305, typography.sizes.body, typography.mutedColor);
    const notice = makeText(320, 365, typography.sizes.body, typography.color);
    new RecordsTable(this, 620, 190, records);
    const replay = new Button(this, { x: 460, y: 585, text: '', onClick: () => this.scene.start('IntroScene') });
    const menu = new Button(this, { x: 820, y: 585, text: '', onClick: () => this.scene.start('MenuScene') });
    const fit = (item: Phaser.GameObjects.Text, value: string, width: number): void => {
      item.setScale(1).setText(value);
      if (item.width > width) item.setScale(width / item.width, 1);
    };
    const refreshTexts = (): void => {
      fit(title, t(data.status === 'won' ? 'victory' : 'defeat'), 1100);
      fit(score, `${t('score')}: ${data.score}`, 510);
      fit(record, best === undefined ? '' : `${t('record')}: ${best}`, 510);
      fit(notice, noticeKey ? t(noticeKey) : '', 510);
      replay.setText(t('playAgain'));
      menu.setText(t('mainMenu'));
    };
    refreshTexts();
    const unsubscribe = subscribeLanguage(refreshTexts);
    const cleanup = (): void => {
      this.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanup);
      this.events.off(Phaser.Scenes.Events.DESTROY, cleanup);
      unsubscribe(); replay.destroy(); menu.destroy();
    };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
    this.events.once(Phaser.Scenes.Events.DESTROY, cleanup);
  }
}
