"""checks the round still finishes when localStorage throws (private mode) or is full"""
import pathlib
from playwright.sync_api import sync_playwright
URL = (pathlib.Path(__file__).resolve().parent.parent / "index.html").as_uri()
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width": 390, "height": 844}); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.add_init_script("Object.defineProperty(window,'localStorage',{get(){throw new Error('blocked')}})")
    pg.goto(URL + "?seed=5&speed=50"); pg.click("#startBtn")
    pg.wait_for_function("window.__lastResult", timeout=60000)
    print("note:", pg.inner_text("#boardNote"), "| card src length:", len(pg.get_attribute("#cardImg", "src") or ""), "| errors:", errs or "none")
    assert "isn't saving scores" in pg.inner_text("#boardNote") and not errs

    # reading works but saving fails, like a full disk quota
    pg = b.new_page(viewport={"width": 390, "height": 844}); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.add_init_script("Storage.prototype.setItem=function(){throw new DOMException('full','QuotaExceededError')}")
    pg.goto(URL + "?seed=5&speed=50"); pg.click("#startBtn")
    pg.wait_for_function("window.__lastResult", timeout=60000)
    note = pg.inner_text("#boardNote")
    print("full storage note:", note, "| errors:", errs or "none")
    assert "couldn't save" in note and "top 5" not in note, note
    assert pg.is_visible("#cardImg") and not errs
    b.close()
