import { useEffect, useState } from 'react';
import { validProgress } from './backup';
import { BIBLE_BOOKS } from './constants';
import { key, withStorage } from './storage';
import { BibleBook, UserProgress } from './types';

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

export type Snapshot = { raw: string | null; progress: UserProgress };
export type Edit = (latest: UserProgress) => Partial<UserProgress> | null;

export function readProgress(raw = localStorage.getItem(key)): Snapshot {
  const progress = emptyProgress();
  if (raw === null) return { raw, progress };
  const saved = JSON.parse(raw);
  if (Array.isArray(saved.completedBookIds)) {
    for (const book of BIBLE_BOOKS) {
      if (saved.completedBookIds.includes(book.id))
        progress.completedChapters[book.id] = chapterNumbers(book);
    }
    if (saved.lastUpdated) progress.lastUpdated = saved.lastUpdated;
  } else {
    if (!saved.completedChapters) throw Error();
    Object.assign(progress, saved);
  }
  // Old versions allowed any verse up to 176. Let readers correct such a bookmark.
  if (!validProgress(progress, true)) throw Error();
  return { raw, progress };
}

const unreadable = 'Cannot read saved progress. The stored record has been left untouched.';
const changed = 'Progress changed in another tab. Review the latest progress and try again.';

function load() {
  try {
    return { ...readProgress(), warning: '' };
  } catch {
    return { raw: null, progress: emptyProgress(), warning: unreadable };
  }
}

// Every writer takes the same origin-wide lock. Never persist an initial render,
// a storage notification, or an entire stale UI snapshot as an ordinary edit.
export function useProgress() {
  const [state, setState] = useState(load);
  useEffect(() => {
    function notify(event: StorageEvent) {
      if (event.key !== null && event.key !== key) return;
      setState((old) => old.raw === event.newValue ? old : {
        ...old, warning: 'Progress changed in another tab. Reload to see the latest copy.',
      });
    }
    window.addEventListener('storage', notify);
    return () => window.removeEventListener('storage', notify);
  }, []);

  async function write(edit: Edit, preview?: Snapshot, signal?: AbortSignal) {
    return withStorage(async (current, commit) => {
      let latest: Snapshot;
      try {
        latest = readProgress(current);
      } catch {
        throw Error(unreadable);
      }
      if (preview && preview.raw !== latest.raw)
        throw Error('Progress changed. Cancel and open the backup again to compare the latest copy.');
      const changes = edit(latest.progress);
      if (!changes || (!preview && latest.raw === null && state.raw !== null)) {
        setState({ ...latest, warning: changed });
        return false;
      }
      // A stale "Mark read" may already have been satisfied by a restore.
      // Refresh this tab without changing the restored timestamp or record.
      if (!preview && JSON.stringify({ ...latest.progress, ...changes }) === latest.raw) {
        setState({ ...latest, warning: '' });
        return true;
      }
      const progress = preview
        ? { ...latest.progress, ...changes }
        : { ...latest.progress, ...changes, lastUpdated: new Date().toISOString() };
      if (!validProgress(progress, !preview && !('currentPlace' in changes)))
        throw Error('Check your reading progress and bookmark before saving.');
      const raw = JSON.stringify(progress);
      await commit(raw);
      setState({ raw, progress, warning: '' });
      return true;
    }, signal);
  }

  async function update(edit: Edit) {
    try {
      return await write(edit);
    } catch (err) {
      const warning = err instanceof Error && !(err instanceof DOMException) && err.message
        ? err.message : 'Changes could not be saved. Check browser storage and try again.';
      setState((old) => ({ ...old, warning }));
      return false;
    }
  }

  return {
    progress: state.progress,
    warning: state.warning,
    update,
    clear: () => update(() => localStorage.getItem(key) === state.raw ? emptyProgress() : null),
    restore: (backup: UserProgress, preview: Snapshot, signal: AbortSignal) =>
      write(() => backup, preview, signal),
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
