import ru from './ru/ui.json';
import kz from './kz/ui.json';
import en from './en/ui.json';

export type Language = 'ru' | 'kz' | 'en';
export type TranslationKey = keyof typeof ru;

const translations: Record<Language, Record<TranslationKey, string>> = { ru, kz, en };
const storageKey = 'nutcracker.language';
const defaultLanguage: Language = 'ru';

function isLanguage(value: unknown): value is Language {
  return value === 'ru' || value === 'kz' || value === 'en';
}

function readLanguage(): Language {
  try {
    const saved = localStorage.getItem(storageKey);
    return isLanguage(saved) ? saved : defaultLanguage;
  } catch {
    return defaultLanguage;
  }
}

let language = readLanguage();
const listeners = new Set<(language: Language) => void>();

export function t(key: TranslationKey): string {
  // Fall back to Russian, then expose the key if a translation is missing.
  return translations[language][key] || translations.ru[key] || key;
}

export function getLanguage(): Language {
  return language;
}

export function setLanguage(next: Language): void {
  if (!isLanguage(next)) return;

  try {
    localStorage.setItem(storageKey, next);
  } catch {
    // The language still changes for this session if storage is unavailable.
  }

  if (language === next) return;
  language = next;
  for (const listener of listeners) listener(language);
}

export function subscribeLanguage(listener: (language: Language) => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
