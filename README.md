# Drop Desk

A 90-second browser game. You're the market maker for a limited hoodie drop: you set the price you buy at and the price you sell at, hypebeasts trade with you at random, and flippers (who know the real value) only trade when your price is wrong.

Open `index.html` in a browser. It's one file with no build step and no server.

## A round
1. **Pre-drop (0–20 s):** calm. The hidden true value drifts around $120.
2. **Drop (20–40 s):** hype hits. True value jumps $35–65 in 3 seconds, and three times as many traders show up.
3. **Cooldown (40–90 s):** hype fades. Value settles somewhere between half and 1.4× the jump (random, so holding inventory is a real risk).

Controls: **Spread** (gap between your two prices, $2–40) and **Lean** (moves both prices up or down, ±$30). Your centre price follows your read of the street price, which updates from trades.

End screen: true value revealed on the chart, final profit, grade A–F, one lesson, a result card (long-press to save) and your top 5 rounds (saved in this browser only).

## Why the numbers look like this
300 seeded rounds per strategy (`node tests/tune.js`):

| Strategy | Avg profit | Risk (sd) | Losing rounds | Avg max inventory |
|---|---|---|---|---|
| Tight $2, no lean | −$744 | $452 | 97% | 30 |
| $10, no lean | −$130 | $434 | 57% | 28.5 |
| $10, $26 in the drop, lean against inventory | +$81 | $162 | 27% | 7.8 |
| Wide $40 | −$25 | $69 | 60% | 3.3 |

Tight spreads get picked off when hype hits. Very wide spreads scare everyone away. The middle, widening in the drop and leaning against inventory, wins. It's the same lesson as `../market-maker`, but as a game.

Grade = final profit minus $8 for every hoodie of max inventory over 15. A 200+, B 100+, C 25+, D −75+, F below. If you hit the 30-hoodie limit, the best you can get is C, because profit from a huge position is luck, not market making.

## Files
- `index.html`: the game (engine inlined between `ENGINE START/END` markers)
- `engine.js`: the engine source. After editing it, run `node tools/inline.js` to copy it into `index.html`
- `tests/tune.js`, `tests/tune2.js`: strategy averages and a spread/lean grid search
- `tests/play.py`: Playwright plays seed 3 twice (tight vs sensible) on phone (light) and laptop (dark), checks the console, saves screenshots to `tests/out/`
- `tests/nostorage.py`: checks the round still ends cleanly when localStorage is blocked

Test hooks: `?seed=N` replays the same drop, and `?speed=N` runs N ticks per 100 ms.

## Status
- [x] Playable round (pre-drop, drop, cooldown) with bots
- [x] End screen with lesson + grade
- [x] Result card + local leaderboard
- [ ] Phone + laptop screenshots checked, no console errors (done headless; still needs a try on a real phone, including long-press to save the card)
- [ ] README + post draft (/post). README done, post not started
- [ ] Put it online so there's a "play my game" link
