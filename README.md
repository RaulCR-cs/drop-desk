# Drop Desk

[![tests](https://github.com/RaulCR-cs/drop-desk/actions/workflows/tests.yml/badge.svg)](https://github.com/RaulCR-cs/drop-desk/actions/workflows/tests.yml)

![Banner](assets/banner.png)

Side note: I made the banner above in Blender, from this project's own numbers. No AI images.

A 90-second browser game. You're the market maker for a limited hoodie drop: you set the price you buy at and the price you sell at, hypebeasts trade with you at random, and flippers (who know the real value) only trade when your price is wrong.

Play it: https://raulcr-cs.github.io/drop-desk/

![A round of Drop Desk, sped up: the price jumps in the drop, the spread widens, and the end screen shows the grade and where the profit came from](assets/gameplay.gif)

To run it locally, open `index.html` in a browser. It's one file with no build step and no server.

## A round
1. Pre-drop (0 to 20 s): calm. The hidden true value drifts around $120.
2. Drop (20 to 40 s): hype hits and three times as many traders show up. In about half of drops the true value jumps $35 to $65 in 3 seconds and hypebeasts mostly buy. In the other half the hype flops: the value falls by the same kind of amount and hypebeasts mostly sell. You can't tell which until the trades start.
3. Cooldown (40 to 90 s): hype fades. Value settles somewhere between half and 1.4× the move (random, so holding hoodies is a real risk).

Controls: Spread (gap between your two prices, $2 to $40) and Lean (moves both prices up or down, ±$30). Your center price follows your read of the street price, which updates from trades.

End screen: true value revealed on the chart, final profit, grade A to F, one lesson, a result card (long-press to save) and your top 5 rounds (saved in this browser only).

## Why the numbers look like this
300 rounds per strategy, the same 300 drops for each (`node experiments/tune.js`):

| Strategy | Avg profit | Typical swing | Losing rounds | Most hoodies held (avg) |
|---|---|---|---|---|
| Tight $2, no lean | −$758 | $443 | 97% | 30 |
| $10, no lean | −$165 | $414 | 62% | 28.4 |
| Desk bot: $10, $26 in the drop, lean against what it's holding | +$80 | $138 | 26% | 7.7 |
| Wide $40 | −$28 | $65 | 66% | 3.2 |
| Tuned bot: $8, $40 in the drop, $9 after, hard lean | +$140 | $90 | 7% | 6.9 |

The tuned bot was tuned on these same 300 drops, so its row flatters it. On 300 drops it never saw it averages +$117 (swinging about $101) and loses 12% of rounds, still about twice the desk bot.

Tight spreads get picked off when hype hits and really wide ones scare everyone away. The middle wins: widen in the drop and lean against what you're holding. Same lesson as my market-maker sim, just as a game.

Each numbered drop always plays out the same whatever you do, so two strategies on the same drop are a fair fight.

The end screen also splits your profit into three parts: the spread you earned from hypebeasts, what flippers took, and what you won or lost holding hoodies while the value moved. Over the same 300 rounds (`node experiments/attribution.js`, chart by `python chart_attribution.py`):

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/attribution-dark.png">
  <img alt="Where each strategy's profit goes: spread from hypebeasts, lost to flippers, holding as price moved" src="assets/attribution.png" width="440">
</picture>

Holding costs more than flippers do in every strategy. Hypebeasts trade with the hype, so a market maker owes hoodies when the value jumps and holds them when a drop flops.

Your grade is your profit minus $8 for every hoodie over 15 you held at your peak. A is 200+, B 100+, C 25+, D −75+, F below that. Hit the 30 hoodie limit and the best you can get is C, since a profit made holding that much is mostly luck.

## A strategy search broke the game
I wanted to see how much better than my desk bot a strategy could get, so `experiments/search.js` tries thousands of settings for each part of the round. It learns on drops 1 to 300 and gets scored on 301 to 600, which it never saw.

The first run found a hole. Back then the drop always went up, at a known time. The best strategy quoted a $3 spread with a $15 lean before the drop, bought 30 hoodies and held them through the jump. It made +$1,232 a round on the unseen drops and lost 1 of 300. It got a C every time, but the leaderboard sorts by profit so it would've topped every board. A real market maker doesn't know which way the news will go, so I called it a bug.

The fix is that drops can flop. At a 25% flop chance the search still gambled on direction, so I went to 50%. Now that same strategy loses $397 a round on average, and the search settled on normal market making: $8 spread before the drop, $40 during, $9 after, leaning hard against what it's holding.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/search-dark.png">
  <img alt="Average profit on 300 unseen drops. Before the fix the search's best made 1,232 dollars a round by piling up hoodies. After drops could flop, its best made 117 dollars against the desk bot's 59." src="assets/search.png" width="440">
</picture>

That's the tuned bot in the game, and the end screen shows what it made on your drop. Run it with `node experiments/search.js` (about 3 minutes), then `python chart_search.py`.

## The flippers give the drop away
The tuned bot still loses 37 of the 300 unseen drops, because it never tries to guess which way a drop is going. So I let the search see which way hypebeasts and flippers had been trading in the last 5 seconds, which you can see on the chart too (`experiments/flow.js`).

It only cared about the flippers. Ignoring hypebeasts changed nothing, ignoring flippers dropped it from +$141 to +$118. Flippers only trade when your price is wrong, so the side they take tells you which way.

And they give it away fast. Out of 300 drops the flippers had already shown the direction 2 seconds in for 183 of them and 3 seconds in for 268, and they were never wrong (`experiments/tell.js`).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/flow-dark.png">
  <img alt="Average profit on 300 unseen drops: desk bot 59 dollars, tuned bot 117, flow bot 143, and 411 for a strategy told the direction once the drop starts. Below, how many of the 300 drops the flippers had called right by each second: 13 after 1 second, 183 after 2, 268 after 3, never wrong." src="assets/flow.png" width="440">
</picture>

So the game has a flow bot now. It's the tuned bot, but it moves its prices for every hoodie flippers bought off it in the last 5 seconds: $8 a hoodie while the drop's live and $3.70 after, up to $30. On the unseen drops it makes +$143 against +$117 and loses 30 rounds instead of 37.

For comparison, a cheating bot that's told the direction the moment the drop starts makes +$411, so reading the flippers gets you less than a tenth of the way there.

While you play, the line under the sliders now tells you what the flippers just did ("Last 5 s: flippers sold you 3 more than they bought."). The ✕ marks on the chart always showed this, but nobody reads a chart that fast.

Then I let some flipper trades hide from the bot and the hint. It's the same 300 drops, but a bot that can't see a trade quotes differently, so what happens next changes too.

| Flipper trades hidden | Flow bot averages | Drops it could call by 3 s |
|---|---|---|
| None | +$143 | 262 |
| 1 in 4 | +$139 | 236 |
| Half | +$134 | 193 |
| 3 in 4 | +$127 | 92 |
| All | +$120 | 0 |

Both columns are the flow bot playing. With nothing hidden that's 262 rather than the 268 above, which was counted with the tuned bot quoting. With half hidden it got nothing by then in 107 of the 300.

It holds up: with half of them hidden the bot keeps about two thirds of its lead over the tuned bot ($117), and the calls that still show up were never wrong. Hide them all and it's back to about the tuned bot. The game itself doesn't hide any.

Run it with `node experiments/flow.js` (about 12 minutes), `node experiments/tell.js`, `node experiments/hidden.js`, then `python chart_flow.py`.

## Project layout
- `index.html`: the game (engine inlined between `ENGINE START/END` markers)
- `banner.webp`, `banner-phone.webp`: smaller copies of the banner for the page
- `og.png`: link preview image
- `engine.js`: the engine source. After editing it, run `node tools/inline.js` to copy it into `index.html`
- `experiments/tune.js`, `experiments/tune2.js`: strategy averages and a grid of spread and lean settings
- `experiments/attribution.js`, `chart_attribution.py`: the profit split above
- `experiments/search.js`, `chart_search.py`: the strategy search and its before and after chart
- `experiments/flow.js`, `experiments/tell.js`, `experiments/hidden.js`, `chart_flow.py`: the flipper stuff above
- `tests/engine.test.js`: engine checks, including the flop fix and each bot beating the last one
- `tests/readme.test.js`: works out the numbers on this page again and fails if one is wrong
- `tests/play.py`: plays two rounds in a test browser at phone and laptop size and saves screenshots
- `tests/nostorage.py`: checks the round still ends cleanly when the browser won't let it save
- `tools/inline.js`: copies the engine into the page
- `results/`: the saved numbers from those experiments
- `assets/`: banner, gameplay GIF and the three charts

The engine and README tests run on GitHub on every push.

Test hooks: `?seed=N` replays the same drop, and `?speed=N` runs N ticks per 100 ms.

## Next steps
- [ ] Try it on a real phone, including long-press to save the card (only checked in a test browser so far)
- [ ] Sneakier flippers that trade in small bits or wait, to see if the flow bot still works
- [ ] A daily drop: everyone gets the same drop each day, so scores can be compared.
