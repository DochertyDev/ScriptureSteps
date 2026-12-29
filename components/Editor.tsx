import { useLayoutEffect, useRef, useState } from 'react';
import { BIBLE_BOOKS, DEFAULT_MAX_VERSES_PER_CHAPTER } from '../constants';
import { chapterNumbers } from '../progress';
import { BibleBook, CurrentPlace, UserProgress } from '../types';
import { Chapters } from './Chapters';

export type View =
  | { kind: 'favorites' }
  | { kind: 'book'; book: BibleBook }
  | { kind: 'chapter'; book: BibleBook; chapter: number };
type Actions = { progress: UserProgress; update: (changes: Partial<UserProgress>) => void };
function toggle<T>(items: T[], value: T) {
  return items.includes(value) ? items.filter((item) => item !== value) : [...items, value];
}

function PlaceForm({
  progress,
  initial,
  save,
  close,
  update,
}: Actions & {
  initial: Extract<View, { kind: 'chapter' }>;
  save: (p: CurrentPlace) => void;
  close: () => void;
}) {
  const [book, setBook] = useState(initial.book);
  const [number, setNumber] = useState(String(initial.chapter));
  const chapter = Number(number);
  const { id } = book;
  const place = progress.currentPlace;
  const [verse, setVerse] = useState(
    place?.bookId === id && place.chapter === chapter ? String(place.verse) : '1',
  );
  function flip(field: 'completedChapters' | 'favoritedChapters') {
    const map = progress[field];
    update({ [field]: { ...map, [id]: toggle(map[id] ?? [], chapter).sort((a, b) => a - b) } });
  }
  const read = progress.completedChapters[id]?.includes(chapter);
  const favorite = progress.favoritedChapters[id]?.includes(chapter);
  return (
    <>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          save({ bookId: id, chapter, verse: Number(verse) });
        }}
      >
        <label>
          Book
          <select
            value={id}
            onChange={(e) => {
              setBook(BIBLE_BOOKS[e.target.selectedIndex]);
              setNumber('1');
              setVerse('1');
            }}
          >
            {BIBLE_BOOKS.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </label>
        <div className="fields">
          <label>
            Chapter
            <input
              type="number"
              required
              min="1"
              max={book.chapters}
              value={number}
              onChange={(e) => {
                setNumber(e.target.value);
                setVerse('1');
              }}
            />
          </label>
          <label>
            Verse
            <input
              type="number"
              required
              min="1"
              max={DEFAULT_MAX_VERSES_PER_CHAPTER}
              value={verse}
              onChange={(e) => setVerse(e.target.value)}
            />
          </label>
        </div>
        <nav>
          <button className="primary">Save place</button>
          <button type="button" onClick={close}>
            Cancel
          </button>
        </nav>
      </form>
      {Number.isInteger(chapter) && chapter >= 1 && chapter <= book.chapters && (
        <div className="actions">
          <nav>
            <button onClick={() => flip('completedChapters')}>
              {read ? '✓ Mark unread' : 'Mark read'}
            </button>
            <button onClick={() => flip('favoritedChapters')}>
              {favorite ? '★ Unfavorite chapter' : '☆ Favorite chapter'}
            </button>
          </nav>
          <small>Chapter marks and favorites save immediately.</small>
        </div>
      )}
    </>
  );
}

export function Editor({
  initial,
  progress,
  update,
  close,
}: Actions & { initial: View; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [history, setHistory] = useState([initial]);
  const view = history[history.length - 1];
  const open = (next: View) => setHistory([...history, next]);
  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  useLayoutEffect(() => {
    dialog.current?.querySelector('h2')?.focus();
    dialog.current?.scrollTo(0, 0);
  }, [view]);
  const { favoritedBooks, favoritedChapters, completedDates, completedChapters } = progress;
  function details(book: BibleBook) {
    const id = book.id;
    const count = completedChapters[id]?.length ?? 0;
    const full = count === book.chapters;
    function markBook() {
      const marks = { ...completedChapters };
      if (full) delete marks[id];
      else marks[id] = chapterNumbers(book);
      update({ completedChapters: marks });
    }
    return (
      <>
        <p>
          {count} of {book.chapters} chapters read. About {book.wordCount.toLocaleString()} words.
        </p>
        <nav>
          <button onClick={() => update({ favoritedBooks: toggle(favoritedBooks, id) })}>
            {favoritedBooks.includes(id) ? '★ Unfavorite book' : '☆ Favorite book'}
          </button>
          <button onClick={markBook}>{full ? 'Mark all unread' : 'Mark all read'}</button>
        </nav>
        {full && (
          <label>
            Completion date
            <input
              type="date"
              value={completedDates[id] ?? ''}
              onChange={(e) => {
                const dates = { ...completedDates };
                if (e.target.value) dates[id] = e.target.value;
                else delete dates[id];
                update({ completedDates: dates });
              }}
            />
          </label>
        )}
        <Chapters
          book={book}
          progress={progress}
          open={(chapter) => open({ kind: 'chapter', book, chapter })}
        />
      </>
    );
  }
  const favoriteBooks = BIBLE_BOOKS.filter((b) => favoritedBooks.includes(b.id));
  const favoriteChapters = BIBLE_BOOKS.flatMap((book) =>
    (favoritedChapters[book.id] ?? []).map((chapter) => ({ book, chapter })),
  );
  return (
    <dialog ref={dialog} aria-labelledby="editor-title" onCancel={close}>
      <div className="row">
        <h2 tabIndex={-1} id="editor-title">
          {view.kind === 'book'
            ? view.book.name
            : view.kind === 'chapter'
              ? 'Chapter details'
              : 'Favorites'}
        </h2>
        <button aria-label="Close" onClick={close}>
          ✕
        </button>
      </div>
      {history.length > 1 && (
        <button onClick={() => setHistory(history.slice(0, -1))}>‹ Back</button>
      )}
      {view.kind === 'favorites' && (
        <>
          {favoriteBooks.length + favoriteChapters.length === 0 && (
            <p>Open a book or chapter to add a favorite.</p>
          )}
          {favoriteBooks.length > 0 && <h3>Books ({favoriteBooks.length})</h3>}
          {favoriteBooks.map((book) => (
            <button key={book.id} onClick={() => open({ kind: 'book', book })}>
              {book.name}
            </button>
          ))}
          {favoriteChapters.length > 0 && <h3>Chapters ({favoriteChapters.length})</h3>}
          {favoriteChapters.map(({ book, chapter }) => (
            <button
              key={book.id + '-' + chapter}
              onClick={() => open({ kind: 'chapter', book, chapter })}
            >
              {book.name} {chapter}
            </button>
          ))}
        </>
      )}
      {view.kind === 'book' && details(view.book)}
      {view.kind === 'chapter' && (
        <PlaceForm
          progress={progress}
          initial={view}
          close={close}
          update={update}
          save={(currentPlace) => {
            update({ currentPlace });
            close();
            document.getElementById('place')?.focus();
            window.scrollTo(0, 0);
          }}
        />
      )}
    </dialog>
  );
}
