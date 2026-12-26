"""draws assets/bluff.svg and .png (plus dark ones) from results/bluff.json

  node experiments/bluff.js      # about 10 minutes
  python chart_bluff.py

top is the most a bluffing pattern takes from each bot on drops 301 to 600.
bottom is one drop: each bot's middle price while the bluffer keeps flipping.
"""
import json
import pathlib

from chart_attribution import FONT, THEMES, W, LEFT, RIGHT, money, render, text

FROM, TO = 500, 740          # ticks shown below, 10 ticks = 1 s
NAMES = [("flow", "Flow bot: 5 second window"), ("short", "Flow bot: 2 second window"),
         ("long", "Flow bot: 10 second window"), ("fade", "Fade bot: old trades fade out"),
         ("tuned", "Tuned bot: doesn't read trades")]


def svg(data, t):
    n = data["test"][1] - data["test"][0] + 1
    bots = data["bots"]
    out = [text(LEFT, 24, "Drop Desk: a trader who knows nothing", t, size=15, color="ink", weight=600),
           text(LEFT, 43, "It buys for a few seconds, sells for a few seconds, and never sees the value.", t),
           text(LEFT, 59, f"Its best pattern against each bot, money per round on {n} unseen drops.", t)]

    takes = [bots[k]["test"]["take"] for k, _ in NAMES]
    xmin, xmax = min(0, min(takes)), max(0, max(takes))
    pad = (xmax - xmin) * 0.02
    x = lambda v: LEFT + (v - xmin + pad) / (xmax - xmin + 2 * pad) * (RIGHT - LEFT)
    top, row = 86, 36
    for i, (key, name) in enumerate(NAMES):
        yy, v = top + i * row, bots[key]["test"]["take"]
        out.append(text(LEFT, yy, name, t, size=11.5, color="ink", weight=600))
        out.append(text(RIGHT, yy, f"{money(v)}, {bots[key]['paid']} of {bots[key]['tried']} patterns paid",
                        t, size=11, color="ink", anchor="end"))
        a, b = sorted((x(0), x(v)))
        out.append(f'<rect x="{a:.2f}" y="{yy + 7}" width="{max(b - a, 1):.2f}" height="11" fill="{t["flip"] if v > 0 else t["hold"]}"/>')
        out.append(f'<line x1="{x(0):.2f}" x2="{x(0):.2f}" y1="{yy + 5}" y2="{yy + 20}" stroke="{t["base"]}" stroke-width="1.5"/>')

    # one drop, the same ticks for both bots, on the same price scale
    y = top + row * len(NAMES) + 16
    s = data["sample"]
    lines = [("flow", "One drop against the flow bot", "flip"), ("fade", "The same drop against the fade bot", "ink")]
    vals = [v for key, _, _ in lines for part in ("mid", "tv") for v in s[key][part][FROM:TO]]
    lo, hi = 10 * (min(vals) // 10), 10 * (max(vals) // 10 + 1)
    step = 20 if hi - lo <= 100 else 40
    x0, x1 = LEFT + 32, RIGHT
    tx = lambda k: x0 + (k - FROM) / (TO - FROM) * (x1 - x0)

    out.append(f'<rect x="{LEFT}" y="{y - 9}" width="11" height="11" fill="{t["hold"]}" fill-opacity="0.55"/>')
    out.append(text(LEFT + 16, y, "Bluffer buying (selling in the gaps)", t, size=11))
    out.append(f'<line x1="{LEFT + 228}" x2="{LEFT + 246}" y1="{y - 4}" y2="{y - 4}" stroke="{t["ink2"]}" stroke-width="1.5" stroke-dasharray="4 3"/>')
    out.append(text(LEFT + 251, y, "True value", t, size=11))
    y += 26
    height = 120
    for key, title, colour in lines:
        out.append(text(LEFT, y, title, t, size=12, color="ink", weight=600))
        ptop = y + 10
        ty = lambda v: ptop + (hi - v) / (hi - lo) * height
        # shade the stretches where the bluffer is buying
        buys = sorted(tr["t"] for tr in s[key]["trades"] if tr["side"] == "buy" and FROM <= tr["t"] < TO)
        runs = []
        for k in buys:
            if runs and k == runs[-1][1] + 1:
                runs[-1][1] = k
            else:
                runs.append([k, k])
        for a, b in runs:
            out.append(f'<rect x="{tx(a):.2f}" y="{ptop}" width="{tx(b + 1) - tx(a):.2f}" height="{height}" fill="{t["hold"]}" fill-opacity="0.35"/>')
        v = int(lo)
        while v <= hi:
            out.append(f'<line x1="{x0}" x2="{x1}" y1="{ty(v):.2f}" y2="{ty(v):.2f}" stroke="{t["grid"]}"/>')
            out.append(text(x0 - 5, ty(v) + 4, f"${v}", t, size=10.5, anchor="end"))
            v += step
        for part, stroke in (("tv", f'stroke="{t["ink2"]}" stroke-width="1.5" stroke-dasharray="4 3"'),
                             ("mid", f'stroke="{t[colour]}" stroke-width="2.2" stroke-linejoin="round"')):
            pts = " ".join(f"{tx(k + 0.5):.2f},{ty(s[key][part][k]):.2f}" for k in range(FROM, TO))
            out.append(f'<polyline points="{pts}" fill="none" {stroke}/>')
        y = ptop + height + 28
    for k in range(FROM, TO + 1, 40):
        out.append(text(tx(k), y - 14, f"{k // 10} s", t, size=10.5, anchor="end" if k == TO else "middle"))
    paid = data["prices"]
    note = ["Old buys drop out of the flow bot's memory just as new ones arrive, so its",
            "price stays low for most of each buy. On average the bluffer buys at",
            f"${paid['flow']['buy']:.0f} and sells at ${paid['flow']['sell']:.0f}. The fade bot's price gets pushed too, but it",
            f"climbs as the bluffer buys: it pays ${paid['fade']['buy']:.0f} and sells at ${paid['fade']['sell']:.0f}."]
    for i, line in enumerate(note):
        out.append(text(LEFT, y + 8 + 15 * i, line, t, size=11))
    h = y + 8 + 15 * len(note)
    return "\n".join([f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {h}" width="{W}" height="{h}" {FONT}>',
                      f'<rect width="{W}" height="{h}" fill="{t["surface"]}"/>', *out, "</svg>"])


def main():
    root = pathlib.Path(__file__).resolve().parent
    data = json.loads((root / "results" / "bluff.json").read_text())
    pngs = {}
    for mode, t in THEMES.items():
        sfx = "" if mode == "light" else "-dark"
        s = svg(data, t)
        (root / "assets" / f"bluff{sfx}.svg").write_text(s, encoding="utf-8")
        pngs[str(root / "assets" / f"bluff{sfx}.png")] = s
    render(pngs)


if __name__ == "__main__":
    main()
