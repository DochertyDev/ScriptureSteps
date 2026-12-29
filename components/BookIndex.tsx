import { useState } from 'react';
import { BIBLE_BOOKS } from '../constants';
import { BibleBook, Testament, UserProgress } from '../types';
import { Meter } from './Progress';

const longest = Math.max(...BIBLE_BOOKS.map((b) => b.wordCount));
export function BookIndex({
  progress,
  open,
}: {
  progress: UserProgress;
  open: (book: BibleBook) => void;
}) {
  const [query, search] = useState('');
  const [filter, select] = useState('');
  const books = BIBLE_BOOKS.filter(
    (b) =>
      (!filter || b.testament === filter) &&
      b.name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <section className="index" aria-labelledby="index-title">
      <h2 id="index-title">Books</h2>
      <div className="filters">
        <input
          id="search"
          type="search"
          placeholder="Find a book"
          aria-label="Find a book"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <select aria-label="Testament" value={filter} onChange={(e) => select(e.target.value)}>
          <option value="">All books</option>
          {Object.values(Testament).map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </div>
      <p className="muted">
        Longer bars mean more words. Green shows how much you’ve read. Numbers count chapters.
      </p>
      {books.map((b) => {
        const count = progress.completedChapters[b.id]?.length ?? 0;
        const date = count === b.chapters && progress.completedDates[b.id];
        return (
          <button className="entry" key={b.id} onClick={() => open(b)}>
            <span className="name">
              {b.name}
              {progress.favoritedBooks.includes(b.id) && <span aria-label="Favorite"> ★</span>}
              {date && (
                <small>
                  Completed <time dateTime={date}>{date}</time>
                </small>
              )}
            </span>
            <span className="track">
              <span style={{ width: (b.wordCount / longest) * 100 + '%' }}>
                <Meter percent={(100 * count) / b.chapters} />
              </span>
            </span>
            <span className="words">{b.wordCount.toLocaleString()} words</span>
            <small>
              {count} / {b.chapters}
            </small>{' '}
            ›
          </button>
        );
      })}
      {!books.length && (
        <p role="status">
          No matching books.{' '}
          <button
            onClick={() => {
              search('');
              select('');
              document.getElementById('search')?.focus();
            }}
          >
            Show all books
          </button>
        </p>
      )}
    </section>
  );
}
