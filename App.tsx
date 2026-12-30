import { useLayoutEffect, useRef, useState } from 'react';
import { BIBLE_BOOKS } from './constants';
import { useProgress } from './progress';
import { Backup } from './components/Backup';
import { BookIndex } from './components/BookIndex';
import { ContinueReading } from './components/ContinueReading';
import { Chapters } from './components/Chapters';
import { Editor, View } from './components/Editor';
import { Progress } from './components/Progress';

export default function App() {
  const { progress, update, clear: clearProgress, restore, warning } = useProgress();
  const [view, open] = useState<View | null>(null);
  const placeButton = useRef<HTMLButtonElement>(null);
  const focusPlace = useRef(false);

  // Wait for the dialog to release focus and the saved place to render.
  useLayoutEffect(() => {
    if (view || !focusPlace.current) return;
    focusPlace.current = false;
    placeButton.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [progress, view]);

  const place = progress.currentPlace;
  const book = BIBLE_BOOKS.find((b) => b.id === place?.bookId) ?? BIBLE_BOOKS[0];
  const details = () => open({ kind: 'book', book });
  function browse() {
    document.querySelector('.index')?.scrollIntoView();
    document.getElementById('search')?.focus({ preventScroll: true });
  }
  async function clear() {
    if (
      window.confirm(
        'Clear all reading progress, dates, favorites and your saved place? This cannot be undone.',
      )
    ) {
      if (await clearProgress()) {
        placeButton.current?.focus({ preventScroll: true });
        window.scrollTo(0, 0);
      }
    }
  }
  return (
    <div className="wrap">
      <header>
        <div className="logo">
          <svg
            aria-hidden="true"
            width="31"
            height="31"
            viewBox="0 0 32 32"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
          >
            <path d="M2 6Q9 5 16 10Q23 5 30 6V25Q23 24 16 28Q9 24 2 25Z M16 10V28 M6 2L16 6L26 2 M22 8V19L25 16L28 18V7" />
          </svg>
          ScriptureSteps
        </div>
        <nav>
          <button onClick={browse}>Books</button>
          <button onClick={() => open({ kind: 'favorites' })}>Favorites</button>
        </nav>
      </header>
      {warning && <p role="alert">{warning}</p>}
      <main>
        <div className="hero">
          <div className="place">
            <div className="tag">
              <svg aria-hidden="true" width="15" height="20" viewBox="0 0 15 20">
                <path fill="currentColor" d="M1 1H14V19L7.5 14L1 19Z" />
              </svg>
              {place ? 'Your place' : 'Start tracking'}
            </div>
            <h1 className={!place || book.name.length > 7 ? 'long' : ''}>
              {place ? book.name + ' ' + place.chapter + ':' + place.verse : 'Choose a place'}
            </h1>
            <ContinueReading progress={progress} update={update}
              onSaved={() => placeButton.current?.focus()} />
            <nav>
              <button
                ref={placeButton}
                id="place"
                className={place ? undefined : 'primary'}
                onClick={() => open({ kind: 'chapter', book, chapter: place?.chapter ?? 1 })}
              >
                {place ? 'Update place' : 'Set your place'}
              </button>
              <button onClick={place ? details : browse}>
                {place ? 'View chapters' : 'Browse books'}
              </button>
            </nav>
          </div>
        </div>
        <div className="columns">
          <section>
            <div className="row">
              <h2>{book.name}</h2>
              <button onClick={details}>Book details ›</button>
            </div>
            <small>
              {progress.completedChapters[book.id]?.length ?? 0} of {book.chapters} chapters read
            </small>
            <Chapters
              book={book}
              progress={progress}
              open={(chapter) => open({ kind: 'chapter', book, chapter })}
            />
          </section>
          <Progress marks={progress.completedChapters} />
        </div>
        <Backup restore={restore} />
        <BookIndex progress={progress} open={(book) => open({ kind: 'book', book })} />
      </main>
      <footer className="row">
        Progress is stored only in this browser.<button onClick={clear}>Clear progress</button>
      </footer>
      {view && (
        <Editor initial={view} progress={progress} warning={warning}
          update={update} onPlaceSaved={() => { focusPlace.current = true; }} close={() => open(null)} />
      )}
    </div>
  );
}
