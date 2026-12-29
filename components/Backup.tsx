import { useLayoutEffect, useRef, useState } from 'react';
import { downloadBackup, readBackup } from '../backup';
import { BIBLE_BOOKS } from '../constants';
import { withStorage } from '../storage';
import { readProgress, Snapshot } from '../progress';
import type { UserProgress } from '../types';

function summary(progress: UserProgress) {
  const place = progress.currentPlace;
  const book = BIBLE_BOOKS.find((b) => b.id === place?.bookId);
  return {
    'Your place': place && book ? book.name + ' ' + place.chapter + ':' + place.verse : 'None',
    'Chapters read': Object.values(progress.completedChapters).flat().length,
    'Favorite books': progress.favoritedBooks.length,
    'Favorite chapters': Object.values(progress.favoritedChapters).flat().length,
    'Completion dates': Object.keys(progress.completedDates).length,
  };
}

type Props = { restore: (value: UserProgress, preview: Snapshot, signal: AbortSignal) => Promise<boolean> };
type Preview = { name: string; progress: UserProgress; current: Snapshot };

export function Backup({ restore }: Props) {
  const pending = useRef<AbortController | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    return () => {
      element.close();
      trigger.current?.focus();
    };
  }, [preview]);

  async function choose(file: File) {
    setError('');
    setMessage('');
    setReading(true);
    try {
      const progress = await readBackup(file);
      setPreview({ name: file.name, progress, current: await withStorage(readProgress) });
    } catch (err) {
      setError(err instanceof Error && err.message && !(err instanceof SyntaxError)
        ? err.message : 'Cannot compare this backup with saved progress.');
    } finally {
      setReading(false);
    }
  }

  async function save() {
    setError('');
    setMessage('');
    try {
      const latest = await withStorage(readProgress);
      downloadBackup(latest.progress);
      if (preview && latest.raw !== preview.current.raw)
        setError('The download uses the latest copy. Cancel and reopen to refresh this comparison.');
    } catch {
      setError('Cannot save a backup. Check storage and your saved chapter and verse.');
    }
  }

  function cancel() {
    pending.current?.abort();
    pending.current = null;
    setPreview(null);
    setError('');
  }

  async function replace() {
    if (!preview || pending.current) return;
    const request = new AbortController();
    pending.current = request;
    try {
      await restore(preview.progress, preview.current, request.signal);
      cancel();
      setMessage('Progress restored in this browser.');
    } catch (err) {
      if (request.signal.aborted) return;
      pending.current = null;
      setError(err instanceof Error && !(err instanceof DOMException)
        ? err.message
        : 'Could not restore progress. Check browser storage and try again.');
    }
  }

  const incoming = preview && summary(preview.progress);
  return (
    <section className="transfer" aria-labelledby="backup-title">
      <div>
        <h3 id="backup-title">Take your progress with you</h3>
        <small>Saved only in this browser. Move a copy to another device with a backup file.</small>
        <div role="status">{reading ? 'Checking backup…' : message}</div>
        {!preview && error && <div role="alert">{error}</div>}
      </div>
      <input
        hidden
        ref={input}
        type="file"
        accept=".json,application/json"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) choose(file);
        }}
      />
      <nav aria-label="Progress backup">
        <button ref={trigger} aria-disabled={reading} onClick={() => !reading && input.current?.click()}>
          Restore from file
        </button>
        <button className="primary" onClick={save}>
          <svg aria-hidden="true" width="18" height="20" fill="none" stroke="currentColor"
            strokeWidth="1.6" strokeLinecap="round">
            <path d="M9 1v12m-5-5 5 5 5-5M2 14v4h14v-4"/>
          </svg>
          Save backup
        </button>
      </nav>
      {preview && incoming && (
        <dialog
          ref={dialog}
          aria-labelledby="restore-title"
          aria-describedby="replace-note"
          onCancel={cancel}
        >
          <small dir="auto">{preview.name}</small>
          <h2 id="restore-title">Restore progress?</h2>
          <table>
            <thead>
              <tr><td /><th scope="col">This browser</th><th scope="col">Backup</th></tr>
            </thead>
            <tbody>
              {Object.entries(summary(preview.current.progress)).map(([label, value]) => (
                <tr key={label}>
                  <th scope="row">{label}</th>
                  <td>{value}</td>
                  <td>{incoming[label as keyof typeof incoming]}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p id="replace-note">This will replace all progress in this browser. Changes won’t be merged.</p>
          <button className="save-copy" onClick={save}>Save current progress first</button>
          {error && <div role="alert">{error}</div>}
          <nav>
            <button onClick={cancel}>Cancel</button>
            <button className="primary" onClick={replace}>Replace progress</button>
          </nav>
        </dialog>
      )}
    </section>
  );
}
