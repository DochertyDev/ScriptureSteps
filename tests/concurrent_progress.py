"""Run python -B tests/concurrent_progress.py after npm run build."""
import json
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread

from playwright.sync_api import expect, sync_playwright
from backup import KEY, SAMPLE, button, choose, download, stored
from keyboard_focus import BuildHandler

BACKUP = dict(format='ScriptureSteps', version=1, progress=SAMPLE)


def hold_lock(page):
    page.evaluate("""key => new Promise(ready => {
      navigator.locks.request(key, () => new Promise(release => {
        window.release = release;
        ready();
      }));
    })""", KEY)


def release_lock(page):
    page.evaluate('key => { window.release(); return navigator.locks.request(key, () => {}); }', KEY)


def check(browser, url, width, height):
    ctx = browser.new_context(viewport=dict(width=width, height=height), is_mobile=width < 500)
    a, b = ctx.new_page(), ctx.new_page()
    for page in (a, b):
        page.set_default_timeout(5000)
        page.goto(url)
        page.wait_for_selector('#place')
        assert stored(page) is None

    # The initial Genesis grid in B is stale after A restores a Luke bookmark.
    choose(a, BACKUP)
    button(a, 'Replace progress').click()
    expect(a.locator('h1')).to_have_text('Luke 8:15')
    b.locator('.grid button').first.click()
    button(b, 'Mark read').click()
    expect(button(b, '✓ Mark unread')).to_be_visible()
    a.reload()
    expect(a.locator('h1')).to_have_text('Luke 8:15')
    latest = json.loads(stored(a))
    assert latest == SAMPLE

    # Both exports must include changes after rendering, even during preview.
    button(b, '☆ Favorite chapter').click()
    expect(button(b, '★ Unfavorite chapter')).to_be_visible()
    assert download(a)['progress']['favoritedChapters']['gen'] == [1]
    choose(a, BACKUP)
    dialog = a.get_by_role('dialog')
    expect(dialog.locator('tbody tr').nth(3).locator('td').first).to_have_text('3')
    button(b, '★ Unfavorite chapter').click()
    expect(button(b, '☆ Favorite chapter')).to_be_visible()
    before = stored(b)
    assert download(a, 'Save current progress first')['progress'] == json.loads(before)
    button(a, 'Replace progress').click()
    expect(dialog.get_by_role('alert')).to_contain_text('Progress changed')
    button(a, 'Cancel').click()
    assert stored(a) == before
    a.once('dialog', lambda d: d.accept())
    button(a, 'Clear progress').click()
    expect(a.get_by_role('alert')).to_contain_text('Review the latest')
    assert stored(a) == before

    # Hold the actual writer lock, queue restore, then cancel before it runs.
    choose(a, BACKUP)
    expect(dialog).to_be_visible()
    hold_lock(b)
    button(a, 'Replace progress').click()
    a.wait_for_function('async () => (await navigator.locks.query()).pending.length > 0')
    button(a, 'Cancel').click()
    release_lock(b)
    assert stored(a) == before
    button(b, 'Close').click()

    # Two simultaneous independent edits retain both chapter marks.
    for page, chapter in [(a, 9), (b, 10)]:
        page.locator('.grid button').nth(chapter - 1).click()
    hold_lock(a)
    for page in (a, b):
        button(page, 'Mark read').click()
    a.wait_for_function('async () => (await navigator.locks.query()).pending.length === 2')
    release_lock(a)
    assert json.loads(stored(a))['completedChapters']['luk'] == [*range(1, 8), 9, 10]
    for page in (a, b):
        button(page, 'Close').click()
        page.reload()
        button(page, 'Book details ›').click()

    # A stale bulk operation and bookmark cannot erase newer choices.
    button(a, 'Mark all read').click()
    expect(button(a, 'Mark all unread')).to_be_visible()
    a.get_by_label('Completion date').fill('2026-06-18')
    a.get_by_label('Completion date').blur()
    a.wait_for_function("k => JSON.parse(localStorage.getItem(k)).completedDates.luk", arg=KEY)
    button(b, 'Mark all read').click()
    expect(b.get_by_role('dialog').get_by_role('alert')).to_contain_text('Review the latest')
    button(b, '★ Unfavorite book').click()
    expect(button(b, '☆ Favorite book')).to_be_visible()
    for page in (a, b):
        button(page, 'Close').click()
        button(page, 'Update place').click()
    a.get_by_label('Verse', exact=True).fill('16')
    button(a, 'Save place').click()
    expect(a.locator('h1')).to_have_text('Luke 8:16')
    b.get_by_label('Verse', exact=True).fill('17')
    button(b, 'Save place').click()
    expect(b.get_by_role('dialog')).to_contain_text('Reopen the editor')
    saved = json.loads(stored(b))
    assert saved['currentPlace']['verse'] == 16 and saved['completedDates']['luk'] == '2026-06-18'
    assert saved['favoritedBooks'] == []
    button(b, 'Cancel').click()

    # Check both importer and ordinary editor boundaries.
    for book, chapter, verse, valid in [
        ('gen', 1, 31, True), ('gen', 1, 32, False), ('gen', 1, 176, False),
        ('psa', 119, 176, True), ('psa', 118, 176, False), ('gen', 51, 1, False),
    ]:
        place = dict(bookId=book, chapter=chapter, verse=verse)
        choose(a, {**BACKUP, 'progress': {**SAMPLE, 'currentPlace': place}})
        if valid:
            expect(dialog).to_be_visible()
            button(a, 'Cancel').click()
        else:
            expect(a.locator('.transfer [role=alert]')).to_be_visible()
            expect(dialog).not_to_be_visible()
        assert json.loads(stored(a)) == saved
    button(a, 'Update place').click()
    a.locator('dialog select').select_option('gen')
    verse = a.get_by_label('Verse', exact=True)
    verse.fill('176')
    button(a, 'Save place').click()
    assert verse.evaluate('el => el.validity.rangeOverflow')
    assert json.loads(stored(a)) == saved
    verse.fill('31')
    button(a, 'Save place').click()
    expect(a.locator('h1')).to_have_text('Genesis 1:31')
    a.reload()
    expect(a.locator('h1')).to_have_text('Genesis 1:31')
    ctx.close()
    print(f'Two-tab checks passed at {width} × {height}')


if __name__ == '__main__':
    handler = partial(BuildHandler, directory=str(Path(__file__).resolve().parents[1] / 'dist'))
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=which('chromium'))
        for size in [(390, 844), (1440, 960)]:
            check(browser, f'http://127.0.0.1:{server.server_port}/', *size)
        browser.close()
        server.shutdown()
