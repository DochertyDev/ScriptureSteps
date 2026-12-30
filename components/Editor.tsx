import { useLayoutEffect, useRef, useState } from 'react';
import { BIBLE_BOOKS } from '../constants';
import { verseLimit } from '../verseLimits';
import { chapterNumbers, Edit } from '../progress';
import { BibleBook, CurrentPlace, UserProgress } from '../types';
import { ContinueReading } from './ContinueReading';
import { Chapters } from './Chapters';

export type View =
  | { kind: 'favorites' }
  | { kind: 'book'; book: BibleBook }
  | { kind: 'chapter'; book: BibleBook; chapter: number };
type Actions = { progress: UserProgress; update: (edit: Edit) => Promise<boolean> };
// Apply the selected state to the latest list, even if another tab already set it.
function select<T>(items: T[], value: T, selected: boolean) {
  if (items.includes(value) === selected) return items;
  return selected ? [...items, value] : items.filter((item) => item !== value);
}

function CompletionDate({ book, progress, update }: Actions & { book: BibleBook }) {
  const { id } = book;
  const saved = progress.completedDates[id];
  const clear = useRef<HTMLButtonElement>(null);
  const editingYear = useRef(false);
  const incomplete = useRef(false);
  const [invalid, setInvalid] = useState(false);

  function commit(value?: string) {
    return update((latest) => {
      if (latest.completedDates[id] !== saved ||
          latest.completedChapters[id]?.length !== book.chapters) return null;
      const dates = { ...latest.completedDates };
      if (value) dates[id] = value;
      else delete dates[id];
      return { completedDates: dates };
    });
  }

  // The native editor owns incomplete segments. An empty value can mean
  // "still typing", so only the explicit button may remove a saved date.
  return (
    <>
      <div className="row">
        <label htmlFor="completion-date">Completion date</label>
        {saved && (
          <button ref={clear} onClick={() => commit()}>Clear date</button>
        )}
      </div>
      <input
        id="completion-date"
        type="date"
        min="1000-01-01"
        max="9999-12-31"
        defaultValue={saved}
        onInput={(event) => {
          // Only for Tab navigation. Validity at blur decides whether to save.
          if (event.currentTarget.validity.rangeUnderflow) editingYear.current = true;
        }}
        onFocus={() => {
          editingYear.current = false;
          incomplete.current = false;
          setInvalid(false);
        }}
        onKeyDown={(event) => {
          const input = event.currentTarget;
          if (event.key === 'Escape') input.value = saved ?? '';
          // After a complete year Chromium can Tab to its picker icon instead
          // of leaving the field. Keep native navigation for partial segments.
          if (event.key === 'Tab' && !event.shiftKey && editingYear.current && input.validity.valid) {
            const next = input.closest('dialog')?.querySelector<HTMLButtonElement>('.grid button');
            if (next) {
              event.preventDefault();
              next.focus();
            }
          }
        }}
        onKeyUp={(event) => {
          // An unfinished segment such as month "0" can become "01" on blur.
          if (/^\d$/.test(event.key)) incomplete.current = !event.currentTarget.value;
        }}
        onBlur={async (event) => {
          const input = event.currentTarget;
          const value = input.value;
          if (clear.current && event.relatedTarget === clear.current) {
            input.value = saved ?? '';
            return;
          }
          // Native date inputs pad partial years ("20" becomes "0020").
          // The field's year bounds apply regardless of how focus moved.
          if (incomplete.current || !value || !input.validity.valid) {
            setInvalid(!!saved || !input.validity.valid);
            input.value = saved ?? '';
            return;
          }
          if (value !== saved && !(await commit(value)) && input.value === value)
            input.value = saved ?? '';
        }}
      />
      {invalid && <small role="status">Enter a complete date with a year from 1000 to 9999. No change saved.</small>}
    </>
  );
}

function PlaceForm({
  progress,
  initial,
  save,
  onSaved,
  close,
  update,
}: Actions & {
  initial: Extract<View, { kind: 'chapter' }>;
  onSaved: () => void;
  save: (p: CurrentPlace, original: CurrentPlace | null) => void;
  close: () => void;
}) {
  const [book, setBook] = useState(initial.book);
  const [number, setNumber] = useState(String(initial.chapter));
  const chapter = Number(number);
  const { id } = book;
  const [place] = useState(progress.currentPlace);
  const [verse, setVerse] = useState(
    place?.bookId === id && place.chapter === chapter ? String(place.verse) : '1',
  );
  function flip(field: 'completedChapters' | 'favoritedChapters') {
    const selected = !progress[field][id]?.includes(chapter);
    update((latest) => {
      const map = latest[field];
      const chapters = select(map[id] ?? [], chapter, selected);
      return { [field]: { ...map, [id]: [...chapters].sort((a, b) => a - b) } };
    });
  }
  const read = progress.completedChapters[id]?.includes(chapter);
  const favorite = progress.favoritedChapters[id]?.includes(chapter);
  return (
    <>
      {JSON.stringify(place) !== JSON.stringify(progress.currentPlace) && (
        <p role="alert">Your bookmark changed. Reopen the editor to review it before saving.</p>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          save({ bookId: id, chapter, verse: Number(verse) }, place);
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
              max={verseLimit(id, chapter)}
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
          {place?.bookId === id && place.chapter === chapter &&
            JSON.stringify(place) === JSON.stringify(progress.currentPlace) &&
            Number.isInteger(Number(verse)) && Number(verse) >= 1 && Number(verse) <= verseLimit(id, chapter) && (
              <ContinueReading progress={progress} update={update} onSaved={onSaved} />
            )}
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
  warning,
  onPlaceSaved,
  close,
}: Actions & { initial: View; warning: string; onPlaceSaved: () => void; close: () => void }) {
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
  const { favoritedBooks, favoritedChapters, completedChapters } = progress;
  function savedPlace() {
    onPlaceSaved();
    close();
  }
  function details(book: BibleBook) {
    const id = book.id;
    const count = completedChapters[id]?.length ?? 0;
    const full = count === book.chapters;
    function markBook() {
      update((latest) => {
        if (String(latest.completedChapters[id] ?? []) !== String(completedChapters[id] ?? []))
          return null;
        const marks = { ...latest.completedChapters };
        if (full) delete marks[id];
        else marks[id] = chapterNumbers(book);
        return { completedChapters: marks };
      });
    }
    return (
      <>
        <p>
          {count} of {book.chapters} chapters read. About {book.wordCount.toLocaleString()} words.
        </p>
        <nav>
          <button onClick={() => update((latest) => ({
            favoritedBooks: select(latest.favoritedBooks, id, !favoritedBooks.includes(id)),
          }))}>
            {favoritedBooks.includes(id) ? '★ Unfavorite book' : '☆ Favorite book'}
          </button>
          <button onClick={markBook}>{full ? 'Mark all unread' : 'Mark all read'}</button>
        </nav>
        {full && (
          <CompletionDate
            key={id + (progress.completedDates[id] ?? '')}
            book={book}
            progress={progress}
            update={update}
          />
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
      {warning && <p role="alert">{warning}</p>}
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
          onSaved={savedPlace}
          save={async (currentPlace, original) => {
            const saved = await update((latest) =>
              JSON.stringify(latest.currentPlace) === JSON.stringify(original)
                ? { currentPlace } : null,
            );
            if (saved) savedPlace();
          }}
        />
      )}
    </dialog>
  );
}
