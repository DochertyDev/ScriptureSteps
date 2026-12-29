import { BIBLE_BOOKS } from './constants';
import { verseLimit } from './verseLimits';
import type { UserProgress } from './types';

const books = new Map(BIBLE_BOOKS.map((book) => [book.id, book]));
const format = 'ScriptureSteps';
const version = 1;

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function fields(value: Record<string, unknown>, keys: string[]) {
  return Object.keys(value).length === keys.length && keys.every((k) => Object.hasOwn(value, k));
}

function inRange(value: unknown, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= max;
}

function unique(value: unknown, valid: (item: unknown) => boolean) {
  return Array.isArray(value) && value.every(valid) && new Set(value).size === value.length;
}

function chapterMap(value: unknown) {
  return record(value) && Object.entries(value).every(([id, chapters]) => {
    const book = books.get(id);
    return book && unique(chapters, (n) => inRange(n, book.chapters));
  });
}

function validPlace(place: unknown, legacy: boolean) {
  if (place === null) return true;
  if (!record(place) || !fields(place, ['bookId', 'chapter', 'verse'])) return false;
  const book = typeof place.bookId === 'string' && books.get(place.bookId);
  return !!book && inRange(place.chapter, book.chapters) &&
    inRange(place.verse, legacy ? 176 : verseLimit(book.id, place.chapter));
}

function validDate(value: unknown, timestamp = false) {
  if (typeof value !== 'string') return false;
  const iso = timestamp ? value : value + 'T00:00:00.000Z';
  return !iso.startsWith('0000-') && Number.isFinite(Date.parse(iso)) &&
    new Date(iso).toISOString() === iso;
}

export function validProgress(p: unknown, legacy = false): p is UserProgress {
  return record(p) && fields(p, [
    'completedChapters', 'favoritedChapters', 'favoritedBooks',
    'completedDates', 'currentPlace', 'lastUpdated',
  ]) && chapterMap(p.completedChapters) && chapterMap(p.favoritedChapters) &&
    unique(p.favoritedBooks, (id) => typeof id === 'string' && books.has(id)) &&
    record(p.completedDates) && Object.entries(p.completedDates).every(
      ([id, date]) => books.has(id) && validDate(date),
    ) && validPlace(p.currentPlace, legacy) && validDate(p.lastUpdated, true);
}

export async function readBackup(file: File): Promise<UserProgress> {
  if (file.size > 1024 * 1024) throw Error('Choose a ScriptureSteps backup under 1 MB.');
  let data: unknown;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw Error('Could not read this file. Choose a ScriptureSteps JSON backup.');
  }
  if (!record(data) || data.format !== format || !fields(data, ['format', 'version', 'progress']))
    throw Error('Choose a backup saved by ScriptureSteps.');
  if (data.version !== version) throw Error('This backup version is unsupported.');
  if (!validProgress(data.progress)) throw Error('This backup contains invalid reading progress.');
  return data.progress;
}

export function downloadBackup(progress: UserProgress) {
  if (!validProgress(progress)) throw Error('Check your saved chapter and verse before saving a backup.');
  const json = JSON.stringify({ format, version, progress }, null, 2);
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'ScriptureSteps-' + new Date().toISOString().slice(0, 10) + '.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
