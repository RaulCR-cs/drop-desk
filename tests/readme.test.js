// the README's numbers, worked out again from the engine and results/.  node tests/readme.test.js
const fs = require('fs'), path = require('path');
const DD = require('../engine.js');
const ROOT = path.join(__dirname, '..');
const README = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
const load = n => JSON.parse(fs.readFileSync(path.join(ROOT, 'results', n + '.json'), 'utf8'));
const money = (v, plus = '+') => (v < 0 ? '−' : plus) + '$' + Math.round(Math.abs(v)).toLocaleString('en-US');
const plain = v => Math.round(v).toLocaleString('en-US');

// the strategy table, same rules as experiments/tune.js
const N = 300, table = {
  'Tight $2, no lean': () => ({ spread: 2, lean: 0 }),
  '$10, no lean': () => ({ spread: 10, lean: 0 }),
  "Desk bot: $10, $26 in the drop, lean against what it's holding": (s, ph) => ({ spread: ph === 'drop' ? 26 : 10, lean: -0.6 * s.inv }),
  'Wide $40': () => ({ spread: 40, lean: 0 }),
  'Tuned bot: $8, $40 in the drop, $9 after, hard lean': DD.tunedBot,
};
const quotes = Object.entries(table).map(([name, rule]) => {
  const rounds = Array.from({ length: N }, (_, i) => DD.simulate(i + 1, rule));
  const avg = k => rounds.reduce((a, r) => a + r[k], 0) / N;
  const swing = Math.sqrt(rounds.reduce((a, r) => a + (r.profit - avg('profit')) ** 2, 0) / N);
  const losing = rounds.filter(r => r.profit < 0).length / N;
  return `| ${name} | ${money(avg('profit'))} | $${plain(swing)} | ${Math.round(losing * 100)}% | ${+avg('maxInv').toFixed(1)} |`;
});

// what the search found before drops could flop, played on today's engine
const old = load('search-before').best;
let oldProfit = 0;
for (let i = 301; i <= 600; i++) {
  oldProfit += DD.simulate(i, (s, ph) => ({ spread: old[ph].spread, lean: old[ph].lean - old[ph].k * s.inv })).profit / N;
}

const before = load('search-before').found.test, search = load('search'), flow = load('flow'), tell = load('tell');
const { deskBot, tunedBot, flowBot } = tell.bots, told = flow.peekDrop.test;
const called = s => tell.rows.find(r => r.seconds === s).right;
quotes.push(
  `it averages ${money(tunedBot.profit)} (swinging about $${plain(tunedBot.sd)}) and loses ${Math.round(tunedBot.lose * 100)}% of rounds`,
  `It made ${money(before.profit)} a round on the unseen drops and lost ${Math.round(before.lose * N)} of ${N}.`,
  `Now that same strategy loses $${plain(-oldProfit)} a round on average`,
  `made ${plain(before.profit)} dollars a round by piling up hoodies. After drops could flop, its best made ${plain(search.found.test.profit)} dollars against the desk bot's ${plain(search.bot.test.profit)}.`,
  `still loses ${Math.round(tunedBot.lose * N)} of the ${N} unseen drops`,
  `ignoring flippers dropped it from ${money(flow.flow.test.profit)} to ${money(flow.flowAblate['no ff'])}.`,
  `2 seconds in for ${called(2)} of them and 3 seconds in for ${called(3)}, and they were never wrong`,
  `desk bot ${plain(deskBot.profit)} dollars, tuned bot ${plain(tunedBot.profit)}, flow bot ${plain(flowBot.profit)}, and ${plain(told.profit)} for a strategy told the direction`,
  `${called(1)} after 1 second, ${called(2)} after 2, ${called(3)} after 3, never wrong.`,
  `it makes ${money(flowBot.profit)} against ${money(tunedBot.profit)} and loses ${Math.round(flowBot.lose * N)} rounds instead of ${Math.round(tunedBot.lose * N)}.`,
  `the moment the drop starts makes ${money(told.profit)}`,
);

// the hidden flipper table, from results/hidden.json
const hidden = load('hidden').rows, names = ['None', '1 in 4', 'Half', '3 in 4', 'All'];
// both columns have to come from the same player, so replay the flow bot and count what it saw
const flowBy3 = hidden.map(r => {
  DD.cfg.hide = r.hide;
  let right = 0;
  for (let seed = 301; seed <= 600; seed++) {
    const s = DD.newRound(seed);
    while (s.t < DD.DROP + 30) DD.step(s, DD.flowBot(s, DD.phaseOf(s.t)));
    if (Math.sign(DD.flipFlow(s, 30)) === s.dir) right++;
  }
  DD.cfg.hide = 0;
  return right;
});
hidden.forEach((r, i) => quotes.push(`| ${names[i]} | ${money(r.profit)} | ${flowBy3[i]} |`));
quotes.push(
  `${flowBy3[0]} rather than the ${called(3)} above`,
  `With half hidden it got nothing by then in ${300 - flowBy3[2]} of the 300.`,
  `$8 a hoodie while the drop's live and $3.70 after`,
);
quotes.push(`lead over the tuned bot (${money(tunedBot.profit, '')})`);

