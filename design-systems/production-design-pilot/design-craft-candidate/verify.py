from pathlib import Path
import os
import tempfile
from playwright.sync_api import sync_playwright

root = Path(__file__).parent
checks = 0
with tempfile.TemporaryDirectory(prefix="design-craft-") as screenshots, sync_playwright() as p:
    executable = os.environ.get("CHROMIUM_PATH")
    if not executable and Path("/usr/bin/chromium").exists():
        executable = "/usr/bin/chromium"
    browser = p.chromium.launch(executable_path=executable, args=["--no-sandbox"])
    for width in [390, 768, 1280]:
        page = browser.new_page(viewport={"width": width, "height": 900}, reduced_motion="reduce")
        errors = []
        external = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("request", lambda r: external.append(r.url) if r.url.startswith(("http:", "https:")) else None)
        page.set_content((root / "index.html").read_text(encoding="utf-8"))
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"); checks += 1
        for domain in ["shipping", "garden"]:
            a = page.locator(f"[data-case={domain}-baseline]")
            b = page.locator(f"[data-case={domain}-candidate]")
            for sel in [".answer", ".facts", ".source", ".result"]:
                assert a.locator(sel).inner_text() == b.locator(sel).inner_text(); checks += 1
            for specimen in [a, b]:
                buttons = specimen.get_by_role("button")
                initial = specimen.locator(".result").inner_text()
                buttons.nth(1).focus()
                page.keyboard.press("Enter")
                assert buttons.nth(1).get_attribute("aria-pressed") == "true" and specimen.locator(".result").inner_text() != initial; checks += 1
                assert buttons.nth(0).get_attribute("aria-pressed") == "false"; checks += 1
                buttons.nth(0).click()
                assert specimen.locator(".result").inner_text() == initial; checks += 1
                assert buttons.nth(0).bounding_box()["height"] >= 44; checks += 1
                assert specimen.locator(".result").evaluate("e=>getComputedStyle(e).animationName") == "none"; checks += 1
        assert not errors and not external; checks += 1
        target = Path(os.environ.get("CRAFT_SCREENSHOT_DIR", screenshots))
        target.mkdir(parents=True, exist_ok=True)
        page.screenshot(path=str(target / f"comparison-{width}.png"), full_page=True)
        page.close()
    page = browser.new_page(java_script_enabled=False, viewport={"width": 390, "height": 900})
    page.set_content((root / "index.html").read_text(encoding="utf-8"))
    assert page.get_by_text("Static decision reference").is_visible() and page.get_by_text("Seeds: example pack A", exact=False).is_visible(); checks += 1
    assert page.get_by_role("button").count() == 0; checks += 1
    browser.close()
print(f"PASS: {checks} scoped assertions across three viewport widths")
