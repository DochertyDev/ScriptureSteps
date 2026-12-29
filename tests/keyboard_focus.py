"""After npm run build, run python tests/keyboard_focus.py with Playwright and Chromium."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread

from playwright.sync_api import expect, sync_playwright


class BuildHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check(page, url, width):
    page.goto(url)
    keys = page.keyboard
    page.locator('#search').focus()
    keys.type('Luke')
    keys.press('Tab')  # Testament
    keys.press('Tab')  # Luke
    row = page.locator('.entry')
    assert row.count() == 1 and row.evaluate('el => el === document.activeElement')

    for action in ['Cancel', 'Escape', 'Save place']:
        keys.press('Enter')
        page.locator('dialog .grid button').first.press('Enter')
        if action == 'Escape':
            keys.press('Escape')
        else:
            page.get_by_role('button', name=action, exact=True).press('Enter')
        page.wait_for_selector('dialog', state='detached')
        if action != 'Save place':
            assert row.evaluate('el => el === document.activeElement'), action
            expect(page.locator('h1')).to_have_text('Choose a place')

    def focused_at_top(label):
        focus = page.evaluate('''() => {
          const el = document.activeElement;
          const rect = el.getBoundingClientRect();
          return [el.innerText, Math.round(rect.top), rect.bottom <= innerHeight, scrollY];
        }''')
        print(width, label, focus)
        text, top, visible, scroll = focus
        return text == label and top >= 0 and visible and scroll == 0

    assert page.inner_text('h1') == 'Luke 1:1'
    saved = focused_at_top('Update place')
    keys.press('Tab')
    next_control = page.evaluate('document.activeElement.innerText')
    clear = page.get_by_role('button', name='Clear progress')
    page.once('dialog', lambda dialog: dialog.dismiss())
    clear.press('Enter')
    assert clear.evaluate('el => el === document.activeElement')
    assert page.inner_text('h1') == 'Luke 1:1'
    page.once('dialog', lambda dialog: dialog.accept())
    clear.press('Enter')
    expect(page.locator('h1')).to_have_text('Choose a place')
    reset = focused_at_top('Set your place')
    assert saved and next_control == 'View chapters' and reset, (saved, next_control, reset)


if __name__ == '__main__':
    build = Path(__file__).resolve().parents[1] / 'dist'
    handler = partial(BuildHandler, directory=str(build))
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=which('chromium'))
        for width, height in [(390, 844), (1440, 960)]:
            page = browser.new_page(viewport={'width': width, 'height': height}, is_mobile=width == 390)
            page.set_default_timeout(4000)
            check(page, f'http://127.0.0.1:{server.server_port}/', width)
            page.close()
        browser.close()
        server.shutdown()
