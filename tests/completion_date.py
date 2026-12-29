"""Run python -B tests/completion_date.py against npm run build."""
import json
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread

from playwright.sync_api import expect, sync_playwright
from backup import KEY, button, download, stored
from keyboard_focus import BuildHandler


def enter(page, digits):
    date = page.get_by_label('Completion date')
    date.click(position={'x': 20, 'y': 22})  # en-US month segment
    before = stored(page)
    for digit in digits:
        page.keyboard.press(digit)
        page.wait_for_timeout(160)
        assert stored(page) == before, (digit, date.input_value(), stored(page))
    return date


def saved(page, expected):
    page.wait_for_function(
        '([key, date]) => (JSON.parse(localStorage.getItem(key)).completedDates.gen ?? null) === date',
        arg=[KEY, expected],
    )
    page.reload()
    assert download(page)['progress']['completedDates'].get('gen') == expected
    button(page, 'Book details ›').click()
    expect(page.get_by_label('Completion date')).to_have_value(expected or '')


def partial_years(page, original):
    before = stored(page)
    for digits, keys in [
        ('021520', ['ArrowLeft', 'Tab', 'Tab', 'Tab']),
        ('021520', ['Enter', 'Tab']),
        ('02152', ['Shift', 'Control', 'ArrowLeft', 'ArrowRight']),
        ('0215202', ['Control', 'Shift', 'Tab', 'Tab']),
        ('02152025', ['Backspace', '2', '0', 'Alt', 'Tab']),
    ]:
        date = enter(page, digits)
        for key in keys:
            page.keyboard.press(key)
        # Tab can stay inside the native picker. Also exercise actual focus loss.
        page.locator("dialog .grid button").first.focus()
        expect(date).to_have_value(original or '')
        assert stored(page) == before, (digits, keys)
    saved(page, original)


def check(browser, url, width, height):
    ctx = browser.new_context(locale='en-US', viewport=dict(width=width, height=height),
                              is_mobile=width < 500)
    a, b = ctx.new_page(), ctx.new_page()
    ctx.set_default_timeout(5000)
    a.goto(url)
    button(a, 'Book details ›').click()
    button(a, 'Mark all read').click()
    date = enter(a, '03122024')
    date.blur()
    saved(a, '2024-03-12')
    partial_years(a, '2024-03-12')
    date = enter(a, '02152025')
    a.keyboard.press('Tab')
    expect(a.locator('dialog .grid button').first).to_be_focused()
    saved(a, '2025-02-15')

    for digits in ['02312025', '021520', '0']:
        date = enter(a, digits)
        date.blur()
        expect(date).to_have_value('2025-02-15')
        assert json.loads(stored(a))['completedDates'] == {'gen': '2025-02-15'}

    enter(a, '04012026')
    a.keyboard.press('Escape')
    expect(a.get_by_role('dialog')).not_to_be_visible()
    saved(a, '2025-02-15')
    button(a, 'Clear date').press('Enter')
    saved(a, None)
    partial_years(a, None)
    date = enter(a, '0215')
    date.blur()
    saved(a, None)
    enter(a, '02152025')
    a.keyboard.press('Tab')
    expect(a.locator('dialog .grid button').first).to_be_focused()
    saved(a, '2025-02-15')

    # Correct a partial year in place, including navigation before leaving.
    date = enter(a, '031520')
    for key in ['Backspace', '2', '0', '2', '6', 'Shift', 'Enter']:
        a.keyboard.press(key)
    date.blur()
    saved(a, '2026-03-15')

    # Whole-value changes from a native control bypass the key handlers.
    date = a.get_by_label('Completion date')
    date.fill('0020-02-15')
    date.blur()
    expect(date).to_have_value('2026-03-15')
    date.fill('2024-02-29')
    date.blur()
    saved(a, '2024-02-29')

    # The existing draft and a stale Clear date must both honor newer writes.
    b.goto(url)
    button(b, 'Book details ›').click()
    draft = enter(b, '04172026')
    enter(a, '06012026').blur()
    saved(a, '2026-06-01')
    draft.blur()
    expect(b.get_by_role('dialog')).to_contain_text('Review the latest')
    expect(b.get_by_label('Completion date')).to_have_value('2026-06-01')
    enter(a, '06122026').blur()
    saved(a, '2026-06-12')
    button(b, 'Clear date').click()
    expect(b.get_by_label('Completion date')).to_have_value('2026-06-12')
    assert json.loads(stored(a))['completedDates'] == {'gen': '2026-06-12'}
    ctx.close()
    print(f'Keyboard date checks passed at {width} × {height}')


if __name__ == '__main__':
    handler = partial(BuildHandler, directory=str(Path(__file__).resolve().parents[1] / 'dist'))
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=which('chromium'))
        for size in [(1440, 960), (390, 844)]:
            check(browser, f'http://127.0.0.1:{server.server_port}/', *size)
        browser.close()
        server.shutdown()
