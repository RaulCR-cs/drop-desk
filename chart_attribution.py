"""Draws assets/attribution.svg and .png (plus -dark versions) from results/attribution.json.

  node experiments/attribution.js       # writes results/attribution.json (300 seeded rounds per strategy)
  python chart_attribution.py     # writes the SVGs and PNGs into assets/

The chart is plain SVG built from the numbers. Playwright turns it into PNGs, 440px wide at 3x.
Colours follow the game: bone and sea.
"""
import json
import pathlib

THEMES = {
    "light": dict(surface="#e0e2de", ink="#0f0f12", ink2="#4c5157", grid="#cdd1cc", base="#0f0f12",
                  hype="#0f0f12", flip="#5f7a85", hold="#a9b8be"),
    "dark": dict(surface="#111315", ink="#e0e2de", ink2="#a7aeb2", grid="#2c2622", base="#e0e2de",
                 hype="#e0e2de", flip="#99adb6", hold="#56656b"),
}
W, LEFT, RIGHT = 440, 16, 424
FONT = "font-family=\"Inter, 'Segoe UI', system-ui, sans-serif\""
PARTS = [("hype", "Spread from hypebeasts"), ("flip", "Lost to flippers"), ("hold", "Holding as price moved")]


def text(x, y, s, t, size=11.5, color="ink2", weight=None, anchor=None):
    extra = f' font-weight="{weight}"' if weight else ""
    extra += f' text-anchor="{anchor}"' if anchor else ""
    return f'<text x="{x:.2f}" y="{y:.2f}" font-size="{size}" fill="{t[color]}"{extra}>{s}</text>'


def money(v, sign=True):
    v = round(v)
    return ("−$" if v < 0 else "+$" if sign and v > 0 else "$") + f"{abs(v):,}"


def svg(data, t):
    xmin, xmax = -900, 300
    x = lambda v: LEFT + (v - xmin) / (xmax - xmin) * (RIGHT - LEFT)
    out = [text(LEFT, 24, "Drop Desk: where each strategy's profit goes", t, size=15, color="ink", weight=600),
           text(LEFT, 43, f"Average over {data['rounds']} seeded rounds. Bars right of zero earned money,", t),
           text(LEFT, 59, "bars left of it lost money. The dot is the average final profit.", t)]
    lx, ly = LEFT, 82
    for key, label in PARTS:
        out.append(f'<rect x="{lx}" y="{ly - 9}" width="11" height="11" fill="{t[key]}"/>')
        out.append(text(lx + 16, ly, label, t, size=11))
        lx += 16 + len(label) * 5.5 + 12
    top, row = 112, 52
    rows = data["results"]
    bottom = top + row * len(rows) - 14
    for v in range(xmin, xmax + 1, 300):
        out.append(f'<line x1="{x(v):.2f}" x2="{x(v):.2f}" y1="{top - 14}" y2="{bottom}" stroke="{t["grid"]}"/>')
        out.append(text(x(v), bottom + 16, money(v, sign=False), t, size=11, anchor="middle"))
    bars = []
    for i, r in enumerate(rows):
        y0 = top + i * row
        cy = y0 + 14
        bars.append(text(LEFT, y0, r["name"], t, size=12, color="ink", weight=600))
        bars.append(text(RIGHT, y0, f"avg {money(r['profit'])}", t, size=11.5, color="ink", anchor="end", weight=600))
        # earnings stack to the right of zero, losses stack to the left
        pos = neg = 0.0
        for key, _ in PARTS:
            v = r[key]
            if v >= 0:
                a, b = x(pos), x(pos + v); pos += v
            else:
                a, b = x(neg + v), x(neg); neg += v
            bars.append(f'<rect x="{a:.2f}" y="{cy - 8}" width="{max(b - a, 0.8):.2f}" height="16" fill="{t[key]}" stroke="{t["surface"]}" stroke-width="1"/>')
        bars.append(f'<circle cx="{x(r["profit"]):.2f}" cy="{cy}" r="5" fill="{t["surface"]}" stroke="{t["ink"]}" stroke-width="2"/>')
    out += bars
    out.append(f'<line x1="{x(0):.2f}" x2="{x(0):.2f}" y1="{top - 14}" y2="{bottom}" stroke="{t["base"]}" stroke-width="1.5"/>')
    out.append(text(LEFT, bottom + 38, "Holding loses more than flippers take in every strategy. Hypebeasts", t, size=11))
    out.append(text(LEFT, bottom + 53, "trade with the hype, so a market maker owes hoodies when the value", t, size=11))
    out.append(text(LEFT, bottom + 68, "jumps and holds them when a drop flops.", t, size=11))
    h = bottom + 80
    return "\n".join([f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {h}" width="{W}" height="{h}" {FONT}>',
                      f'<rect width="{W}" height="{h}" fill="{t["surface"]}"/>', *out, "</svg>"])


def render(svgs):
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        b = p.chromium.launch()
        for path, s in svgs.items():
            page = b.new_page(viewport={"width": W, "height": 300}, device_scale_factor=3)
            page.set_content(f"<!doctype html><meta charset='utf-8'><style>body{{margin:0}}svg{{display:block}}</style>{s}")
            page.locator("svg").screenshot(path=path)
            print("saved", path)
        b.close()


def main():
    root = pathlib.Path(__file__).resolve().parent
    data = json.loads((root / "results" / "attribution.json").read_text())
    pngs = {}
    for mode, t in THEMES.items():
        sfx = "" if mode == "light" else "-dark"
        s = svg(data, t)
        (root / "assets" / f"attribution{sfx}.svg").write_text(s, encoding="utf-8")
        pngs[str(root / "assets" / f"attribution{sfx}.png")] = s
    render(pngs)


if __name__ == "__main__":
    main()
