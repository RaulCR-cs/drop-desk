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
2. Drop (20 to 40 s): hype hits and three times as many traders show up. In about half of drops the true value jumps $35 to $65 in 3 seconds and hypebeasts mostly buy. In the other half the hype flops: the value falls by the same kind of amount and hypebeasts mostly sell. You can't tell which until the trades start.
3. Cooldown (40 to 90 s): hype fades. Value settles somewhere between half and 1.4× the move (random, so holding inventory is a real risk).

Controls: Spread (gap between your two prices, $2 to $40) and Lean (moves both prices up or down, ±$30). Your centre price follows your read of the street price, which updates from trades.

End screen: true value revealed on the chart, final profit, grade A to F, one lesson, a result card (long-press to save) and your top 5 rounds (saved in this browser only).

## Why the numbers look like this
300 seeded rounds per strategy (`node experiments/tune.js`):

| Strategy | Avg profit | Risk (sd) | Losing rounds | Avg max inventory |
|---|---|---|---|---|
| Tight $2, no lean | −$757 | $443 | 97% | 30 |
| $10, no lean | −$165 | $414 | 62% | 28.4 |
| Desk bot: $10, $26 in the drop, lean against inventory | +$80 | $138 | 26% | 7.7 |
| Wide $40 | −$28 | $65 | 66% | 3.2 |
| Tuned bot: $8, $40 in the drop, $9 after, hard lean | +$140 | $90 | 7% | 6.9 |

The tuned bot was tuned on these same 300 drops, so its row flatters it. On 300 drops it never saw it averages +$117 (sd $101) and loses 12% of rounds, still about twice the desk bot.

Tight spreads get picked off when hype hits. Very wide spreads scare everyone away. What wins is the middle: widen in the drop and lean against inventory. It's the same lesson as my market-maker simulation, turned into a game.

Each tick now draws the same random numbers whatever you do, so one seed is one drop: the same true value and the same traders turning up. That makes two strategies on the same seed a fair comparison, and it's one reason these numbers changed from the first version. The other is the flop change below.

The end screen also splits your profit into three parts that add up exactly: the spread you earned from hypebeasts, what flippers took, and what you won or lost holding hoodies while the value moved. Over the same 300 rounds (`node experiments/attribution.js`, chart by `python chart_attribution.py`):

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/attribution-dark.png">
  <img alt="Where each strategy's profit goes: spread from hypebeasts, lost to flippers, holding as price moved" src="assets/attribution.png" width="440">
</picture>

Holding costs more than flippers do in every strategy. Hypebeasts trade with the hype, so a market maker owes hoodies when the value jumps and holds them when a drop flops.

Grade = final profit minus $8 for every hoodie of max inventory over 15. A 200+, B 100+, C 25+, D −75+, F below. If you hit the 30-hoodie limit, the best you can get is C, because a profit made while holding a huge position is mostly luck.

## A strategy search broke the game
I wanted to know how much better than my desk bot a strategy could get, so `experiments/search.js` hill climbs over nine numbers: spread, a fixed lean and how hard to lean against inventory, for each of the three phases. It scores a strategy by average profit minus half its standard deviation, tunes on seeds 1 to 300 and reports results on seeds 301 to 600, which it never saw.

The first run found a hole. Back then the drop always went up, at a known time. The best strategy quoted a $3 spread with a $15 lean before the drop, bought 30 hoodies and held them through the jump. It made +$1,232 a round on the unseen drops and lost 1 of 300. The grade cap gave it a C every time, but the leaderboard sorts by profit, so it would have topped every board. Real market makers don't know ahead of time which way the news will go, so I counted it as a game bug.

The fix is that drops can flop. I tried a 25% flop chance first and the search still bet on direction (sd $719). At 50% the bet is gone: the same pile up strategy now loses $882 a round on average and loses 64% of rounds (checked in `tests/engine.test.js`). The search settled on plain market making instead: spread $8 before the drop, $40 while hype is live, $9 after, leaning hard against inventory, and every fixed lean close to zero.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/search-dark.png">
  <img alt="Average profit on 300 unseen drops. Before the fix the search's best made 1,232 dollars a round by piling up hoodies. After drops could flop, its best made 117 dollars against the desk bot's 59." src="assets/search.png" width="440">
</picture>

That strategy is in the game as the tuned bot. The end screen tells you what it made on your exact drop, next to the desk bot. Run it with `node experiments/search.js` (about 3 minutes) and draw the chart with `python chart_search.py`. `results/search-before.json` is the same search on the old engine, before flops.

## The flippers give the drop away
The tuned bot still loses 37 of the 300 unseen drops. It never tries to work out which way a drop is going, it just waits for its read of the price to catch up. So I gave the search one more input: which way traders have been trading in the last 5 seconds. I counted hypebeasts and flippers separately, since the chart marks every trade as one or the other and a player could do the same. `experiments/flow.js` runs the same search as before with those two extra numbers per phase.

