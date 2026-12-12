"""Draws assets/search.svg and .png (plus -dark versions): the strategy search before and after drops could flop.

  node experiments/search.js            # writes results/search.json (drops can flop)
  python chart_search.py                # writes the SVGs and PNGs into assets/

results/search-before.json is the same search run on the engine from before flops were added.
Every number on the chart is from the 300 test seeds (301 to 600), which the search never saw.
"""
import json
import pathlib

from chart_attribution import FONT, THEMES, W, LEFT, RIGHT, money, render, text

THEMES = {k: dict(v, bar=v["hold"], dot=v["flip"]) for k, v in THEMES.items()}


def svg(before, after, t):
    xmin, xmax = -200, 1800
    x = lambda v: LEFT + (v - xmin) / (xmax - xmin) * (RIGHT - LEFT)
    out = [text(LEFT, 24, "Drop Desk: a strategy search found a hole in the game", t, size=15, color="ink", weight=600),
           text(LEFT, 43, "Average profit on 300 drops the search never trained on.", t),
           text(LEFT, 59, "The bar covers one standard deviation either side.", t)]
    groups = [("Before: the drop always went up", before), ("After: about half of drops flop", after)]
    top, row, gap = 96, 40, 26
    y = top
    rows = []
    for title, d in groups:
        rows.append(("title", title, y)); y += 22
        for name, m in (("Desk bot", d["bot"]["test"]), ("Best the search found", d["found"]["test"])):
            rows.append(("row", (name, m), y)); y += row
        y += gap - 10
    bottom = y - gap + 4
    ticks = range(xmin, xmax + 1, 400)
    for v in ticks:
        out.append(text(x(v), bottom + 16, money(v, sign=False), t, size=11, anchor="middle"))
    for kind, val, yy in rows:
        if kind == "title":
            out.append(text(LEFT, yy, val, t, size=12, color="ink", weight=600))
            continue
        name, m = val
        lost = round(m["lose"] * 300)
        cy = yy + 14
        # grid and zero lines only beside the bar, so they never cross the labels
        for v in ticks:
            out.append(f'<line x1="{x(v):.2f}" x2="{x(v):.2f}" y1="{cy - 11}" y2="{cy + 11}" stroke="{t["grid"]}"/>')
        out.append(f'<line x1="{x(0):.2f}" x2="{x(0):.2f}" y1="{cy - 11}" y2="{cy + 11}" stroke="{t["base"]}" stroke-width="1.5"/>')
        out.append(text(LEFT, yy, name, t, size=11.5))
        out.append(text(RIGHT, yy, f"avg {money(m['profit'])}, lost {lost} of 300", t, size=11.5, color="ink", anchor="end"))
        a, b = x(max(xmin, m["profit"] - m["sd"])), x(min(xmax, m["profit"] + m["sd"]))
        out.append(f'<rect x="{a:.2f}" y="{cy - 6}" width="{b - a:.2f}" height="12" fill="{t["bar"]}"/>')
        out.append(f'<circle cx="{x(m["profit"]):.2f}" cy="{cy}" r="5" fill="{t["surface"]}" stroke="{t["ink"]}" stroke-width="2"/>')
    lines = ["Before the fix, the best strategy bought 30 hoodies ahead of the drop",
             "and sat on them. Once drops could flop, that bet stopped paying, and",
             "the search settled on plain market making: wide in the drop, leaning",
             "hard against inventory."]
    for i, s in enumerate(lines):
        out.append(text(LEFT, bottom + 40 + 15 * i, s, t, size=11))
    h = bottom + 40 + 15 * len(lines)
    return "\n".join([f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {h}" width="{W}" height="{h}" {FONT}>',
                      f'<rect width="{W}" height="{h}" fill="{t["surface"]}"/>', *out, "</svg>"])


def main():
    root = pathlib.Path(__file__).resolve().parent
    before = json.loads((root / "results" / "search-before.json").read_text())
    after = json.loads((root / "results" / "search.json").read_text())
    pngs = {}
    for mode, t in THEMES.items():
        sfx = "" if mode == "light" else "-dark"
        s = svg(before, after, t)
        (root / "assets" / f"search{sfx}.svg").write_text(s, encoding="utf-8")
        pngs[str(root / "assets" / f"search{sfx}.png")] = s
    render(pngs)


if __name__ == "__main__":
    main()
