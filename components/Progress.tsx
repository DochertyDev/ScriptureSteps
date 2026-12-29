import { BIBLE_BOOKS } from '../constants';
import { totals } from '../progress';
import { Testament, UserProgress } from '../types';

export function Meter({ percent }: { percent: number }) {
  return (
    <span className="meter" aria-hidden="true">
      <i style={{ width: percent + '%' }} />
    </span>
  );
}
export function Progress({ marks }: { marks: UserProgress['completedChapters'] }) {
  const all = totals(BIBLE_BOOKS, marks);
  return (
    <section className="stats" aria-label="Reading progress">
      <div className="row">
        <h2 aria-live="polite">{all.percent.toFixed(2)}%</h2> Bible read by word count
      </div>
      <Meter percent={all.percent} />
      <p>
        About {Math.round(all.read).toLocaleString()} of {all.words.toLocaleString()} words
      </p>
      {Object.values(Testament).map((t) => {
        const { percent } = totals(
          BIBLE_BOOKS.filter((book) => book.testament === t),
          marks,
        );
        return (
          <div key={t}>
            <div className="row">
              {t}
              <span>{percent.toFixed(2)}%</span>
            </div>
            <Meter percent={percent} />
          </div>
        );
      })}
      <small>
        {all.chapters.toLocaleString()} of 1,189 chapters &nbsp; / &nbsp; {all.finished} of{' '}
        {BIBLE_BOOKS.length} books
      </small>
      <details>
        <summary>How progress works</summary>Each chapter counts for an equal share of its book’s
        estimated words. Saving a verse doesn’t mark a chapter as read.
      </details>
    </section>
  );
}
