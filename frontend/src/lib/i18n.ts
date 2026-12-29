import { messages } from '../locales/messages';

export const languages = { ko: '한국어', en: 'English', 'zh-CN': '简体中文' } as const;
export type Language = keyof typeof languages;
const storageKey = 'knutips.locale';
const stored = localStorage.getItem(storageKey);
export let language: Language = stored === 'en' || stored === 'zh-CN' ? stored : 'ko';
document.documentElement.lang = language;

export function setLanguage(next: Language) {
  localStorage.setItem(storageKey, next);
  language = next;
  document.documentElement.lang = next;
}

type Message = keyof typeof messages;
export function t(key: Message, value?: string | number): string {
  const text = language === 'ko' ? key : messages[key][language === 'en' ? 0 : 1];
  return value === undefined ? text : text.replace('{}', () => String(value));
}

export function shortDate(date: string) {
  if (language === 'ko') return date.slice(5).replace('-', '.');
  return new Intl.DateTimeFormat(language, { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(date));
}
