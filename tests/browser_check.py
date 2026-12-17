# pyright: reportMissingImports=false
"""Drive the real page in headless Chromium (needs Playwright and a running server).

Usage: python tests/browser_check.py [base_url] [screenshot_dir]
"""

import sys

from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8017"
SHOTS = sys.argv[2] if len(sys.argv) > 2 else None
EXAMPLES = ["hello", "square", "triangle", "flower", "spiral", "tree"]


def run_and_finish(page):
    page.click("#run")
    page.wait_for_function("document.querySelector('#status').textContent.startsWith('Ran in')")
    page.fill("#speed", "8")
    page.dispatch_event("#speed", "input")
    page.wait_for_function("document.querySelector('#caption').textContent.startsWith('Finished')", timeout=60000)
    return page.text_content("#status")


def check_examples(page):
    for name in EXAMPLES:
        page.goto(f"{BASE}/?example={name}")
        print(f"{name}: {run_and_finish(page)}")
        if SHOTS:
            page.screenshot(path=f"{SHOTS}/{name}.png")


def check_engineer_and_verification(page):
    page.goto(f"{BASE}/?example=square&mode=engineer")
    run_and_finish(page)
    badges = page.locator("#verify .badge").all_text_contents()
    assert badges == ["PASS"] * 7, badges
    page.fill("#pred-x", "50")
    page.fill("#pred-y", "0")
    assert page.locator("#verify .badge").all_text_contents()[-1] == "FAIL"
    print("square verification: 7 PASS; wrong prediction: FAIL")
    if SHOTS:
        page.screenshot(path=f"{SHOTS}/engineer.png")


def check_failure_recovery(page):
    page.goto(f"{BASE}/?example=square")
    good = page.input_value("#source")
    page.fill("#source", good.replace("forward(160);", "forward(160)"))
    page.click("#run")
    page.wait_for_selector("#notice:not([hidden])")
    print("compile error notice:", page.text_content("#notice").splitlines()[0][:60])
    if SHOTS:
        page.screenshot(path=f"{SHOTS}/compile-error.png")
    page.fill("#source", good)
    run_and_finish(page)
    assert page.is_hidden("#notice")
    print("recovered after fixing the program")


def main():
    errors = []
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 1400, "height": 850})
        page.on("pageerror", lambda e: errors.append(str(e)))
        check_examples(page)
        check_engineer_and_verification(page)
        check_failure_recovery(page)
        browser.close()
    assert not errors, errors
    print("browser check: PASS")


if __name__ == "__main__":
    main()
