import type { RunState } from '../game/RunState';
import type { ResultSceneData } from '../scenes/ResultScene';
import { storyText, type StoryKey } from '../i18n/story';

export const PROLOGUE: readonly StoryKey[] = ['story.prologue.1', 'story.prologue.2', 'story.prologue.3', 'story.prologue.4'];
export const ENDING: readonly StoryKey[] = ['story.ending.1', 'story.ending.2', 'story.ending.3'];
export const DEFEAT: readonly StoryKey[] = ['story.lose.1'];

export type StoryDestination =
  | { scene: 'GameScene'; run: RunState; inputLock?: boolean }
  | { scene: 'ResultScene'; result: ResultSceneData };

export interface StorySceneData {
  keys: readonly string[];
  destination: StoryDestination;
}

export function levelStory(key: string | null): string[] {
  return key && storyText(key) ? [key] : [];
}

/** Tracks a single sequence and permits its destination to be taken once. */
export class StoryFlow {
  private index = 0;
  private finished = false;
  readonly keys: readonly string[];

  constructor(keys: readonly string[], readonly destination: StoryDestination) {
    this.keys = keys.filter((key) => storyText(key) !== null);
  }

  current(): string | null { return this.keys[this.index] ?? null; }

  next(): StoryDestination | null {
    if (this.finished) return null;
    if (this.index + 1 < this.keys.length) { this.index++; return null; }
    return this.skip();
  }

  skip(): StoryDestination | null {
    if (this.finished) return null;
    this.finished = true;
    return this.destination;
  }
}
