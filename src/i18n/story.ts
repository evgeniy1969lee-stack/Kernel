import ru from './ru/story.json';
import kz from './kz/story.json';
import en from './en/story.json';
import { getLanguage, type Language } from './i18n';

export type StoryKey = Exclude<keyof typeof ru, 'easterEgg.result'>;
const stories: Record<Language, Record<keyof typeof ru, string>> = { ru, kz, en };

export function storyText(key: string, language: Language = getLanguage()): string | null {
  if (!key.startsWith('story.') || !Object.prototype.hasOwnProperty.call(stories[language], key)) return null;
  const value = stories[language][key as StoryKey];
  return typeof value === 'string' && value.trim() ? value : null;
}
