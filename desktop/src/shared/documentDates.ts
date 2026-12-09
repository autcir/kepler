// How the documents list and editor label dates: "Mar 4" (with the year when it isn't this year) and
// relative "Edited" times for the last day. Formatters are made once per language: building one per row cost ~50 µs, which
// made a 2,000-document list take ~200 ms per render.
import { locale, t } from './i18n';

const formats = new Map<string, Intl.DateTimeFormat>();

export function formatDate(value: number, now: number): string {
  const withYear = new Date(value).getFullYear() !== new Date(now).getFullYear();
  const at = locale(), id = `${at}|${withYear}`;
  let format = formats.get(id);
  if (!format) formats.set(id, format = new Intl.DateTimeFormat(at, { month: 'short', day: 'numeric', year: withYear ? 'numeric' : undefined }));
  return format.format(value);
}

export function since(value: number, now: number): string {
  const minutes = Math.floor((now - value) / 60000);
  if (minutes < 1) return t('time.justNow');
  if (minutes < 60) return t('time.ago', { age: t('time.ageM', { n: minutes }) });
  if (minutes < 24 * 60) return t('time.ago', { age: t('time.ageH', { n: Math.floor(minutes / 60) }) });
  return formatDate(value, now);
}
