"""headless check: plays two scripted rounds on the same seed (tight vs sensible) and saves screenshots
   python tests/play.py            -> writes tests/out/*.png and prints results
"""
import sys, json, pathlib
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "tests" / "out"; OUT.mkdir(parents=True, exist_ok=True)
URL = (ROOT / "index.html").as_uri()
SEED = int(sys.argv[1]) if len(sys.argv) > 1 else 3

# policies run inside the page every 20 ms, like a player moving the sliders
TIGHT = "() => { game.setCtl('spread', 2); game.setCtl('lean', 0); }"
SENSIBLE = """() => { const s = game.round, ph = DD.phaseOf(Math.min(s.t, DD.TICKS-1));
  game.setCtl('spread', ph === 'drop' ? 26 : 10); game.setCtl('lean', -0.6 * s.inv); }"""

def play(page, policy, shots=None):
    page.evaluate(f"window.__pol = setInterval({policy}, 20)")
    page.click("#startBtn")
    if shots:
        page.wait_for_function("game.round.t > DD.DROP + 60", timeout=60000)
        page.screenshot(path=str(OUT / f"{shots}-drop.png"), full_page=False)
    page.wait_for_function("window.__lastResult && window.__lastResult.seed", timeout=120000)
    page.evaluate("clearInterval(window.__pol)")
    page.wait_for_timeout(800)
    r = page.evaluate("window.__lastResult")
    if shots:
        page.screenshot(path=str(OUT / f"{shots}-end-full.png"), full_page=True)
    return r

with sync_playwright() as p:
    b = p.chromium.launch()
    errors = []
    results = {}
    for name, vp, scheme in [("phone", {"width": 390, "height": 844}, "light"), ("laptop", {"width": 1366, "height": 900}, "dark")]:
        ctx = b.new_context(viewport=vp, device_scale_factor=2 if name == "phone" else 1, color_scheme=scheme)
        page = ctx.new_page()
        page.on("console", lambda m: m.type in ("error", "warning") and errors.append(f"{name}: {m.type}: {m.text}"))
        page.on("pageerror", lambda e: errors.append(f"{name}: pageerror: {e}"))
        page.goto(f"{URL}?seed={SEED}&speed=10"); page.wait_for_timeout(1000)
        page.screenshot(path=str(OUT / f"{name}-start.png"), full_page=False)
        tight = play(page, TIGHT)
        page.click("#againBtn"); page.wait_for_timeout(500)
        sens = play(page, SENSIBLE, shots=name)
        page.locator("#cardImg").screenshot(path=str(OUT / f"{name}-card.png"))
        board = page.evaluate("JSON.parse(localStorage.getItem('dropdesk.v1'))")
        results[name] = {"tight": tight, "sensible": sens, "board": board}
        ctx.close()
    b.close()

for name, r in results.items():
    for k in ("tight", "sensible"):
        x = r[k]; print(f"{name:6s} {k:8s} profit {x['profit']:8.1f} grade {x['grade']} maxInv {x['maxInv']:3d} hype {x['hype']:3d} flip {x['flip']:3d} | {x['lesson']}")
    print(f"{name:6s} board entries: {len(r['board'])}")
print("console errors/warnings:", errors or "none")
ok = all(r["tight"]["profit"] < r["sensible"]["profit"] for r in results.values()) and not errors
print("PASS" if ok else "FAIL"); sys.exit(0 if ok else 1)
