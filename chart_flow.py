"""Draws assets/flow.svg and .png (plus -dark versions): what reading the flippers is worth.

  node experiments/flow.js              # writes results/flow.json (about 12 minutes)
  node experiments/tell.js              # writes results/tell.json
  python chart_flow.py                  # writes the SVGs and PNGs into assets/

Top: the game's three bots and the best peeking strategy from the search, average profit on the 300 test seeds (301 to 600) that no search trained on.
Bottom: how soon the flippers' trades give away which way the drop is going.
"""
import json
import pathlib

from chart_attribution import FONT, THEMES, W, LEFT, RIGHT, money, render, text

THEMES = {k: dict(v, bar=v["hold"], call=v["flip"], quiet=v["grid"]) for k, v in THEMES.items()}


def svg(flow, tell, t):
    out = [text(LEFT, 24, "Drop Desk: the flippers give the drop away", t, size=15, color="ink", weight=600),
           text(LEFT, 43, "Average profit on 300 drops no strategy was tuned on.", t),
           text(LEFT, 59, "The bar covers one standard deviation either side.", t)]
    xmin, xmax = -200, 500
    x = lambda v: LEFT + (v - xmin) / (xmax - xmin) * (RIGHT - LEFT)
    bots = tell["bots"]
    rows = [("Desk bot", bots["deskBot"]),
            ("Tuned bot", bots["tunedBot"]),
            ("Flow bot: also reads the flippers", bots["flowBot"]),
            ("Knows the direction once the drop starts", flow["peekDrop"]["test"])]
    top, row = 86, 40
    for i, (name, m) in enumerate(rows):
        yy = top + i * row
        cy = yy + 14
        for v in range(xmin, xmax + 1, 100):
            out.append(f'<line x1="{x(v):.2f}" x2="{x(v):.2f}" y1="{cy - 11}" y2="{cy + 11}" stroke="{t["grid"]}"/>')
        out.append(f'<line x1="{x(0):.2f}" x2="{x(0):.2f}" y1="{cy - 11}" y2="{cy + 11}" stroke="{t["base"]}" stroke-width="1.5"/>')
        last = i == len(rows) - 1
        out.append(text(LEFT, yy, name, t, size=11.5, color="ink2" if last else "ink", weight=None if last else 600))
        out.append(text(RIGHT, yy, f"avg {money(m['profit'])}, lost {round(m['lose'] * 300)} of 300", t, size=11.5, color="ink", anchor="end"))
        a, b = x(max(xmin, m["profit"] - m["sd"])), x(min(xmax, m["profit"] + m["sd"]))
        dash = f' fill="none" stroke="{t["bar"]}" stroke-width="1.5" stroke-dasharray="3 2"' if last else f' fill="{t["bar"]}"'
        out.append(f'<rect x="{a:.2f}" y="{cy - 6}" width="{b - a:.2f}" height="12"{dash}/>')
        out.append(f'<circle cx="{x(m["profit"]):.2f}" cy="{cy}" r="5" fill="{t["surface"]}" stroke="{t["ink"]}" stroke-width="2"/>')
    y = top + len(rows) * row - 4
    for v in range(xmin + 100, xmax + 1, 100):
        out.append(text(x(v), y, money(v, sign=False), t, size=11, anchor="middle"))
    out.append(text(LEFT, y + 18, "The last row is a ceiling no player can reach: it's told the answer.", t, size=11))

    # bottom panel: how soon flipper trades call the direction
    y += 50
    out.append(text(LEFT, y, "How soon the flippers call it", t, size=13, color="ink", weight=600))
    out.append(text(LEFT, y + 17, "Net flipper trades since the drop began, tuned bot's prices, 300 drops.", t, size=11))
    lx, ly = LEFT, y + 38
    for key, label in (("call", "Pointed the right way"), ("quiet", "No flipper trades yet")):
        out.append(f'<rect x="{lx}" y="{ly - 9}" width="11" height="11" fill="{t[key]}"/>')
        out.append(text(lx + 16, ly, label, t, size=11))
        lx += 16 + len(label) * 5.6 + 14
    bx0, bx1 = LEFT + 70, RIGHT - 34
    bx = lambda n: bx0 + n / 300 * (bx1 - bx0)
    by = ly + 14
    shown = [r for r in tell["rows"] if r["seconds"] <= 5]
    for r in shown:
        out.append(text(LEFT, by + 11, f"{r['seconds']:g} s in", t, size=11))
        out.append(f'<rect x="{bx0:.2f}" y="{by}" width="{bx(r["right"]) - bx0:.2f}" height="14" fill="{t["call"]}"/>')
        out.append(f'<rect x="{bx(r["right"]):.2f}" y="{by}" width="{bx1 - bx(r["right"]):.2f}" height="14" fill="{t["quiet"]}"/>')
        out.append(text(RIGHT, by + 11, str(r["right"]), t, size=11, color="ink", anchor="end"))
        by += 22
    wrong = sum(r["wrong"] for r in tell["rows"])
    lines = [f"They pointed the wrong way {wrong} times. Flippers only trade when your",
             "price is wrong, so their side tells you which way it's wrong. The flow",
             "bot moves its prices $8 per net flipper buy while hype is live."]
    for i, s in enumerate(lines):
        out.append(text(LEFT, by + 14 + 15 * i, s, t, size=11))
    h = by + 14 + 15 * len(lines) + 4
    return "\n".join([f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {h}" width="{W}" height="{h}" {FONT}>',
                      f'<rect width="{W}" height="{h}" fill="{t["surface"]}"/>', *out, "</svg>"])


def main():
    root = pathlib.Path(__file__).resolve().parent
    load = lambda n: json.loads((root / "results" / n).read_text())
    flow, tell = load("flow.json"), load("tell.json")
    pngs = {}
    for mode, t in THEMES.items():
        sfx = "" if mode == "light" else "-dark"
        s = svg(flow, tell, t)
        (root / "assets" / f"flow{sfx}.svg").write_text(s, encoding="utf-8")
        pngs[str(root / "assets" / f"flow{sfx}.png")] = s
    render(pngs)


if __name__ == "__main__":
    main()
