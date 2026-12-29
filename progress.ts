import { useEffect, useRef, useState } from 'react';
import { BIBLE_BOOKS } from './constants';
import { BibleBook, UserProgress } from './types';

const key = 'scripture_steps_progress';
export const chapterNumbers = (book: BibleBook) =>
  Array.from({ length: book.chapters }, (_, i) => i + 1);
export const emptyProgress = (): UserProgress => ({
  completedChapters: {},
  favoritedChapters: {},
  favoritedBooks: [],
  completedDates: {},
  currentPlace: null,
  lastUpdated: new Date().toISOString(),
});

function load() {
  const progress = emptyProgress();
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return { progress, blocked: false };
    const saved = JSON.parse(raw);
    if (Array.isArray(saved.completedBookIds)) {
      for (const book of BIBLE_BOOKS) {
        if (saved.completedBookIds.includes(book.id))
          progress.completedChapters[book.id] = chapterNumbers(book);
      }
    } else {
      if (!saved.completedChapters || typeof saved.completedChapters !== 'object') throw Error();
      Object.assign(progress, saved);
      if (
        !Array.isArray(progress.favoritedBooks) ||
        !progress.favoritedChapters ||
        !progress.completedDates
      )
        throw Error();
      for (const map of [progress.completedChapters, progress.favoritedChapters]) {
        if (!Object.values(map).every(Array.isArray)) throw Error();
      }
    }
    return { progress, blocked: false };
  } catch {
    // Never replace a record that could not be read with an empty one.
    return { progress: emptyProgress(), blocked: true };
  }
}

export function useProgress() {
  const [{ progress, blocked }, setState] = useState(load);
  const [failed, setFailed] = useState(false);
  const stored = useRef<string | null>(null);
  useEffect(() => {
    if (blocked) return;
    try {
      const next = JSON.stringify(progress);
      if (next !== stored.current) localStorage.setItem(key, next);
      stored.current = next;
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [progress, blocked]);
  // Commit before displaying the replacement. A failed write leaves both copies intact.
  function restore(progress: UserProgress) {
    if (blocked || localStorage.getItem(key) !== stored.current)
      throw Error('Saved progress changed or is unreadable. Reload before restoring.');
    const next = JSON.stringify(progress);
    localStorage.setItem(key, next);
    stored.current = next;
    setFailed(false);
    setState({ progress, blocked: false });
  }
  function update(changes: Partial<UserProgress>) {
    const lastUpdated = new Date().toISOString();
    setState((old) => ({ ...old, progress: { ...old.progress, ...changes, lastUpdated } }));
  }
  return {
    progress,
    update,
    restore,
    warning: blocked
      ? 'Saved progress could not be read. It has been left untouched. Changes here will not be saved.'
      : failed
        ? 'Changes could not be saved in this browser.'
        : '',
  };
}

export function totals(books: BibleBook[], marks: UserProgress['completedChapters']) {
  let read = 0,
    words = 0,
    chapters = 0,
    finished = 0;
  for (const book of books) {
    const count = marks[book.id]?.length ?? 0;
    read += (book.wordCount / book.chapters) * count;
    words += book.wordCount;
    chapters += count;
    if (count === book.chapters) finished++;
  }
  return { read, words, chapters, finished, percent: (100 * read) / words };
}
