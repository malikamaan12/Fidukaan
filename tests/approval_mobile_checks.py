"""Touch review smoke test. Pass a local preview URL. All order API calls use fixtures."""
import sys
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[1]


def snapshot_level(page):
    expect(page.locator("#imageSurface img")).to_be_visible()
    # Ignore transparent background and antialiased edges.
    return page.locator("#imageSurface img").evaluate("""img => {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        let sum = 0, count = 0;
        for (let i = 0; i < pixels.length; i += 4) {
            if (pixels[i+3] !== 255) continue;
            sum += Math.max(pixels[i], pixels[i+1], pixels[i+2]);
            count++;
        }
        return count ? sum / count : 0;
    }""")


def adjust_lighting(browser, base, lang, order):
    page = browser.new_page(viewport={"width": 375, "height": 812}, has_touch=True, is_mobile=True)
    staff = dict(order, id="test", customer="qa", total=12500, paid=2500, updated=0,
                 expires=4102444800000)
    customer = dict(id="qa", name=order["name"], contact="55550128")
    closed = dict(staff, id="closed", number="OLD", state="approved", paid=12500, expires=0)

    def respond(route):
        body = route.request.post_data_json
        action = body["action"]
        if action == "list":
            return route.fulfill(json={"orders": [staff, closed], "customers": [customer]})
        if action == "access":
            assert body == dict(action="access", id="test", version=1)
            return route.fulfill(json={"link": "fixture", "pin": "123456"})
        if action == "read":
            return route.fulfill(json=staff)
        if action == "file":
            return route.fulfill(path=ROOT / "tests/fixtures/tetrahedron.glb",
                                 content_type="model/gltf-binary")
        assert body == dict(action="lighting", id="test", index=1, version=1, model="a.glb", lighting=40)
        order["items"][1]["lighting"] = body["lighting"]
        order["version"] = 2
        return route.fulfill(json={"id": "test", "version": 2, "lighting": 40})

    page.route("**/api/approvals", respond)
    page.goto(f"{base}/site/approvals?admin=1&lang={lang}")
    expect(page.locator(".orderRow")).to_have_count(2)
    expect(page.locator(".orderRow").last.locator("[data-share]")).to_have_count(0)
    page.select_option("#paymentState", "due")
    page.tap('[data-state="pending"]')
    page.fill("#search", "٥٥٥٥٠١٢٨")
    expect(page.locator(".orderRow")).to_have_count(1)
    page.tap('[data-action="whatsapp"]')
    expect(page.locator("#phone")).to_have_value("+97455550128")
    page.tap("#cancel")
    page.tap(".openOrder")
    page.tap("#back")
    expect(page.locator("#search")).to_have_value("٥٥٥٥٠١٢٨")
    expect(page.locator("#paymentState")).to_have_value("due")
    expect(page.locator('[data-state="pending"]')).to_have_attribute("aria-pressed", "true")
    page.tap(".openOrder")
    slider = page.locator("[data-lighting]")
    save = page.locator("[data-save-lighting]")
    page.tap('.tabs [data-index="1"]')
    expect(slider).to_have_value("100")
    expect(save).to_be_disabled()
    page.tap("#photo")
    expect(slider).to_be_hidden()
    level = snapshot_level(page)
    assert 175 < level < 245, f"Unexpected default exposure: {level}"
    page.tap("#modelMode")
    slider.press("Home")
    expect(slider).to_have_value("25")
    page.tap("[data-light-default]")
    expect(slider).to_have_value("100")
    slider.fill("40")
    expect(save).to_be_enabled()
    page.tap("#photo")
    assert snapshot_level(page) < level - 40
    page.tap("#modelMode")
    save.tap()
    expect(page.locator("#message")).not_to_be_empty()
    assert order["version"] == 2
    page.tap('.tabs [data-index="0"]')
    expect(slider).to_have_value("100")
    page.tap('.tabs [data-index="1"]')
    expect(slider).to_have_value("40")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.close()


