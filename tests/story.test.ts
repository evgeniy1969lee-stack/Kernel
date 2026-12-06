import { describe, expect, it } from 'vitest';
import { startRun, onRunFinished } from '../src/game/RunState';
import { storyText } from '../src/i18n/story';
import ru from '../src/i18n/ru/story.json';
import kz from '../src/i18n/kz/story.json';
import en from '../src/i18n/en/story.json';
import { DEFEAT, ENDING, levelStory, PROLOGUE, StoryFlow } from '../src/ui/storyFlow';

describe('story sequences', () => {
  it('defines four prologue, four between-level, three ending and one defeat cards', () => {
    expect(PROLOGUE).toEqual(['story.prologue.1', 'story.prologue.2', 'story.prologue.3', 'story.prologue.4']);
    for (let i = 1; i <= 4; i++) expect(levelStory(`story.between.${i}`)).toEqual([`story.between.${i}`]);
    expect(ENDING).toEqual(['story.ending.1', 'story.ending.2', 'story.ending.3']);
    expect(DEFEAT).toEqual(['story.lose.1']);
  });

  it('has matching, nonempty translations for all three languages', () => {
    const keys = Object.keys(ru).sort();
    expect(Object.keys(kz).sort()).toEqual(keys);
    expect(Object.keys(en).sort()).toEqual(keys);
    for (const lang of ['ru', 'kz', 'en'] as const) {
      for (const key of [...PROLOGUE, ...ENDING, ...DEFEAT, ...[1, 2, 3, 4].map(i => `story.between.${i}`)]) {
        expect(storyText(key, lang)?.trim()).toBeTruthy();
      }
    }
    expect(storyText('story.missing', 'ru')).toBeNull();
    expect(storyText('easterEgg.result', 'ru')).toBeNull();
    expect(levelStory(null)).toEqual([]);
    expect(levelStory('story.missing')).toEqual([]);
  });

  it('advances through cards and returns the same run once', () => {
    const run = startRun('story-test');
    const destination = { scene: 'GameScene' as const, run };
    const flow = new StoryFlow(PROLOGUE, destination);
    for (let i = 0; i < PROLOGUE.length; i++) {
      expect(flow.current()).toBe(PROLOGUE[i]);
      const next = flow.next();
      if (i < PROLOGUE.length - 1) expect(next).toBeNull();
      else expect(next).toBe(destination);
    }
    expect(flow.next()).toBeNull();
    expect(flow.skip()).toBeNull();
    expect(destination.run).toBe(run);
  });

  it('skips sequences and immediately continues for empty or missing keys', () => {
    const run = startRun('skip-test');
    const destination = { scene: 'GameScene' as const, run };
    const flow = new StoryFlow(PROLOGUE, destination);
    expect(flow.skip()).toBe(destination);
    expect(flow.skip()).toBeNull();
    for (const keys of [[], ['story.unknown']]) {
      const empty = new StoryFlow(keys, destination);
      expect(empty.current()).toBeNull();
      expect(empty.next()).toBe(destination);
      expect(empty.next()).toBeNull();
    }
  });

  it('passes the existing result without saving the run again', () => {
    const run = { ...startRun('finished-test'), status: 'won' as const, score: 42 };
    let writes = 0;
    const finish = onRunFinished(run, () => { writes++; return { qualified: false, available: true, records: [] }; });
    const result = { status: 'won' as const, score: finish.score, record: finish.record, recordsResult: finish.recordsResult };
    const destination = { scene: 'ResultScene' as const, result };
    const flow = new StoryFlow(ENDING, destination);
    expect(flow.skip()).toBe(destination);
    expect(destination.result).toBe(result);
    expect(flow.skip()).toBeNull();
    expect(writes).toBe(1);
  });
});
