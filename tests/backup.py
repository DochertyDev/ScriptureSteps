"""After npm run build, run python tests/backup.py with Playwright and Chromium."""
import json
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread

from playwright.sync_api import expect, sync_playwright
from keyboard_focus import BuildHandler

KEY = 'scripture_steps_progress'
SAMPLE = {
    'completedChapters': {'gen': list(range(1, 51)), 'mat': list(range(1, 29)),
                          'mar': list(range(1, 17)), 'luk': list(range(1, 8))},
    'favoritedBooks': ['luk'],
    'favoritedChapters': {'luk': [2, 6]},
    'completedDates': {'gen': '2024-02-29'},
    'currentPlace': {'bookId': 'luk', 'chapter': 8, 'verse': 15},
    'lastUpdated': '2026-05-21T00:00:00.000Z',
}


def stored(page):
    return page.evaluate('k => localStorage.getItem(k)', KEY)


def button(page, name):
    return page.get_by_role('button', name=name, exact=True)


def download(page, name='Save backup'):
    with page.expect_download() as event:
        button(page, name).press('Enter')
    return json.loads(event.value.path().read_text())


def choose(page, data):
    with page.expect_file_chooser() as event:
        button(page, 'Restore from file').press('Enter')
    event.value.set_files({
        'name': 'ScriptureSteps-2026-06-18.json', 'mimeType': 'application/json',
        'buffer': data if isinstance(data, bytes) else json.dumps(data).encode(),
    })


def check(browser, url, width, height):
    options = dict(viewport={'width': width, 'height': height}, is_mobile=width < 500)
    source = browser.new_page(**options)
    page = browser.new_page(**options)
    for tab in (source, page):
        tab.set_default_timeout(4000)
        tab.goto(url)
        tab.wait_for_selector('#place')
    source.evaluate('([k,p]) => localStorage.setItem(k, JSON.stringify(p))', [KEY, SAMPLE])
    source.reload()
    expect(source.locator('h1')).to_have_text('Luke 8:15')
    backup = download(source)
    assert backup == {'format': 'ScriptureSteps', 'version': 1, 'progress': SAMPLE}
    empty = download(page)
    assert empty['progress']['currentPlace'] is None
    original = stored(page)
    choose(page, backup)
    dialog = page.get_by_role('dialog')
    expect(dialog).to_contain_text('None')
    expect(dialog).to_contain_text('101')
    assert stored(page) == original
    expect(button(page, 'Save current progress first')).to_be_focused()
    page.keyboard.press('Tab')
    expect(button(page, 'Cancel')).to_be_focused()
    page.keyboard.press('Tab')
    expect(button(page, 'Replace progress')).to_be_focused()
    page.keyboard.press('Enter')
    expect(page.locator('.transfer [role=status]')).to_contain_text('restored')
    page.reload()
    expect(page.locator('h1')).to_have_text('Luke 8:15')
    assert download(page) == backup
    assert json.loads(stored(page)) == SAMPLE
    assert page.locator('.stats').inner_text() == source.locator('.stats').inner_text()

    incoming = {**SAMPLE, 'currentPlace': dict(bookId='luk', chapter=14, verse=3),
                'completedChapters': {**SAMPLE['completedChapters'], 'luk': list(range(1, 13))},
                'favoritedBooks': ['luk', 'gen'], 'favoritedChapters': {'luk': [2, 6, 10]}}
    other = {**backup, 'progress': incoming}
    original = stored(page)
    for key in ['Escape', 'Cancel']:
        choose(page, other)
        expect(dialog).to_contain_text('Luke 14:3')
        expect(dialog).to_contain_text('Luke 8:15')
        assert dialog.evaluate('d => d.scrollWidth <= d.clientWidth')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert download(page, 'Save current progress first') == backup
        if key == 'Escape':
            page.keyboard.press(key)
        else:
            button(page, key).click()
        expect(dialog).not_to_be_visible()
        expect(button(page, 'Restore from file')).to_be_focused()
        assert stored(page) == original

    invalid = [b'{', b' ' * 1048577, None, {}, {**backup, 'version': 2},
               {**backup, 'format': 'Other'}, {**backup, 'progress': {}}]
    for change in [
        {'completedChapters': {'luk': [25]}}, {'completedChapters': {'luk': [2, 2]}},
        {'favoritedChapters': {'luk': [1.5]}}, {'favoritedBooks': ['__proto__']},
        {'completedDates': {'gen': '2025-02-29'}}, {'lastUpdated': 'yesterday'},
        {'currentPlace': dict(bookId='luk', chapter=0, verse=1)},
        {'currentPlace': dict(bookId='luk', chapter=1, verse=177)},
        {'currentPlace': dict(bookId='unknown', chapter=1, verse=1)},
    ]:
        invalid.append({**backup, 'progress': {**SAMPLE, **change}})
    for data in invalid:
        choose(page, data)
        expect(page.get_by_role('alert')).to_be_visible()
        expect(dialog).not_to_be_visible()
        assert stored(page) == original

    choose(page, other)
    expect(dialog).to_be_visible()
    page.evaluate("() => { Storage.prototype.setItem = () => { throw new DOMException('quota') } }")
    button(page, 'Replace progress').click()
    expect(dialog.get_by_role('alert')).to_be_visible()
    assert stored(page) == original
    page.reload()
    choose(page, other)
    expect(dialog).to_be_visible()
    page.evaluate('k => localStorage.removeItem(k)', KEY)
    button(page, 'Replace progress').click()
    expect(dialog.get_by_role('alert')).to_be_visible()
    assert stored(page) is None
    page.evaluate('([k,p]) => localStorage.setItem(k, JSON.stringify(p))', [KEY, SAMPLE])
    page.reload()
    choose(page, other)
    button(page, 'Replace progress').click()
    expect(dialog).not_to_be_visible()
    page.reload()
    assert download(page) == other
    expect(page.locator('h1')).to_have_text('Luke 14:3')
    choose(page, empty)
    button(page, 'Replace progress').click()
    expect(dialog).not_to_be_visible()
    page.reload()
    assert download(page) == empty
    page.close()
    source.close()
    print(f'Backup and restore passed at {width} × {height}')


if __name__ == '__main__':
    build = Path(__file__).resolve().parents[1] / 'dist'
    handler = partial(BuildHandler, directory=str(build))
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=which('chromium'))
        for size in [(390, 844), (1440, 960), (320, 568)]:
            check(browser, f'http://127.0.0.1:{server.server_port}/', *size)
        browser.close()
        server.shutdown()
