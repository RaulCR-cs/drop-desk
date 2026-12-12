# Drop Desk

[![tests](https://github.com/RaulCR-cs/drop-desk/actions/workflows/tests.yml/badge.svg)](https://github.com/RaulCR-cs/drop-desk/actions/workflows/tests.yml)

![Banner](assets/banner.png)

Side note: I made the banner above in Blender, from this project's own numbers. No AI images.

A 90-second browser game. You're the market maker for a limited hoodie drop: you set the price you buy at and the price you sell at, hypebeasts trade with you at random, and flippers (who know the real value) only trade when your price is wrong.

Play it: https://raulcr-cs.github.io/drop-desk/

![A round of Drop Desk at 3x speed: the price jumps in the drop, the bot widens its spread, and the end screen shows the grade and where the profit came from](assets/gameplay.gif)

To run it locally, open `index.html` in a browser. It's one file with no build step and no server.

## A round
1. Pre-drop (0 to 20 s): calm. The hidden true value drifts around $120.
2. Drop (20 to 40 s): hype hits. True value jumps $35 to $65 in 3 seconds, and three times as many traders show up.
3. Cooldown (40 to 90 s): hype fades. Value settles somewhere between half and 1.4× the jump (random, so holding inventory is a real risk).

Controls: Spread (gap between your two prices, $2 to $40) and Lean (moves both prices up or down, ±$30). Your centre price follows your read of the street price, which updates from trades.

End screen: true value revealed on the chart, final profit, grade A to F, one lesson, a result card (long-press to save) and your top 5 rounds (saved in this browser only).

## Why the numbers look like this
300 seeded rounds per strategy (`node experiments/tune.js`):

| Strategy | Avg profit | Risk (sd) | Losing rounds | Avg max inventory |
|---|---|---|---|---|
| Tight $2, no lean | −$750 | $469 | 95% | 30 |
| $10, no lean | −$158 | $465 | 57% | 28.4 |
| $10, $26 in the drop, lean against inventory | +$69 | $172 | 31% | 7.8 |
| Wide $40 | −$29 | $65 | 62% | 3.2 |

Tight spreads get picked off when hype hits. Very wide spreads scare everyone away. What wins is the middle: widen in the drop and lean against inventory. It's the same lesson as my market-maker simulation, turned into a game.

Each tick now draws the same random numbers whatever you do, so one seed is one drop: the same true value and the same traders turning up. That makes two strategies on the same seed a fair comparison, and it's why these numbers moved a little from the first version.

The end screen also splits your profit into three parts that add up exactly: the spread you earned from hypebeasts, what flippers took, and what you won or lost holding hoodies while the value moved. Over the same 300 rounds (`node experiments/attribution.js`, chart by `python chart_attribution.py`):

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/attribution-dark.png">
  <img alt="Where each strategy's profit goes: spread from hypebeasts, lost to flippers, holding as price moved" src="assets/attribution.png" width="440">
</picture>

Holding costs more than flippers do in every strategy. Hypebeasts mostly buy during the drop, so a market maker ends up owing hoodies just as the value jumps.

Grade = final profit minus $8 for every hoodie of max inventory over 15. A 200+, B 100+, C 25+, D −75+, F below. If you hit the 30-hoodie limit, the best you can get is C, because a profit made while holding a huge position is mostly luck.

## Project layout
- `index.html`: the game (engine inlined between `ENGINE START/END` markers)
- `engine.js`: the engine source. After editing it, run `node tools/inline.js` to copy it into `index.html`
- `experiments/tune.js`, `experiments/tune2.js`: strategy averages and a spread/lean grid search
- `experiments/attribution.js`, `chart_attribution.py`: the profit split above
- `tests/engine.test.js`: engine checks over 200 seeds
- `tests/play.py`: Playwright plays seed 3 twice (tight vs sensible) on phone (light) and laptop (dark), checks the console, saves screenshots to `tests/out/`
- `tests/nostorage.py`: checks the round still ends cleanly when localStorage is blocked
- `tools/inline.js`: copies the engine into the page
- `results/`: the saved profit split numbers
- `assets/`: banner, gameplay GIF and the profit split chart

The engine tests run on GitHub on every push.

Test hooks: `?seed=N` replays the same drop, and `?speed=N` runs N ticks per 100 ms.

## Status
- [x] Playable round (pre-drop, drop, cooldown) with bots
- [x] End screen with lesson + grade
- [x] Result card + local leaderboard
- [ ] Phone and laptop checked with no console errors. Done in a headless browser; it still needs a try on a real phone, including long-press to save the card.
- [x] README
- [x] Online on GitHub Pages