def review(browser, base, lang):
    page = browser.new_page(viewport={"width": 375, "height": 812}, has_touch=True,
                            is_mobile=True, reduced_motion="reduce")
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    item = dict(name="Vase", model="a.glb", photo="vase.webp", qty=1, width=90, height=200,
                depth=85, notes="")
    second = dict(item, name="Second item", photo="")
    order = dict(name="Review test", number="QA", revision=1, version=1, state="pending",
                 quotation=False, history=[], items=[item, second])
    adjust_lighting(browser, base, lang, order)

    def respond(route):
        body = route.request.post_data_json
        action = body["action"]
        if action == "unlock":
            return route.fulfill(json={"session": "fixture"})
        if route.request.headers.get("x-review-session") != "fixture":
            return route.fulfill(status=401, json={"error": "pinRequired"})
        if action == "read":
            return route.fulfill(json=order)
        if action == "file" and body["file"] == item["photo"]:
            return route.fulfill(path=ROOT / "public/site/shop-media/in-use/spiral-vase.webp",
                                 content_type="image/webp")
        if action == "file" and body["file"] == item["model"]:
            return route.fulfill(path=ROOT / "tests/fixtures/tetrahedron.glb",
                                 content_type="model/gltf-binary")
        raise AssertionError(action)

    page.route("**/api/approvals", respond)
    page.goto(f"{base}/site/approvals?lang={lang}#fixture")
    page.fill("#pin", "123456")
    page.tap("#unlock button")
    expect(page.locator("#nextReview")).to_be_visible(timeout=20000)
    expect(page.locator("#approve")).to_be_disabled()
    expect(page.locator("#quote")).to_have_count(0)
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.tap("#photo")
    expect(page.locator("#imageSurface img")).to_be_visible()
    if lang == "ar":
        # Exercise the window-filling fallback on browsers without native fullscreen.
        page.evaluate("Object.defineProperty(document, 'fullscreenEnabled', {value:false})")
    page.tap("#expandPreview")
    expect(page.locator("#reviewLightbox")).to_be_visible()
    assert page.evaluate("document.querySelector('main').inert")
    page.tap("#larger")
    assert page.locator("#imageSurface").evaluate("el=>el.classList.contains('magnified')")
    page.tap("#restoreView")
    page.tap("#modelMode")
    page.select_option("#angle", "top")
    page.set_viewport_size({"width": 812, "height": 375})
    page.tap("#expandPreview")
    expect(page.locator("#reviewLightbox")).to_have_count(0)
    page.set_viewport_size({"width": 375, "height": 812})
    page.tap("#nextReview")
    expect(page.locator("#approve")).to_be_enabled(timeout=20000)
    expect(page.locator("[data-lighting], [data-save-lighting]")).to_have_count(0)
    page.tap("#photo")
    expect(page.locator("#imageSurface img")).to_be_visible()
    expect(page.locator("#photoSource")).to_have_text(
        "3D snapshot" if lang == "en" else "لقطة من المجسم")
    level = snapshot_level(page)
    assert 110 < level < 165, f"Unexpected dimmed exposure: {level}"
    page.tap("#approve")
    expect(page.locator("#modal .primary")).to_be_visible()
    page.tap("#cancel")
    page.tap("#lock")
    expect(page.locator("#pin")).to_be_visible()
    expect(page.locator(".proofMedia")).to_have_count(0)
    assert not errors, errors
    page.close()


if __name__ == "__main__":
    url = sys.argv[1].rstrip("/")
    if urlsplit(url).hostname not in ("127.0.0.1", "localhost"):
        raise ValueError("Use a local preview")
    with sync_playwright() as playwright:
        chromium = playwright.chromium.launch(args=["--enable-unsafe-swiftshader"])
        for language in ("en", "ar"):
            review(chromium, url, language)
            print(f"Customer review passed ({language})")
        chromium.close()
