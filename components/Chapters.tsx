import { BibleBook, UserProgress } from '../types';
import { chapterNumbers } from '../progress';

type Props = { book: BibleBook; progress: UserProgress; open: (chapter: number) => void };
export function Chapters({ book, progress, open }: Props) {
  const place = progress.currentPlace;
  return (
    <>
      <div className="grid">
        {chapterNumbers(book).map((n) => {
          const done = progress.completedChapters[book.id]?.includes(n);
          const star = progress.favoritedChapters[book.id]?.includes(n);
          const current = book.id === place?.bookId && n === place.chapter;
          return (
            <button
              key={n}
              aria-current={current ? 'location' : undefined}
              aria-label={
                book.name +
                ' ' +
                n +
                (done ? ', read' : ', unread') +
                (current ? ', your place' : '') +
                (star ? ', favorite' : '')
              }
              className={[done && 'done', star && 'star', current && 'current']
                .filter(Boolean)
                .join(' ')}
              onClick={() => open(n)}
            >
              {n}
            </button>
          );
        })}
      </div>
      <small>✓ Read &nbsp; &nbsp; ▣ Your place &nbsp; &nbsp; ★ Favorite</small>
    </>
  );
}
