// can a trader who knows nothing about the value make money off a bot just because the bot reads trades?
//   node experiments/bluff.js      saves results/bluff.json (about 10 minutes, one thread per bot)
//
// the bluffer buys until it's holding q hoodies, later sells until it owes q, and keeps flipping,
// 1 hoodie a tick. it's out of everything before the round ends. it sees no true value, only the clock.
// 5 bots face it:
//   tuned: doesn't read trades
//   flow: counts what flippers did in the last 5 seconds, all the same weight, then forgets
//   fade: counts every flipper trade, but each one fades by half every few seconds
//   short, long: the flow bot with a 2 or 10 second window, to see if 5 is just a bad number
// every pattern is tried on drops 1 to 300. the one that takes the most is then scored on 301 to 600.
const fs = require('fs'), path = require('path');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const DD = require('../engine.js');
const TRAIN = [1, 300], TEST = [301, 600], STOP = 860;
const GRID = { from: [DD.DROP, DD.DROP_END], q: [2, 5, 10, 15], up: [10, 20, 25, 30, 35, 40, 50, 60, 90] };
GRID.down = GRID.up;
// what the fade bot's memory could be, picked by its profit against honest flippers on drops 1 to 300
const FADE = { half: [5, 10, 20, 30, 50], weight: [0.5, 1, 1.5, 2, 3] };

function fadeFlow(s, half) {
  let n = 0;
  for (let i = s.trades.length - 1; i >= 0; i--) {
    const t = s.trades[i], age = s.t - t.t;
    if (age > 8 * half) break;                      // under 0.4% of its weight left
    if (t.who === 'flip') n += (t.side === 'buy' ? t.qty : -t.qty) * 2 ** (-age / half);
  }
  return n;
}
// the flow bot with its memory swapped. everything else is the same
const fadeBot = (half, weight) => (s, ph) => {
  const f = weight * fadeFlow(s, half);
  return ({ pre: { spread: 8, lean: -1.5 * s.inv }, drop: { spread: 40, lean: -1.9 * s.inv + 8 * f },
            cool: { spread: 8, lean: -0.6 - 0.27 * s.inv + 3.7 * f } })[ph];
};

// the flow bot with a different window. 50 ticks is exactly the game's flow bot
const windowBot = ticks => (s, ph) => {
  const f = DD.flipFlow(s, ticks);
  return ({ pre: { spread: 8, lean: -1.5 * s.inv }, drop: { spread: 40, lean: -1.9 * s.inv + 8 * f },
            cool: { spread: 8, lean: -0.6 - 0.27 * s.inv + 3.7 * f } })[ph];
};

function bluffer({ from, q, up, down }) {
  let pos = 0;
  return s => {
    if (s.t < from) return null;
    const want = s.t >= STOP ? 0 : (s.t - from) % (up + down) < up ? q : -q;
    if (want > pos && s.inv > -DD.LIMIT) { pos++; return 'buy'; }
    if (want < pos && s.inv < DD.LIMIT) { pos--; return 'sell'; }
    return null;
  };
}

// one round with the bluffer in it (or without, if attack is null)
function play(seed, bot, attack) {
  const s = DD.newRound(seed);
  DD.cfg.extra = attack && bluffer(attack);
  while (!s.done) DD.step(s, bot(s, DD.phaseOf(s.t)));
  DD.cfg.extra = null;
  let cash = 0, held = 0, traded = 0;
  for (const t of s.trades) if (t.extra) {
    const d = t.side === 'buy' ? 1 : -1;
    held += d; cash -= d * t.px; traded++;
  }
  return { s, take: cash + held * s.tv, profit: DD.result(s).profit, traded };
}

const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
function score(bot, attack, [a, b]) {
  const rs = [];
  for (let seed = a; seed <= b; seed++) rs.push(play(seed, bot, attack));
  const take = rs.map(r => r.take);
  return { take: mean(take), profit: mean(rs.map(r => r.profit)), won: take.filter(v => v > 0).length,
           traded: mean(rs.map(r => r.traded)) };
}