It only used the flippers. Switching off the hypebeast signal changed nothing (+$143 either way on the unseen drops), and switching off the flipper signal dropped it to +$119. Flippers only trade when your price is wrong, so whichever side they take tells you which way it's wrong. Hypebeasts trade at random, and at a $40 spread barely any of them turn up in the drop anyway.

`experiments/tell.js` checks how fast that shows. Playing the tuned bot on 300 unseen drops, flippers had bought more than they sold (or the other way round) 2 seconds into the drop in 183 of them, and 3 seconds in for 268. They never once pointed the wrong way. In the other 21 drops no flipper traded with the tuned bot in the first 10 seconds.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/flow-dark.png">
  <img alt="Average profit on 300 unseen drops: desk bot 59 dollars, tuned bot 117, flow bot 143, and 223 for a strategy told the direction once the drop starts. Below, how many of the 300 drops the flippers had called right by each second: 13 after 1 second, 183 after 2, 268 after 3, never wrong." src="assets/flow.png" width="440">
</picture>

The game now has this as the flow bot: the tuned bot's spreads, plus moving both prices $8 for every hoodie flippers bought from it in the last 5 seconds while hype is live ($3.70 after). On the 300 unseen drops it makes +$143 against the tuned bot's +$117, loses 30 rounds instead of 37 and beats it on 207 of the 300 drops. The end screen says what it made on your drop.

To see how much is left on the table, the search also ran with a cheat: a strategy that's told the direction the moment the drop starts. That made +$223. So reading the flippers gets about a quarter of the way from the tuned bot to perfect knowledge. Told the direction before the drop, the search goes back to piling up hoodies and makes +$1,218, which is the same hole the flops closed.

While you play, the line under the sliders now tells you what the flippers just did ("Flippers sold you 3 in the last 5 s. The value is below your price."). The ✕ marks on the chart always showed this, but nobody reads a chart that fast.

Run it with `node experiments/flow.js` (about 12 minutes), `node experiments/tell.js`, then `python chart_flow.py`.

## Project layout
- `index.html`: the game (engine inlined between `ENGINE START/END` markers)
- `banner.webp`, `banner-phone.webp`: smaller copies of the Blender banner for the page header (the phone one is a tighter crop)
- `og.png`: link preview image
- `engine.js`: the engine source. After editing it, run `node tools/inline.js` to copy it into `index.html`
- `experiments/tune.js`, `experiments/tune2.js`: strategy averages and a spread/lean grid search
- `experiments/attribution.js`, `chart_attribution.py`: the profit split above
- `experiments/search.js`, `chart_search.py`: the strategy search and its before and after chart
- `experiments/flow.js`, `experiments/tell.js`, `chart_flow.py`: the search with trade flow, how soon flippers call the drop, and their chart
- `tests/engine.test.js`: engine checks over 200 seeds, plus checks that drops flop about half the time, that piling up before the drop loses, that the tuned bot beats the desk bot on unseen drops, that the flow bot beats the tuned bot, and that flipper trades never point the wrong way 3 seconds into a drop
- `tests/play.py`: Playwright plays seed 3 twice (tight vs sensible) on phone (light) and laptop (dark), checks the console, saves screenshots to `tests/out/`
- `tests/nostorage.py`: checks the round still ends cleanly when localStorage is blocked
- `tools/inline.js`: copies the engine into the page
- `results/`: the saved profit split, search, flow and tell numbers
- `assets/`: banner, gameplay GIF and the three charts

The engine tests run on GitHub on every push.

Test hooks: `?seed=N` replays the same drop, and `?speed=N` runs N ticks per 100 ms.

## Status
- [x] Playable round (pre-drop, drop, cooldown) with bots
- [x] End screen with lesson + grade
- [x] Result card + local leaderboard
- [ ] Phone and laptop checked with no console errors. Done in a headless browser; it still needs a try on a real phone, including long-press to save the card.
- [x] README
- [x] Online on GitHub Pages
- [x] Strategy search on unseen drops, the flop fix it led to, and a tuned bot on the end screen
- [x] Flow bot that reads the flippers, plus a live line telling the player what flippers just did

## Next steps
- [ ] A new gameplay GIF. The current one was recorded before drops could flop.
- [x] Let the search read the trade flow, so it can guess a flop early. It beat the tuned bot, using the flippers only.
- [ ] Flippers that hide. If some flippers trade in small pieces or wait, does the flow bot's edge disappear, and does the live hint start to mislead?
- [ ] A daily drop: everyone gets the same seed each day, so scores can be compared.