// sneaky flippers, from results/sneaky.json
const sneaky = load('sneaky').rows;
const sneakyNames = ['Normal: up to 3 a hit, straight away', '1 a hit', 'Wait half a second', 'Wait 1 second', 'Wait 2 seconds'];
sneaky.forEach((r, i) => quotes.push(`| ${sneakyNames[i]} | ${money(r.flow)} | ${money(r.tuned)} | ${r.right} |`));
quotes.push(
  `leads the tuned bot by $${plain(sneaky[1].lead)}, down from $${plain(sneaky[0].lead)}`,
  `call only ${sneaky[4].right} drops by 3 s and its lead is $${plain(sneaky[4].lead)}`,
);

// the bluffer, from results/bluff.json. the headline number is played again on today's engine
const bluff = load('bluff'), B = require('../experiments/bluff.js');
const { bots, sameAttack, prices } = bluff;
let take = 0;
for (let seed = 301; seed <= 600; seed++) take += B.play(seed, DD.flowBot, bots.flow.attack).take / 300;
const a = bots.flow.attack;
quotes.push(
  `tried ${bots.flow.tried} versions`,
  `starts ${a.from / 10} seconds in and swings between holding ${a.q} hoodies and owing ${a.q}, ${a.up / 10} seconds each way`,
  `It made ${money(take)} a round and came out ahead on all ${bots.flow.test.won} unseen drops.`,
  `from making $${plain(bots.flow.alone.test)} to losing $${plain(-bots.flow.test.profit)}.`,
  `made ${money(bots.short.test.take)} against a 2 second one and ${money(bots.long.test.take)} against a 10 second one`,
  `up ${plain(take)} dollars against the flow bot, up ${plain(bots.short.test.take)} with a 2 second window, up ${plain(bots.long.test.take)} with a 10 second window, down ${plain(-bots.fade.test.take)} against the fade bot and down ${plain(-bots.tuned.test.take)} against the tuned bot`,
  `half its weight every ${bluff.fade.half / 10} seconds`,
  `it makes ${money(bots.fade.alone.test)} against the flow bot's ${money(bots.flow.alone.test)}`,
  `the one that beat the flow bot lost $${plain(-sameAttack.fade.take)} a round`,
  `it buys at $${plain(prices.flow.buy)} on average and sells at $${plain(prices.flow.sell)}`,
  `From the fade bot it pays $${plain(prices.fade.buy)} and sells at $${plain(prices.fade.sell)}.`,
);

const missing = quotes.filter(q => !README.includes(q));
if (Math.round(take) !== Math.round(bots.flow.test.take)) missing.push('results/bluff.json no longer matches the engine');
if (bots.fade.paid || bots.tuned.paid) missing.push('a bluffer pattern now pays against the fade or tuned bot');
if (hidden.some(r => r.at.some(a => a.wrong))) missing.push('a hidden flipper run called a drop wrong');
const lead = r => r.profit - tunedBot.profit, kept = lead(hidden[2]) / lead(hidden[0]);
if (kept < 0.6 || kept > 0.72) missing.push(`"about two thirds" of the lead is really ${kept.toFixed(2)}`);
if (Math.abs(lead(hidden[4])) > 5) missing.push('with all hidden the flow bot is not back to about the tuned bot');
if (hidden.some((r, i) => r.at[1].right !== flowBy3[i])) missing.push('hidden.json counts calls from a different player than the profit column');
if (tell.rows.some(r => r.wrong)) missing.push('the flippers were wrong at least once');
const share = (flowBot.profit - tunedBot.profit) / (told.profit - tunedBot.profit);
if (share >= 0.1) missing.push(`"less than a tenth of the way there" is really ${share.toFixed(2)}`);
if (load('attribution').results.some(r => r.hold > r.flip)) missing.push('holding costs more than flippers in every strategy');
if (missing.length) { console.error("README doesn't match the results:\n" + missing.join('\n')); process.exit(1); }
console.log(`readme matches the engine and saved results (${quotes.length} lines)`);