const NAMES = ['tuned', 'flow', 'fade', 'short', 'long'];
// what the bluffer paid for a hoodie and what it got for one, on average over drops 301 to 600
function prices(bot, attack) {
  const sum = { buy: 0, sell: 0 }, count = { buy: 0, sell: 0 };
  for (let seed = TEST[0]; seed <= TEST[1]; seed++)
    for (const t of play(seed, bot, attack).s.trades) if (t.extra) { sum[t.side] += t.px; count[t.side]++; }
  return { buy: sum.buy / count.buy, sell: sum.sell / count.sell, hoodies: count.buy / (TEST[1] - TEST[0] + 1) };
}

const BOT = (name, fade) => ({ tuned: DD.tunedBot, flow: DD.flowBot, fade: fadeBot(fade.half, fade.weight),
                              short: windowBot(20), long: windowBot(100) })[name];

function attackSearch({ name, fade }) {
  const bot = BOT(name, fade);
  let best = null, tried = 0, paid = 0;
  for (const from of GRID.from) for (const q of GRID.q) for (const up of GRID.up) for (const down of GRID.down) {
    const attack = { from, q, up, down }, take = score(bot, attack, TRAIN).take;
    tried++; if (take > 0) paid++;
    if (!best || take > best.train) best = { attack, train: take };
  }
  return { name, tried, paid, ...best, test: score(bot, best.attack, TEST),
           alone: { train: score(bot, null, TRAIN).profit, test: score(bot, null, TEST).profit } };
}

// one drop to draw: the test drop where the best pattern against the flow bot took a middling amount
function sample(attack, fade) {
  const takes = [];
  for (let seed = TEST[0]; seed <= TEST[1]; seed++) takes.push([play(seed, DD.flowBot, attack).take, seed]);
  takes.sort((a, b) => a[0] - b[0]);
  const [take, seed] = takes[Math.floor(takes.length / 2)];
  const line = name => {
    const { s } = play(seed, BOT(name, fade), attack), r2 = v => Math.round(v * 100) / 100;
    return { tv: s.hist.map(h => r2(h.tv)), mid: s.hist.map(h => r2((h.bid + h.ask) / 2)),
             trades: s.trades.filter(t => t.extra).map(t => ({ t: t.t, side: t.side, px: t.px })) };
  };
  return { seed, take, flow: line('flow'), fade: line('fade') };
}

if (!isMainThread) parentPort.postMessage(attackSearch(workerData));
else if (require.main === module) {
  let fade = null;
  for (const half of FADE.half) for (const weight of FADE.weight) {
    const profit = score(fadeBot(half, weight), null, TRAIN).profit;
    if (!fade || profit > fade.profit) fade = { half, weight, profit };
  }
  console.log(`fade bot: half life ${fade.half / 10} s, weight ${fade.weight}, train profit ${fade.profit.toFixed(0)}`);
  Promise.all(NAMES.map(name => new Promise((done, fail) => {
    new Worker(__filename, { workerData: { name, fade } }).on('message', done).on('error', fail);
  }))).then(bots => {
    const byName = Object.fromEntries(bots.map(b => [b.name, b]));
    bots.forEach(b => console.log(`${b.name.padEnd(5)} paid ${b.paid} of ${b.tried} patterns. best ${JSON.stringify(b.attack)} ` +
      `takes ${b.train.toFixed(0)} on train, ${b.test.take.toFixed(0)} on test (ahead in ${b.test.won} of 300). ` +
      `bot alone ${b.alone.test.toFixed(0)}, bot with bluffer ${b.test.profit.toFixed(0)}`));
    // the flow bot's worst pattern, aimed at the other two
    const sameAttack = Object.fromEntries(['tuned', 'fade'].map(n => [n, score(BOT(n, fade), byName.flow.attack, TEST)]));
    console.log(`flow bot's worst pattern against tuned ${sameAttack.tuned.take.toFixed(0)}, fade ${sameAttack.fade.take.toFixed(0)}`);
    fs.writeFileSync(path.join(__dirname, '..', 'results', 'bluff.json'), JSON.stringify(
      { train: TRAIN, test: TEST, grid: GRID, fade, bots: byName, sameAttack,
        prices: { flow: prices(DD.flowBot, byName.flow.attack), fade: prices(BOT('fade', fade), byName.flow.attack) },
        sample: sample(byName.flow.attack, fade) }));
    console.log('saved results/bluff.json');
  });
}

module.exports = { fadeFlow, fadeBot, windowBot, bluffer, play, score, prices };
