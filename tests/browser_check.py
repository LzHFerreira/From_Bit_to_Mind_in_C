# pyright: reportMissingImports=false
"""Drive the real studio in headless Chromium (needs Playwright and a running server).

Usage: python tests/browser_check.py [base_url] [screenshot_dir]
Covers the browser walkthrough in docs/engineering-orientation.md.
"""

import sys

from playwright.sync_api import Error as PlaywrightError
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8017"
SHOTS = sys.argv[2] if len(sys.argv) > 2 else None
RAN = "document.querySelector('#status').textContent.startsWith('Ran') && !document.querySelector('#run').ariaBusy"


def shot(page, name):
    if SHOTS:
        page.screenshot(path=f"{SHOTS}/{name}.png")


def key(page, name):
    """Press a studio shortcut with nothing focused (shortcuts are ignored while typing)."""
    page.evaluate("document.activeElement?.blur()")
    page.keyboard.press(name)


def wait_run(page):
    page.wait_for_function(RAN, timeout=20000)


def finish(page):
    page.fill("#speed", "8")
    page.dispatch_event("#speed", "input")
    if page.text_content("#play") in ("Play", "Resume") and page.is_enabled("#play"):
        page.click("#play")
    page.wait_for_function("document.querySelector('#play').disabled", timeout=60000)


def square_and_parameter(page):
    page.goto(BASE)  # 1 launch
    page.click("#gallery button[value=square]")  # 2 select
    page.click("#run")  # 3 execute
    wait_run(page)
    finish(page)  # 4 observe
    assert page.text_content("#caption") == "Finished: 9 instructions followed."
    shot(page, "1-wonder-square")
    page.fill("#knobs input[name=size]", "80")  # 5 change approved parameter; fill fires change, 6 runs
    wait_run(page)
    key(page, "Alt+3")
    page.wait_for_selector("#events button")
    assert "forward(80)" in page.text_content("#events")  # 7 changed result is the executed one
    print("1-7 square ran; size knob 80 re-ran it; recording shows forward(80)")


def playback_and_inspection(page):
    page.fill("#speed", "0")  # 1x, so the replay is still running when paused
    page.dispatch_event("#speed", "input")
    key(page, "r")  # replay
    page.wait_for_function("document.querySelector('#play').textContent === 'Pause'", timeout=2000)
    page.wait_for_timeout(200)
    key(page, " ")  # 8 pause
    page.wait_for_function("document.querySelector('#play').textContent === 'Resume'", timeout=2000)
    before = page.text_content("#current-title")
    key(page, "ArrowRight")  # 9 advance one operation
    page.wait_for_function(f"document.querySelector('#current-title').textContent !== {before!r}", timeout=2000)
    after = page.text_content("#current-title")
    assert before != after, (before, after)
    page.click("#events button:has-text('right(90)')")  # 10 inspect recorded state
    assert "heading" in page.text_content("#current") and page.locator("#overlay .arc").count() == 1
    print(f"8-10 paused; stepped to {after.strip()!r}; selected right(90) shows heading before/after")
    shot(page, "2-engineer-inspect")


def prediction(page):
    finish(page)
    page.fill("#pred-x", "50")  # 11 incorrect prediction
    page.wait_for_selector("#verify tr:has-text('Final x')")
    row = page.locator("#verify tr", has_text="Final x").text_content()
    assert "FAIL" in row, row  # 12 visible failure
    passes = page.locator("#verify .badge.pass").count()
    print(f"11-12 square checks PASS: {passes}; wrong final-x prediction row: {row.split('Final')[0].strip()}")
    shot(page, "3-verification")


def compile_failure(page):
    key(page, "Alt+2")
    good = page.input_value("#source")
    page.fill("#source", good.replace("forward(size);", "forward(size)"))  # 13
    page.focus("#source")
    page.keyboard.press("Control+Enter")
    page.wait_for_selector("#notice:not([hidden])")
    notice = page.text_content("#notice")
    assert "Line" in notice and page.locator("#gutter .fail").count() == 1
    shot(page, "4-compile-error")
    page.fill("#source", good)
    page.keyboard.press("Control+Enter")  # 14 back to success
    wait_run(page)
    assert page.is_hidden("#notice")
    print(f"13-14 compile error shown ({notice.splitlines()[-1][:50]!r}), fixed and re-ran")


def modes_and_keyboard(page):
    for combo, mode, code_visible in [("Alt+1", "wonder", False), ("Alt+2", "creator", True), ("Alt+3", "engineer", True)]:
        key(page, combo)  # 15
        assert page.get_attribute("body", "class") == mode and page.is_visible(".code") == code_visible
    key(page, "Alt+1")
    page.goto(f"{BASE}/?example=square&run=1")  # Play is disabled until there is a recording
    wait_run(page)
    reached = set()
    for _ in range(30):  # 16 every essential control is reachable with Tab
        page.keyboard.press("Tab")
        reached.add(page.evaluate("document.activeElement.id || document.activeElement.value || ''"))
    needed = {"run", "play", "step", "reset", "replay", "speed", "mode-wonder", "mode-creator", "mode-engineer", "square"}
    assert needed <= reached, needed - reached
    page.focus("#run")
    outline = page.evaluate("getComputedStyle(document.activeElement).outlineStyle")
    assert outline == "solid", outline
    print("15-16 modes switch by Alt+1/2/3; all controls reachable by Tab with a visible focus outline")


def responsiveness(page):
    page.goto(f"{BASE}/?example=tree&mode=creator")
    page.wait_for_selector("#knobs input[name=depth]")
    page.fill("#knobs input[name=depth]", "10")
    wait_run(page)
    page.fill("#speed", "8")
    page.dispatch_event("#speed", "input")
    gaps = page.evaluate("""() => new Promise((done) => { const t = []; let last = performance.now();
      const f = (now) => { t.push(now - last); last = now; t.length < 180 ? requestAnimationFrame(f) : done(t); };
      requestAnimationFrame(f); })""")
    heap0 = page.evaluate("performance.memory.usedJSHeapSize")
    for _ in range(50):
        key(page, "Home")
        key(page, "r")
    heap1 = page.evaluate("performance.memory.usedJSHeapSize")
    gaps.sort()
    print(f"tree depth 10 ({page.text_content('#status')}): frame gap median {gaps[90]:.1f} ms, "
          f"max {gaps[-1]:.1f} ms over 180 frames; heap {heap0 / 1e6:.1f} -> {heap1 / 1e6:.1f} MB after 50 reset+replay")
    shot(page, "5-tree-depth-10")


def main():
    errors = []
    with sync_playwright() as p:
        try:
            browser = p.chromium.launch()
        except PlaywrightError:  # no bundled Playwright browser offline: use installed Chrome
            browser = p.chromium.launch(channel="chrome")
        page = browser.new_page(viewport={"width": 1440, "height": 900})
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        for check in [square_and_parameter, playback_and_inspection, prediction, compile_failure, modes_and_keyboard, responsiveness]:
            check(page)
        browser.close()
    assert not errors, errors
    print("browser check: PASS")


if __name__ == "__main__":
    main()
