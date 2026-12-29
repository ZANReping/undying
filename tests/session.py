"""Shared harness for the offline input and renderer tests."""
from pathlib import Path
import os
import sys
from playwright.sync_api import sync_playwright
from interactions import setup
import browser as fixture


def run(check, focus=None):
    path = Path(sys.argv[1]) if len(sys.argv) > 1 else fixture.ROOT / 'dist' / 'Undying.html'
    document = path.read_bytes()
    base = fixture.ENTRY
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),
                                     args=['--enable-unsafe-swiftshader'])
        for phone in (True, False):
            if ('--mobile' in sys.argv and not phone) or ('--desktop' in sys.argv and phone):
                continue
            fixture.ENTRY = base if not focus else base + '?trial=26&focus=' + focus
            page, errors = fixture.launch_page(browser, document, touch_gl=phone)
            assert not errors, errors
            page.set_default_timeout(12000)
            setup(page)
            check(page, phone)
            if focus:
                assert page.evaluate('!localStorage.length')
            assert not errors, errors
            page.close()
        browser.close()
    fixture.ENTRY = base


def shot(page, name):
    if '--shots' in sys.argv:
        page.screenshot(path=Path(sys.argv[1]).parent.parent / (name + '.png'))

