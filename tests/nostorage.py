"""checks the round still finishes when localStorage throws (private mode) or is full"""
import json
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

    # damaged saved scores: the round still shows its result and saves over the junk
    good = '{"p":1,"g":"C","m":5,"s":1,"d":"1 Dec","id":1}'
    cases = [("not json", 1), ('{"a":1}', 1), ("5", 1), ("[null]", 1), ('[{"p":"x"}]', 1), ("[null," + good + "]", 2)]
    pages = []
    for saved, rows in cases:  # start them all, then wait, so they run side by side
        pg = b.new_page(viewport={"width": 390, "height": 844}); errs = []
        pg.on("pageerror", lambda e, errs=errs: errs.append(str(e)))
        pg.add_init_script(f"localStorage.setItem('dropdesk.v1', {json.dumps(saved)})")
        pg.goto(URL + "?seed=5&speed=50"); pg.click("#startBtn")
        pages.append((saved, rows, pg, errs))
    bad = []
    for saved, rows, pg, errs in pages:
        try:
            pg.wait_for_function("!!window.__lastResult", timeout=60000)
        except Exception:
            bad.append(f"{saved}: no result, errors {errs[:1]}"); continue
        got, text = pg.locator("#board li").count(), pg.inner_text("#board") + pg.inner_text("#boardNote")
        if errs or got != rows or "undefined" in text or "NaN" in text or not pg.is_visible("#cardImg"):
            bad.append(f"{saved}: {got} rows, errors {errs[:1]}")
    print("damaged scores:", bad or "all fine")
    assert not bad
    b.close()
