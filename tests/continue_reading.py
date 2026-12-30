"""Run python -B tests/continue_reading.py after npm run build."""
import json
import os
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread

from playwright.sync_api import expect, sync_playwright
from backup import KEY, SAMPLE, button, choose, download, stored
from concurrent_progress import BACKUP, hold_lock, release_lock
from keyboard_focus import BuildHandler

ACTION = 'Mark read & continue to Luke 9:1'


def check(browser, url, width, height):
    phone = width < 500
    ctx = browser.new_context(viewport=dict(width=width, height=height),
                              is_mobile=phone, has_touch=phone)
    page = ctx.new_page()
    page.set_default_timeout(5000)
    page.goto(url)
    expect(page.locator('.continue')).to_have_count(0)

    def restore(data):
        choose(page, data)
        button(page, 'Replace progress').click()
        expect(page.locator('dialog')).to_have_count(0)

    def screenshot(name):
        if folder := os.getenv('STEPS_SCREENSHOTS'):
            page.screenshot(path=Path(folder) / f'{width}-{name}.png')

    restore(BACKUP)
    page.reload()
    action = button(page, ACTION)
    expect(action).to_be_in_viewport(ratio=1)
    if phone:
        screenshot('place')
        action.tap()
    else:
        for _ in range(3):
            page.keyboard.press('Tab')
        expect(action).to_be_focused()
        screenshot('place')
        page.keyboard.press('Enter')
    expect(page.locator('h1')).to_have_text('Luke 9:1')
    expect(page.locator('#place')).to_be_focused()
    screenshot('saved')
    backup = download(page)
    result = backup['progress']
    assert result == dict(SAMPLE, lastUpdated=result['lastUpdated'],
                          completedChapters=dict(SAMPLE['completedChapters'], luk=list(range(1, 9))),
                          currentPlace=dict(bookId='luk', chapter=9, verse=1))
    restore(BACKUP)
    restore(backup)
    assert download(page) == backup

    # Revisit a read chapter. The next chapter is also read.
    restore(dict(BACKUP, progress=dict(SAMPLE, currentPlace=dict(bookId='luk', chapter=6, verse=1))))
    page.locator('.grid .current').click()
    dialog = page.get_by_role('dialog')
    button(dialog, 'Continue to Luke 7:1').press('Enter')
    expect(page.locator('h1')).to_have_text('Luke 7:1')
    assert json.loads(stored(page))['completedChapters'] == SAMPLE['completedChapters']

    for book, chapter, label, heading in [
        ('luk', 24, 'Mark read & continue to John 1:1', 'John 1:1'),
        ('rev', 22, 'Mark Revelation 22 read & finish', 'Revelation 22:1'),
    ]:
        place = dict(bookId=book, chapter=chapter, verse=1)
        restore(dict(BACKUP, progress=dict(SAMPLE, currentPlace=place)))
        button(page, 'Update place').click()
        verse = dialog.get_by_label('Verse', exact=True)
        verse.fill('176')
        expect(dialog.locator('.continue')).to_have_count(0)
        verse.fill('1')
        control = button(dialog, label)
        expect(control).to_be_in_viewport(ratio=1)
        screenshot(book)
        control.tap() if phone else control.press('Enter')
        expect(dialog).to_have_count(0)
        expect(page.locator('#place')).to_be_focused()
        expect(page.locator('h1')).to_have_text(heading)
        assert chapter in json.loads(stored(page))['completedChapters'][book]
    expect(page.locator('.continue')).to_have_count(0)

    restore(BACKUP)
    other = ctx.new_page()
    other.goto(url)
    button(other, 'Update place').click()
    other.get_by_label('Verse', exact=True).fill('16')
    hold_lock(page)
    button(other, 'Save place').click()
    page.wait_for_function('async () => (await navigator.locks.query()).pending.length === 1')
    action.click()
    page.wait_for_function('async () => (await navigator.locks.query()).pending.length === 2')
    release_lock(page)
    expect(page.locator('h1')).to_have_text('Luke 8:16')
    assert json.loads(stored(page))['completedChapters'] == SAMPLE['completedChapters']

    for fault in [
        'navigator.locks.request = () => Promise.reject(new Error("Lock failed"))',
        'Storage.prototype.setItem = () => { throw new DOMException("Full", "QuotaExceededError") }',
    ]:
        page.reload()
        before = stored(page)
        page.evaluate('() => { ' + fault + ' }')
        action.click()
        expect(page.get_by_role('alert')).to_be_visible()
        assert stored(page) == before
    page.reload()
    action.click()
    expect(page.locator('h1')).to_have_text('Luke 9:1')
    ctx.close()
    print(f'Continue reading passed at {width} × {height}')
if __name__ == '__main__':
    handler = partial(BuildHandler, directory=str(Path(__file__).resolve().parents[1] / 'dist'))
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=which('chromium'))
        for size in [(390, 844), (1440, 960)]:
            check(browser, f'http://127.0.0.1:{server.server_port}/', *size)
        browser.close()
        server.shutdown()
