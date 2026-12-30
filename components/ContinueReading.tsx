import { useState } from 'react';
import { BIBLE_BOOKS } from '../constants';
import { Edit } from '../progress';
import { UserProgress } from '../types';
import { verseLimit } from '../verseLimits';

type Props = {
  progress: UserProgress;
  update: (edit: Edit) => Promise<boolean>;
  onSaved: () => void;
};

export function ContinueReading({ progress, update, onSaved }: Props) {
  const [pending, setPending] = useState(false);
  const place = progress.currentPlace;
  // Legacy bookmarks can exceed the real verse count. Require correction first.
  if (!place || place.verse > verseLimit(place.bookId, place.chapter)) return null;
  const { bookId, chapter, verse } = place;
  const index = BIBLE_BOOKS.findIndex((book) => book.id === bookId);
  const book = BIBLE_BOOKS[index];
  const next = chapter < book.chapters ? book : BIBLE_BOOKS[index + 1];
  const number = next === book ? chapter + 1 : 1;
  const read = progress.completedChapters[bookId]?.includes(chapter) ?? false;
  if (!next && read) return null;

  async function advance() {
    if (pending) return;
    setPending(true);
    const saved = await update((latest) => {
      const current = latest.currentPlace;
      const marks = latest.completedChapters;
      const chapters = marks[bookId] ?? [];
      if (current?.bookId !== bookId || current.chapter !== chapter ||
          current.verse !== verse || chapters.includes(chapter) !== read) return null;

      return {
        completedChapters: read ? marks : {
          ...marks, [bookId]: [...chapters, chapter].sort((a, b) => a - b),
        },
        currentPlace: next ? { bookId: next.id, chapter: number, verse: 1 } : current,
      };
    });
    setPending(false);
    if (saved) onSaved();
  }

  return (
    <button type="button" className="primary continue" aria-disabled={pending} onClick={advance}>
      {next
        ? (read ? 'Continue to ' : 'Mark read & continue to ') + next.name + ' ' + number + ':1'
        : 'Mark Revelation 22 read & finish'}
    </button>
  );
}
